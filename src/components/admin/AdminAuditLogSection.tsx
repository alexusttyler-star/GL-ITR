import { useState } from 'react';
import { FileClock, Search } from 'lucide-react';
import type { AdminSectionId, AuditLogEntry } from '../../../shared/types';

interface AdminAuditLogSectionProps {
  logs: AuditLogEntry[];
}

export function AdminAuditLogSection({ logs }: AdminAuditLogSectionProps) {
  const [query, setQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState<AdminSectionId | 'auth' | 'public' | 'all'>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<AuditLogEntry['outcome'] | 'all'>('all');

  const filtered = logs.filter((entry) => {
    if (sectionFilter !== 'all' && entry.section !== sectionFilter) return false;
    if (outcomeFilter !== 'all' && entry.outcome !== outcomeFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.actorEmail.toLowerCase().includes(q) ||
      entry.action.toLowerCase().includes(q) ||
      (entry.targetLabel?.toLowerCase().includes(q) ?? false) ||
      (entry.details?.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="space-y-4" data-testid="admin-section-audit-log">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3">
        <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#78716C]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Filter audit logs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actor, action, target, or details..."
            className="min-h-[38px] w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] pl-8 pr-3 py-1.5 text-xs"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <select
            aria-label="Filter audit section"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value as never)}
            className="min-h-[38px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Sections</option>
            <option value="users">Users</option>
            <option value="roles">Roles</option>
            <option value="library">Library</option>
            <option value="genres">Genres</option>
            <option value="approvals">Approvals</option>
            <option value="sources">Sources</option>
            <option value="revenue">Revenue</option>
            <option value="copyright">Copyright</option>
            <option value="platform-settings">Platform Settings</option>
            <option value="auth">Auth / Security</option>
          </select>

          <select
            aria-label="Filter audit outcome"
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value as never)}
            className="min-h-[38px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Outcomes</option>
            <option value="success">Success</option>
            <option value="denied">Denied</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      {/* Mobile Stacked Audit Cards */}
      <div className="md:hidden space-y-2.5">
        {filtered.map((entry) => (
          <article
            key={`mob-${entry.id}`}
            className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 space-y-1.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-code text-[11px] font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] truncate">
                {entry.action}
              </span>
              <span
                className={`inline-flex shrink-0 rounded-md border px-2 py-0.5 font-code text-[10px] font-medium capitalize ${
                  entry.outcome === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {entry.outcome}
              </span>
            </div>
            <p className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] break-words">
              {entry.targetLabel || entry.targetId}
            </p>
            {entry.details && (
              <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] break-words">
                {entry.details}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-[#78716C] border-t border-[#E5DFD3]/60 sepia:border-[#DFD2B7]/60 dark:border-[#2D3139]">
              <span className="font-code truncate max-w-[180px]">{entry.actorEmail} ({entry.actorRole})</span>
              <span className="font-code tabular-nums">{entry.createdAt.slice(0, 19).replace('T', ' ')}</span>
            </div>
          </article>
        ))}
        {filtered.length === 0 && (
          <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-8 text-center text-xs text-[#57534E] dark:text-[#A19E95]">
            <FileClock className="mx-auto h-6 w-6 opacity-60 mb-2" aria-hidden="true" />
            <span>No matching audit records found.</span>
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[11px] uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target &amp; Details</th>
              <th className="px-4 py-3">Outcome</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5DFD3]/70 dark:divide-[#2D3139]">
            {filtered.map((entry) => (
              <tr key={entry.id}>
                <td className="px-4 py-3 font-code text-[11px] text-[#78716C] whitespace-nowrap tabular-nums">
                  {entry.createdAt.slice(0, 19).replace('T', ' ')}
                </td>
                <td className="px-4 py-3">
                  <p className="font-code text-[11px] text-[#1C1917] dark:text-[#ECEAE4]">
                    {entry.actorEmail}
                  </p>
                  <p className="text-[10px] text-[#78716C] capitalize">{entry.actorRole}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-code text-[11px] font-medium text-[#1E3A8A] dark:text-[#93C5FD]">
                    {entry.action}
                  </p>
                  <p className="text-[10px] text-[#78716C]">{entry.section}</p>
                </td>
                <td className="px-4 py-3 max-w-[300px]">
                  <p className="truncate font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                    {entry.targetLabel || entry.targetId}
                  </p>
                  {entry.details && (
                    <p className="truncate text-[11px] text-[#57534E] dark:text-[#A19E95]">
                      {entry.details}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 font-code text-[10px] font-medium capitalize ${
                      entry.outcome === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                    }`}
                  >
                    {entry.outcome}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="p-10 text-center text-xs text-[#57534E] dark:text-[#A19E95]">
            <FileClock className="mx-auto h-6 w-6 opacity-60 mb-2" aria-hidden="true" />
            <span>No matching audit records found.</span>
          </div>
        )}
      </div>
    </div>
  );
}
