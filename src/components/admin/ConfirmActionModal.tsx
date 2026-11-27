import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ExtraModalInputConfig {
  label: string;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  helperText?: string;
}

interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  requiredPhrase?: string;
  extraInput?: ExtraModalInputConfig;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (payload: { reason: string; phrase: string; extraValue: string }) => void | Promise<void>;
}

export function ConfirmActionModal({
  isOpen,
  title,
  description,
  confirmLabel,
  danger = true,
  requireReason = false,
  reasonPlaceholder = 'Enter reason for audit log...',
  requiredPhrase,
  extraInput,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  const [reason, setReason] = useState('');
  const [phrase, setPhrase] = useState('');
  const [extraValue, setExtraValue] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setPhrase('');
      setExtraValue('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busy, onCancel]);

  if (!isOpen) return null;

  const reasonOk = !requireReason || reason.trim().length >= 3;
  const phraseOk = !requiredPhrase || phrase.trim() === requiredPhrase.trim();
  const minExtra = extraInput?.minLength ?? 1;
  const extraOk =
    !extraInput ||
    (!extraInput.required && extraValue.trim().length === 0) ||
    extraValue.trim().length >= minExtra;
  const canConfirm = reasonOk && phraseOk && extraOk && !busy;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      data-testid="admin-confirm-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-[2px]"
      onClick={() => !busy && onCancel()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl space-y-4"
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-1 h-1 w-10 rounded-full bg-[#D6CEBE] dark:bg-[#3A3F4B] sm:hidden"
        />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                danger
                  ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                  : 'bg-[#1E3A8A]/10 text-[#1E3A8A] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]'
              }`}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="confirm-modal-title"
                className="font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
              >
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F3EFE8] dark:text-[#A19E95] dark:hover:bg-[#22252B] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {requireReason && (
          <div>
            <label
              htmlFor="confirm-modal-reason"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
            >
              Audit Reason (min 3 characters)
            </label>
            <textarea
              id="confirm-modal-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="mt-1.5 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
            />
          </div>
        )}

        {extraInput && (
          <div>
            <label
              htmlFor="confirm-modal-extra"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
            >
              {extraInput.label}
            </label>
            <input
              id="confirm-modal-extra"
              type="text"
              value={extraValue}
              onChange={(e) => setExtraValue(e.target.value)}
              placeholder={extraInput.placeholder}
              className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 font-code text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
            />
            {extraInput.helperText && (
              <p className="mt-1 text-[11px] leading-relaxed text-[#78716C] sepia:text-[#786552] dark:text-[#8E8A82]">
                {extraInput.helperText}
              </p>
            )}
          </div>
        )}

        {requiredPhrase && (
          <div>
            <label
              htmlFor="confirm-modal-phrase"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
            >
              Type <span className="font-code text-red-700 dark:text-red-300">{requiredPhrase}</span> to confirm
            </label>
            <input
              id="confirm-modal-phrase"
              type="text"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder={requiredPhrase}
              className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 font-code text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
            />
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139]">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() =>
              void onConfirm({
                reason: reason.trim(),
                phrase: phrase.trim(),
                extraValue: extraValue.trim(),
              })
            }
            data-testid="admin-confirm-submit"
            className={`min-h-[44px] rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer ${
              danger
                ? 'bg-red-700 hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500'
                : 'bg-[#1E3A8A] hover:opacity-90 dark:bg-[#2563EB]'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
