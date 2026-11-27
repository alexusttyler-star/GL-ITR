import { useEffect, useState } from 'react';
import { Flag, Mail, Scale, ShieldCheck, X } from 'lucide-react';
import type { AbuseReport, CopyrightComplaint, DesignatedAgentConfig } from '../../shared/types';
import { api } from '../services/api';

interface CopyrightNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CopyrightNoticeModal({ isOpen, onClose }: CopyrightNoticeModalProps) {
  const [tab, setTab] = useState<'copyright' | 'abuse'>('copyright');
  const [contact, setContact] = useState<DesignatedAgentConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Copyright takedown form
  const [claimantName, setClaimantName] = useState('');
  const [claimantEmail, setClaimantEmail] = useState('');
  const [rightsHolderOrg, setRightsHolderOrg] = useState('');
  const [targetType, setTargetType] = useState<CopyrightComplaint['targetType']>('book');
  const [targetTitle, setTargetTitle] = useState('');
  const [workDescription, setWorkDescription] = useState('');
  const [infringementDetails, setInfringementDetails] = useState('');
  const [swornStatement, setSwornStatement] = useState(false);

  // Abuse report form
  const [abuseTargetType, setAbuseTargetType] = useState<AbuseReport['targetType']>('book');
  const [abuseTargetId, setAbuseTargetId] = useState('');
  const [abuseReason, setAbuseReason] = useState('');
  const [abuseDetails, setAbuseDetails] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccessMsg(null);
    void api
      .getPublicCopyrightContact()
      .then((res) => setContact(res.contact))
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmitCopyright = async () => {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.submitPublicCopyrightComplaint({
        claimantName: claimantName.trim(),
        claimantEmail: claimantEmail.trim(),
        rightsHolderOrg: rightsHolderOrg.trim(),
        targetType,
        targetId: targetTitle.trim() || 'unspecified',
        targetTitle: targetTitle.trim(),
        workDescription: workDescription.trim(),
        infringementDetails: infringementDetails.trim(),
        swornStatement,
      });
      setSuccessMsg(
        `Rights notice ${res.complaint.id} logged and routed to the Copyright Compliance Desk.`
      );
      setClaimantName('');
      setClaimantEmail('');
      setTargetTitle('');
      setWorkDescription('');
      setInfringementDetails('');
      setSwornStatement(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit copyright notice.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAbuse = async () => {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.submitAbuseReport({
        targetType: abuseTargetType,
        targetId: abuseTargetId.trim() || 'general',
        reason: abuseReason.trim(),
        details: abuseDetails.trim(),
      });
      setSuccessMsg(`Safety report ${res.report.id} submitted for moderation review.`);
      setAbuseTargetId('');
      setAbuseReason('');
      setAbuseDetails('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="copyright-modal-title"
      data-testid="copyright-notice-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#D6CEBE] sepia:bg-[#D5C3A1] dark:bg-[#3A3F4B] sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
            <h2
              id="copyright-modal-title"
              className="font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
            >
              Copyright, Rights &amp; Safety
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close copyright and safety dialog"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-lg p-1.5 text-[#57534E] sepia:text-[#786552] hover:bg-[#F3EFE8] sepia:hover:bg-[#EADFC6] dark:text-[#A19E95] dark:hover:bg-[#22252B] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {contact && (
            <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3.5 text-xs space-y-1">
              <p className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>{contact.agentName}</span>
              </p>
              <p className="text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">{contact.policySummary}</p>
              <p className="font-code text-[11px] flex items-center gap-1.5 pt-1 text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {contact.email} · {contact.phone}
                </span>
              </p>
            </div>
          )}

          <div role="tablist" className="inline-flex rounded-lg bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] p-1 gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'copyright'}
              onClick={() => {
                setTab('copyright');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'copyright'
                  ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                  : 'text-[#57534E] dark:text-[#A19E95]'
              }`}
            >
              Copyright / DMCA Notice
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'abuse'}
              onClick={() => {
                setTab('abuse');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'abuse'
                  ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                  : 'text-[#57534E] dark:text-[#A19E95]'
              }`}
            >
              <Flag className="h-3 w-3" aria-hidden="true" />
              <span>Report Abuse</span>
            </button>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          {successMsg && (
            <p role="status" className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              {successMsg}
            </p>
          )}

          {tab === 'copyright' ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  aria-label="Claimant full name"
                  value={claimantName}
                  onChange={(e) => setClaimantName(e.target.value)}
                  placeholder="Your full legal name *"
                  className="rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
                />
                <input
                  type="email"
                  aria-label="Claimant email"
                  value={claimantEmail}
                  onChange={(e) => setClaimantEmail(e.target.value)}
                  placeholder="Contact email *"
                  className="rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  aria-label="Rights holder organization"
                  value={rightsHolderOrg}
                  onChange={(e) => setRightsHolderOrg(e.target.value)}
                  placeholder="Publisher / Rights holder (optional)"
                  className="rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
                />
                <select
                  aria-label="Content type"
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value as CopyrightComplaint['targetType'])}
                  className="rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
                >
                  <option value="book">Library Book</option>
                  <option value="source">External Directory Source</option>
                  <option value="request">Novel Queue Request</option>
                </select>
              </div>
              <input
                type="text"
                aria-label="Target work title"
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
                placeholder="Title of the work or entry at issue *"
                className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
              />
              <textarea
                rows={2}
                aria-label="Copyrighted work description"
                value={workDescription}
                onChange={(e) => setWorkDescription(e.target.value)}
                placeholder="Description or official URL of your original copyrighted work..."
                className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
              />
              <textarea
                rows={3}
                aria-label="Infringement details"
                value={infringementDetails}
                onChange={(e) => setInfringementDetails(e.target.value)}
                placeholder="Explain the unauthorized use or specific material to restrict *"
                className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
              />
              <label className="flex items-start gap-2 text-[11px] text-[#57534E] dark:text-[#A19E95]">
                <input
                  type="checkbox"
                  checked={swornStatement}
                  onChange={(e) => setSwornStatement(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I declare in good faith that the disputed use is not authorized by the rights holder, its agent, or the law, and that this notice is accurate.
                </span>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSubmitCopyright()}
                className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                {busy ? 'Submitting...' : 'Submit Copyright Notice'}
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  aria-label="Abuse target type"
                  value={abuseTargetType}
                  onChange={(e) => setAbuseTargetType(e.target.value as AbuseReport['targetType'])}
                  className="rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
                >
                  <option value="book">Book Listing</option>
                  <option value="request">Novel Request</option>
                  <option value="glossary">Community Glossary</option>
                  <option value="user">User / Contributor</option>
                </select>
                <input
                  type="text"
                  aria-label="Target title or ID"
                  value={abuseTargetId}
                  onChange={(e) => setAbuseTargetId(e.target.value)}
                  placeholder="Title or identifier"
                  className="rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
                />
              </div>
              <input
                type="text"
                aria-label="Reason for report"
                value={abuseReason}
                onChange={(e) => setAbuseReason(e.target.value)}
                placeholder="Reason (e.g., spam, abusive text, broken metadata) *"
                className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
              />
              <textarea
                rows={3}
                aria-label="Report details"
                value={abuseDetails}
                onChange={(e) => setAbuseDetails(e.target.value)}
                placeholder="Provide context to help moderators review..."
                className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#D5C3A1] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F3E9D2] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] px-3 py-2"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSubmitAbuse()}
                className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                {busy ? 'Submitting...' : 'Submit Safety Report'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
