import { useState } from 'react';
import { Ban, CheckCircle2, FileWarning, Plus, Scale, ShieldCheck } from 'lucide-react';
import type {
  CopyrightComplaint,
  DesignatedAgentConfig,
  RightsHolderRecord,
} from '../../../shared/types';
import { api } from '../../services/api';
import { ConfirmActionModal } from './ConfirmActionModal';

interface AdminCopyrightSectionProps {
  designatedAgent: DesignatedAgentConfig | null;
  complaints: CopyrightComplaint[];
  rightsHolders: RightsHolderRecord[];
  onWorkspaceUpdated: (next: {
    designatedAgent?: DesignatedAgentConfig;
    complaints?: CopyrightComplaint[];
    rightsHolders?: RightsHolderRecord[];
  }) => void;
  onFlash: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminCopyrightSection({
  designatedAgent,
  complaints,
  rightsHolders,
  onWorkspaceUpdated,
  onFlash,
  onError,
}: AdminCopyrightSectionProps) {
  const [agentName, setAgentName] = useState(designatedAgent?.agentName || '');
  const [agentOrg, setAgentOrg] = useState(designatedAgent?.organization || '');
  const [agentEmail, setAgentEmail] = useState(designatedAgent?.email || '');
  const [agentPhone, setAgentPhone] = useState(designatedAgent?.phone || '');
  const [agentAddress, setAgentAddress] = useState(designatedAgent?.address || '');
  const [agentPolicy, setAgentPolicy] = useState(designatedAgent?.policySummary || '');

  const [holderName, setHolderName] = useState('');
  const [holderEmail, setHolderEmail] = useState('');
  const [holderOrg, setHolderOrg] = useState('');
  const [holderVerified, setHolderVerified] = useState(true);
  const [holderNotes, setHolderNotes] = useState('');

  const [statusFilter, setStatusFilter] = useState<CopyrightComplaint['status'] | 'all'>('all');
  const [counterDrafts, setCounterDrafts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [restrictConfirm, setRestrictConfirm] = useState<CopyrightComplaint | null>(null);

  const handleSaveAgent = async () => {
    setBusyKey('agent');
    onError('');
    try {
      const res = await api.updateDesignatedAgent({
        agentName: agentName.trim(),
        organization: agentOrg.trim(),
        email: agentEmail.trim(),
        phone: agentPhone.trim(),
        address: agentAddress.trim(),
        policySummary: agentPolicy.trim(),
      });
      onWorkspaceUpdated({ designatedAgent: res.designatedAgent });
      onFlash('Updated Designated Copyright Agent contact details.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update designated agent.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRightsHolder = async () => {
    if (!holderName.trim() || !holderEmail.trim()) {
      onError('Rights holder name and email are required.');
      return;
    }
    setBusyKey('holder');
    onError('');
    try {
      const res = await api.saveRightsHolder({
        name: holderName.trim(),
        contactEmail: holderEmail.trim(),
        organization: holderOrg.trim(),
        verified: holderVerified,
        notes: holderNotes.trim(),
      });
      onWorkspaceUpdated({ rightsHolders: res.rightsHolders });
      setHolderName('');
      setHolderEmail('');
      setHolderOrg('');
      setHolderNotes('');
      onFlash('Saved verified rights holder entry.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save rights holder.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleProcessComplaint = async (
    complaintId: string,
    action: 'investigate' | 'restrict-target' | 'log-counter-notice' | 'resolve' | 'dismiss',
    opts?: { note?: string; counterNoticeText?: string; confirmed?: boolean }
  ) => {
    setBusyKey(`cmp-${complaintId}`);
    onError('');
    try {
      const res = await api.processCopyrightComplaint(complaintId, {
        action,
        note: opts?.note,
        counterNoticeText: opts?.counterNoticeText,
        confirmed: opts?.confirmed,
      });
      onWorkspaceUpdated({
        complaints: res.complaints,
        rightsHolders: res.rightsHolders,
      });
      onFlash(`Updated copyright complaint ${complaintId} (${action}).`);
      setRestrictConfirm(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to process copyright complaint.');
    } finally {
      setBusyKey(null);
    }
  };

  const visibleComplaints = complaints.filter(
    (c) => statusFilter === 'all' || c.status === statusFilter
  );

  return (
    <div className="space-y-6" data-testid="admin-section-copyright">
      {/* Designated Agent Contact Configuration */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
            <Scale className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>Designated Copyright Agent Contact (Publicly Exposed)</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="da-name" className="block text-[11px] text-[#57534E]">
              Agent Name
            </label>
            <input
              id="da-name"
              type="text"
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="da-org" className="block text-[11px] text-[#57534E]">
              Organization
            </label>
            <input
              id="da-org"
              type="text"
              value={agentOrg}
              onChange={(e) => setAgentOrg(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="da-email" className="block text-[11px] text-[#57534E]">
              Copyright Notice Email
            </label>
            <input
              id="da-email"
              type="email"
              value={agentEmail}
              onChange={(e) => setAgentEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="da-phone" className="block text-[11px] text-[#57534E]">
              Phone
            </label>
            <input
              id="da-phone"
              type="text"
              value={agentPhone}
              onChange={(e) => setAgentPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="da-addr" className="block text-[11px] text-[#57534E]">
              Mailing / Compliance Address
            </label>
            <input
              id="da-addr"
              type="text"
              value={agentAddress}
              onChange={(e) => setAgentAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="da-policy" className="block text-[11px] text-[#57534E]">
              Policy Statement
            </label>
            <textarea
              id="da-policy"
              rows={2}
              value={agentPolicy}
              onChange={(e) => setAgentPolicy(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={busyKey === 'agent'}
          onClick={() => void handleSaveAgent()}
          className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white cursor-pointer"
        >
          {busyKey === 'agent' ? 'Saving...' : 'Save Designated Agent'}
        </button>
      </section>

      {/* Copyright Complaints & Takedowns */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
            <FileWarning className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Takedown &amp; Rights Complaints ({complaints.length})</span>
          </h2>
          <select
            aria-label="Filter copyright complaints by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as never)}
            className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="restricted">Restricted / Taken Down</option>
            <option value="counter-notice">Counter-Notice Logged</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed</option>
          </select>
        </div>

        {visibleComplaints.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#57534E]">
            No copyright or rights complaints matching this filter.
          </p>
        ) : (
          <div className="space-y-3">
            {visibleComplaints.map((c) => {
              const isBusy = busyKey === `cmp-${c.id}`;
              return (
                <article
                  key={c.id}
                  className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-code text-[#57534E]">
                        {c.id} · {c.targetType.toUpperCase()} ({c.targetId}) ·{' '}
                        <strong className="uppercase text-[#1E3A8A] dark:text-[#93C5FD]">{c.status}</strong>
                      </p>
                      <h3 className="mt-0.5 font-reading text-base font-semibold">
                        {c.targetTitle}
                      </h3>
                      <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                        Claimant: {c.claimantName} ({c.claimantEmail}) · {c.rightsHolderOrg}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleProcessComplaint(c.id, 'investigate')}
                        className="rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                      >
                        Investigate
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || c.status === 'restricted'}
                        onClick={() => setRestrictConfirm(c)}
                        className="inline-flex items-center gap-1 rounded bg-red-700 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-45 cursor-pointer"
                      >
                        <Ban className="h-3 w-3" aria-hidden="true" />
                        <span>Restrict &amp; Strike</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleProcessComplaint(c.id, 'resolve')}
                        className="inline-flex items-center gap-1 rounded border border-emerald-400 px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Resolve</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleProcessComplaint(c.id, 'dismiss')}
                        className="rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1 text-[11px] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#1C1917] dark:text-[#ECEAE4]">
                    {c.infringementDetails}
                  </p>
                  {c.counterNoticeText && (
                    <p className="rounded bg-[#FFFFFF] dark:bg-[#1A1C20] p-2.5 text-xs">
                      <strong>Counter-Notice:</strong> {c.counterNoticeText}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      aria-label={`Counter-notice for ${c.id}`}
                      value={counterDrafts[c.id] ?? ''}
                      onChange={(e) =>
                        setCounterDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      placeholder="Log counter-notice summary..."
                      className="min-h-[38px] w-full sm:flex-1 rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !(counterDrafts[c.id] ?? '').trim()}
                      onClick={() =>
                        void handleProcessComplaint(c.id, 'log-counter-notice', {
                          counterNoticeText: counterDrafts[c.id],
                        })
                      }
                      className="rounded border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1 text-xs font-medium disabled:opacity-45 cursor-pointer"
                    >
                      Log Counter-Notice
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Rights Holders & Repeat Infringer Strikes */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
          <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <span>Verified Rights Holders &amp; Strike Registry ({rightsHolders.length})</span>
        </h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            aria-label="Rights holder name"
            value={holderName}
            onChange={(e) => setHolderName(e.target.value)}
            placeholder="Rights holder name"
            className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
          />
          <input
            type="email"
            aria-label="Rights holder email"
            value={holderEmail}
            onChange={(e) => setHolderEmail(e.target.value)}
            placeholder="contact@publisher.org"
            className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
          />
          <input
            type="text"
            aria-label="Rights holder organization"
            value={holderOrg}
            onChange={(e) => setHolderOrg(e.target.value)}
            placeholder="Publisher / Imprint"
            className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
          />
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                checked={holderVerified}
                onChange={(e) => setHolderVerified(e.target.checked)}
              />
              <span>Verified</span>
            </label>
            <button
              type="button"
              disabled={busyKey === 'holder'}
              onClick={() => void handleSaveRightsHolder()}
              className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {rightsHolders.length > 0 && (
          <div className="divide-y divide-[#E5DFD3]/60 dark:divide-[#2D3139] text-xs">
            {rightsHolders.map((rh) => (
              <div key={rh.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{rh.name}</span> ·{' '}
                  <span className="text-[#57534E]">{rh.organization || rh.contactEmail}</span>
                </div>
                <div className="font-code text-[11px] tabular-nums">
                  {rh.verified ? 'Verified' : 'Unverified'} · Strikes: {rh.strikeCount} ·{' '}
                  <span className={rh.status === 'suspended' ? 'text-red-700' : ''}>
                    {rh.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmActionModal
        isOpen={Boolean(restrictConfirm)}
        title="Confirm Copyright Restriction & Strike"
        description={`Restrict target "${restrictConfirm?.targetTitle}" (${restrictConfirm?.targetType}) and increment repeat-infringer strike count?`}
        confirmLabel="Restrict Target"
        requireReason
        reasonPlaceholder="Enter DMCA / takedown compliance determination..."
        busy={Boolean(restrictConfirm && busyKey === `cmp-${restrictConfirm.id}`)}
        onCancel={() => setRestrictConfirm(null)}
        onConfirm={({ reason }) =>
          restrictConfirm
            ? void handleProcessComplaint(restrictConfirm.id, 'restrict-target', {
                note: reason,
                confirmed: true,
              })
            : undefined
        }
      />
    </div>
  );
}
