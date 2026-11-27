import { useState, type ChangeEvent } from 'react';
import { Activity, Download, HardDriveUpload, RefreshCw, Server } from 'lucide-react';
import type { DatabaseSchema, TranslationJobRecord } from '../../../shared/types';
import { api } from '../../services/api';
import { ConfirmActionModal } from './ConfirmActionModal';

interface SystemHealthSnapshot {
  uptimeSeconds: number;
  memoryMb: number;
  booksCount: number;
  sourcesCount: number;
  failingSourcesCount: number;
  translationJobs: TranslationJobRecord[];
}

interface AdminSystemHealthSectionProps {
  health: SystemHealthSnapshot | null;
  onHealthUpdated: (next: SystemHealthSnapshot) => void;
  onRefreshAll: () => Promise<void>;
  onFlash: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminSystemHealthSection({
  health,
  onHealthUpdated,
  onRefreshAll,
  onFlash,
  onError,
}: AdminSystemHealthSectionProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [restoreCandidate, setRestoreCandidate] = useState<DatabaseSchema | null>(null);
  const [restoreJsonText, setRestoreJsonText] = useState('');

  const handleExportBackup = async () => {
    setBusyKey('export');
    onError('');
    try {
      const { snapshot } = await api.exportDatabaseBackup();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `gl-itr-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onFlash('Exported verified JSON database backup snapshot.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export database backup.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRestoreJsonText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handlePrepareRestore = () => {
    onError('');
    try {
      const parsed = JSON.parse(restoreJsonText) as DatabaseSchema;
      if (!parsed || !Array.isArray(parsed.books)) {
        onError('Invalid backup JSON: expected a snapshot object with a "books" array.');
        return;
      }
      setRestoreCandidate(parsed);
    } catch {
      onError('Could not parse backup JSON. Check file syntax before restoring.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreCandidate) return;
    setBusyKey('restore');
    onError('');
    try {
      const res = await api.restoreDatabaseBackup(restoreCandidate, true);
      onFlash(`Restored snapshot (${res.booksCount} books, ${res.usersCount} user records).`);
      setRestoreCandidate(null);
      setRestoreJsonText('');
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Database restore failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    setBusyKey(`job-${jobId}`);
    onError('');
    try {
      const res = await api.retryTranslationJob(jobId);
      if (health) {
        onHealthUpdated({ ...health, translationJobs: res.translationJobs });
      }
      onFlash(`Retried translation job ${jobId}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to retry translation job.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-section-system-health">
      {/* Process Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            <span>Server Uptime</span>
            <Server className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-code text-2xl font-semibold tabular-nums">
            {health ? `${health.uptimeSeconds}s` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            <span>Process Memory</span>
            <Activity className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-code text-2xl font-semibold tabular-nums">
            {health ? `${health.memoryMb} MB` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Catalog Records
          </p>
          <p className="mt-2 font-code text-2xl font-semibold tabular-nums">
            {health?.booksCount ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Source Directory Health
          </p>
          <p className="mt-2 font-code text-2xl font-semibold tabular-nums">
            {health?.sourcesCount ?? 0} ({health?.failingSourcesCount ?? 0} failing)
          </p>
        </div>
      </div>

      {/* Translation Jobs Queue */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
          Translation Engine Jobs ({health?.translationJobs.length ?? 0})
        </h2>
        {!health || health.translationJobs.length === 0 ? (
          <p className="py-4 text-xs text-[#78716C]">No background translation jobs queued.</p>
        ) : (
          <div className="divide-y divide-[#E5DFD3]/60 dark:divide-[#2D3139] text-xs">
            {health.translationJobs.map((job) => (
              <div key={job.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{job.bookTitle}</span> · Ch. {job.chapterId} ·{' '}
                  <span className="font-code uppercase">{job.status}</span> (attempts: {job.attempts})
                  {job.errorMessage && (
                    <span className="block text-[11px] text-red-700">{job.errorMessage}</span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busyKey === `job-${job.id}`}
                  onClick={() => void handleRetryJob(job.id)}
                  className="inline-flex items-center gap-1 rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Verified Database Backup & Restore */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-reading text-lg font-semibold">
              JSON Repository Backup &amp; Verified Restore
            </h2>
            <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
              Export a complete JSON snapshot of books, users, bookmarks, glossary, sources, and compliance logs. Restoring requires explicit confirmation.
            </p>
          </div>
          <button
            type="button"
            disabled={busyKey === 'export'}
            onClick={() => void handleExportBackup()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{busyKey === 'export' ? 'Exporting...' : 'Download JSON Backup'}</span>
          </button>
        </div>

        <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="restore-json" className="text-xs font-medium text-[#57534E]">
              Restore from Snapshot File or JSON Payload
            </label>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
              className="text-xs"
            />
          </div>
          <textarea
            id="restore-json"
            rows={4}
            value={restoreJsonText}
            onChange={(e) => setRestoreJsonText(e.target.value)}
            placeholder='Paste exported JSON snapshot ({ "version": 5, "books": [...] })...'
            className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 font-code text-xs"
          />
          <button
            type="button"
            disabled={!restoreJsonText.trim() || busyKey === 'restore'}
            onClick={handlePrepareRestore}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-4 py-2 text-xs font-medium text-red-700 dark:text-red-300 disabled:opacity-45 cursor-pointer"
          >
            <HardDriveUpload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Validate &amp; Restore Snapshot</span>
          </button>
        </div>
      </section>

      <ConfirmActionModal
        isOpen={Boolean(restoreCandidate)}
        title="Confirm Full Database Snapshot Restore"
        description={`This will overwrite current catalog (${health?.booksCount ?? 0} books) and platform records with ${restoreCandidate?.books.length ?? 0} books from the uploaded snapshot.`}
        confirmLabel="Restore Database Snapshot"
        requiredPhrase="RESTORE"
        busy={busyKey === 'restore'}
        onCancel={() => setRestoreCandidate(null)}
        onConfirm={() => void handleConfirmRestore()}
      />
    </div>
  );
}
