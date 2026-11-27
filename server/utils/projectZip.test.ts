import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCrc32, createZipArchive, shouldIncludeProjectPath } from './projectZip';

test('shouldIncludeProjectPath excludes secrets, caches, and nested zips while keeping source and .env.example', () => {
  assert.equal(shouldIncludeProjectPath('src/App.tsx', false), true);
  assert.equal(shouldIncludeProjectPath('.env.example', false), true);
  assert.equal(shouldIncludeProjectPath('.env', false), false);
  assert.equal(shouldIncludeProjectPath('.env.local', false), false);
  assert.equal(shouldIncludeProjectPath('.env.production.local', false), false);
  assert.equal(shouldIncludeProjectPath('node_modules/react/index.js', false), false);
  assert.equal(shouldIncludeProjectPath('.aistudio/artifacts/out.zip', false), false);
  assert.equal(shouldIncludeProjectPath('gl-itr-project-export.zip', false), false);
  assert.equal(shouldIncludeProjectPath('dist/index.html', false), false);
});

test('createZipArchive writes valid PKZIP local header and EOCD structure', () => {
  const buf = createZipArchive([
    { relPath: 'hello.txt', data: Buffer.from('Hello GL:ITR!', 'utf8') },
    { relPath: 'nested/empty.txt', data: Buffer.alloc(0) },
  ]);

  // Local file header magic PK\x03\x04
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  // EOCD magic PK\x05\x06 at the end
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  // Total entries = 2
  assert.equal(buf.readUInt16LE(buf.length - 12), 2);
  assert.equal(computeCrc32(Buffer.from('123456789', 'utf8')), 0xcbf43926);
});
