import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.aistudio',
  '.playwright-cli',
]);

const EXCLUDED_FILES = new Set(['.env', '.env.local']);

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosDateTime(mtime: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, mtime.getFullYear());
  const month = mtime.getMonth() + 1;
  const day = mtime.getDate();
  const hours = mtime.getHours();
  const minutes = mtime.getMinutes();
  const seconds = Math.floor(mtime.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

export function shouldIncludeProjectPath(relPosixPath: string, isDirectory: boolean): boolean {
  const normalized = relPosixPath.replace(/^\/+/, '');
  if (!normalized) return false;
  const segments = normalized.split('/');
  const baseName = segments[segments.length - 1];

  for (const segment of segments) {
    if (EXCLUDED_DIRS.has(segment)) return false;
  }

  if (isDirectory) return true;
  if (EXCLUDED_FILES.has(baseName)) return false;
  if (baseName.startsWith('.env.') && baseName.endsWith('.local')) return false;
  if (baseName.toLowerCase().endsWith('.zip')) return false;
  return true;
}

export interface ZipInputFile {
  relPath: string;
  data: Buffer;
  mtime?: Date;
}

export function createZipArchive(files: ZipInputFile[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.relPath.replace(/\\/g, '/'), 'utf8');
    const rawData = file.data;
    const compressedData = zlib.deflateRawSync(rawData, { level: 6 });
    const useStore = compressedData.length >= rawData.length;
    const payload = useStore ? rawData : compressedData;
    const method = useStore ? 0 : 8;
    const crc = computeCrc32(rawData);
    const { dosTime, dosDate } = toDosDateTime(file.mtime ?? new Date());

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localChunks.push(localHeader, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal file attrs
    centralHeader.writeUInt32LE(0, 38); // external file attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header

    centralChunks.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

async function collectProjectFiles(rootDir: string, currentRel = ''): Promise<ZipInputFile[]> {
  const fullDir = currentRel ? path.join(rootDir, currentRel) : rootDir;
  const entries = await fs.readdir(fullDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  const files: ZipInputFile[] = [];
  for (const entry of entries) {
    const relPosix = currentRel ? `${currentRel}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) continue;

    if (entry.isDirectory()) {
      if (!shouldIncludeProjectPath(relPosix, true)) continue;
      const nested = await collectProjectFiles(rootDir, relPosix);
      files.push(...nested);
    } else if (entry.isFile()) {
      if (!shouldIncludeProjectPath(relPosix, false)) continue;
      const fullPath = path.join(rootDir, relPosix);
      const [data, stat] = await Promise.all([fs.readFile(fullPath), fs.stat(fullPath)]);
      files.push({
        relPath: relPosix,
        data,
        mtime: stat.mtime,
      });
    }
  }
  return files;
}

export async function buildProjectZipBuffer(rootDir = process.cwd()): Promise<{
  buffer: Buffer;
  fileCount: number;
}> {
  const files = await collectProjectFiles(rootDir);
  return {
    buffer: createZipArchive(files),
    fileCount: files.length,
  };
}
