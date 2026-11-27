import { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { ADULT_CONTENT_POLICY_VERSION } from '../../shared/communityTags';
import type { AdultContentGateState, UserSettings } from '../../shared/types';
import { api } from '../services/api';

interface AdultContentGateModalProps {
  isOpen: boolean;
  gate: AdultContentGateState;
  onClose: () => void;
  onUpdated: (settings: UserSettings) => void;
}

export function AdultContentGateModal({
  isOpen,
  gate,
  onClose,
  onUpdated,
}: AdultContentGateModalProps) {
  const [confirmedAge, setConfirmedAge] = useState(gate.selfAttested);
  const [showExplicit, setShowExplicit] = useState(gate.showExplicitContent);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmedAge(gate.selfAttested);
    setShowExplicit(gate.showExplicitContent);
    setError(null);
  }, [isOpen, gate.selfAttested, gate.showExplicitContent]);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (showExplicit && !confirmedAge) {
      setError('Please confirm that you meet the minimum legal age where you live before enabling explicit adult content.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.recordAdultGateAttestation({
        selfAttested: confirmedAge,
        showExplicitContent: confirmedAge ? showExplicit : false,
      });
      onUpdated(res.settings);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save self-attestation preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adult-gate-title"
      data-testid="adult-content-gate-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1E3A8A]/10 sepia:bg-[#78350F]/10 dark:bg-[#2563EB]/20 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="adult-gate-title"
                className="font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
              >
                Adult Content Self-Attestation Gate
              </h2>
              <p className="text-[11px] font-code text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Policy {ADULT_CONTENT_POLICY_VERSION}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close adult content gate"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F3EFE8] dark:text-[#A19E95] dark:hover:bg-[#22252B] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
          <p>
            Explicit sexual material is hidden by default across Discover, Recommendations, and Search. GL:ITR uses simple self-attestation only:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>No government ID uploads, credit/debit card checks, facial scans, biometrics, or third-party age verification.</li>
            <li>
              <strong className="text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                LGBTQ+ &amp; Romance Separation:
              </strong>{' '}
              BL, GL, Yaoi, Yuri, and romantic relationship tags remain visible as ordinary catalog tags and are never treated as explicit adult content.
            </li>
            <li>Only your confirmation timestamp and active policy version are recorded.</li>
          </ul>
        </div>

        <div className="mt-4 space-y-2.5">
          <label className="flex items-start gap-2.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={confirmedAge}
              onChange={(e) => {
                const next = e.target.checked;
                setConfirmedAge(next);
                if (!next) setShowExplicit(false);
              }}
              data-testid="adult-gate-confirm-age"
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D6CEBE] text-[#1E3A8A] dark:text-[#60A5FA]"
            />
            <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
              I confirm that I meet the minimum legal age required where I live to view explicit sexual fiction.
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={showExplicit}
              disabled={!confirmedAge}
              onChange={(e) => setShowExplicit(e.target.checked)}
              data-testid="adult-gate-show-explicit"
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D6CEBE] text-[#1E3A8A] dark:text-[#60A5FA] disabled:opacity-45"
            />
            <span className="text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
              <span className="font-medium">Show explicit adult-classified works in catalog &amp; recommendations</span>
              <span className="mt-0.5 block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Uncheck anytime (or change in Settings) to hide explicit adult content completely.
              </span>
            </span>
          </label>
        </div>

        {gate.attestedAt && (
          <p className="mt-3 font-code text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Last confirmed: {gate.attestedAt.slice(0, 19).replace('T', ' ')} UTC
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            {error}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[36px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
          >
            Keep Hidden &amp; Close
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            data-testid="adult-gate-save-btn"
            className="min-h-[44px] sm:min-h-[36px] rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Attestation'}
          </button>
        </div>
      </div>
    </div>
  );
}
