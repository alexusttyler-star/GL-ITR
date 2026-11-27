import { useEffect, useState } from 'react';
import { Coins, Gift, LogIn, Sparkles, X } from 'lucide-react';
import { VIRTUAL_GIFT_CATALOG } from '../../../shared/guildGovernance';
import type {
  CoinWallet,
  GiftTransactionRecord,
  VirtualGiftId,
  VirtualGiftItem,
} from '../../../shared/types';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';

interface VirtualGiftModalProps {
  isOpen: boolean;
  recipientType: 'user' | 'author' | 'guild';
  recipientId: string;
  recipientName: string;
  contextGroupId?: string | null;
  contextGuildId?: string | null;
  contextBookId?: string | null;
  wallet?: CoinWallet | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onGiftSent?: (tx: GiftTransactionRecord, nextWallet: CoinWallet) => void;
}

export function VirtualGiftModal({
  isOpen,
  recipientType,
  recipientId,
  recipientName,
  contextGroupId = null,
  contextGuildId = null,
  contextBookId = null,
  wallet = null,
  onClose,
  onOpenAuth,
  onGiftSent,
}: VirtualGiftModalProps) {
  const { user } = useAuth();
  const [catalog, setCatalog] = useState<VirtualGiftItem[]>(VIRTUAL_GIFT_CATALOG);
  const [selectedGiftId, setSelectedGiftId] = useState<VirtualGiftId>('tea-offering');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccessMsg(null);
    void api
      .listGiftCatalog()
      .then((res) => {
        if (res.gifts.length > 0) setCatalog(res.gifts);
      })
      .catch(() => {
        setCatalog(VIRTUAL_GIFT_CATALOG);
      });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedGift = catalog.find((g) => g.id === selectedGiftId) ?? catalog[0];
  const insufficientCoins =
    wallet && selectedGift && !wallet.unlimitedTokens
      ? selectedGift.coinType === 'gold'
        ? wallet.goldCoins < selectedGift.cost
        : wallet.silverCoins < selectedGift.cost
      : false;

  const handleSend = async () => {
    if (!user || !selectedGift || sending) return;
    setSending(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `gift-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      const res = await api.sendVirtualGift({
        recipientType,
        recipientId,
        recipientName,
        giftId: selectedGift.id,
        message: message.trim() || undefined,
        idempotencyKey,
        contextGroupId,
        contextGuildId,
        contextBookId,
      });

      onGiftSent?.(res.transaction, res.wallet);
      setSuccessMsg(
        `Sent ${selectedGift.emoji} ${selectedGift.name} to ${recipientName}!`
      );
      setMessage('');
      window.setTimeout(() => {
        onClose();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send virtual gift.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Send virtual gift to ${recipientName}`}
      data-testid="virtual-gift-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#D6CEBE] sepia:border-[#DFD2B7] dark:border-[#3A3F4B] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
              <Gift className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Virtual Gift</span>
            </div>
            <h2 className="mt-1 font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
              Send Gift to {recipientName}
            </h2>
            <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              {recipientType === 'guild'
                ? '100% of this gift goes straight to the Guild Shared Treasury.'
                : 'Express appreciation with Silver or Golden Coins.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close virtual gift dialog"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#FAF8F5] dark:hover:bg-[#22252B] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {wallet && (
          <div className="flex items-center justify-between rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#57534E] dark:text-[#A19E95]">
              <Coins className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>Your Balance</span>
            </span>
            <span className="font-code font-semibold text-[#1C1917] dark:text-[#ECEAE4] tabular-nums">
              {wallet.unlimitedTokens
                ? `∞ Unlimited (${wallet.unlimitedReason === 'owner' ? 'Owner' : 'Admin'})`
                : `${wallet.goldCoins} Gold · ${wallet.silverCoins} Silver`}
            </span>
          </div>
        )}

        {!user ? (
          <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-4 text-center space-y-3">
            <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
              Sign in with your GL:ITR account to spend coins and send virtual gifts securely.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              data-testid="gift-modal-signin-btn"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign In to Send Gift</span>
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {catalog.map((item) => {
                const active = item.id === selectedGift?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`gift-option-${item.id}`}
                    onClick={() => setSelectedGiftId(item.id)}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1E3A8A] sepia:border-[#78350F] dark:border-[#60A5FA] bg-[#1E3A8A]/8 dark:bg-[#2563EB]/15'
                        : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] hover:border-[#1E3A8A]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base" aria-hidden="true">
                        {item.emoji}
                      </span>
                      <span className="rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-1.5 py-0.5 font-code text-[10px] font-semibold uppercase text-[#1C1917] dark:text-[#ECEAE4]">
                        {item.cost} {item.coinType === 'gold' ? 'Gold' : 'Silver'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#57534E] dark:text-[#A19E95]">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="virtual-gift-note"
                className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95] mb-1"
              >
                Dedication Note (optional)
              </label>
              <input
                id="virtual-gift-note"
                type="text"
                maxLength={180}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Thank you for the translation notes..."
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
              />
            </div>

            {insufficientCoins && selectedGift && (
              <p className="text-xs text-red-700 dark:text-red-300">
                Insufficient {selectedGift.coinType} coins for {selectedGift.name}. Complete chapters or daily goals to earn more.
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200"
              >
                {successMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-[36px] rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3.5 py-2 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending || insufficientCoins || !selectedGift}
                onClick={() => void handleSend()}
                data-testid="send-virtual-gift-confirm"
                className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {sending
                    ? 'Sending...'
                    : `Send (${selectedGift?.cost ?? 0} ${selectedGift?.coinType ?? ''})`}
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
