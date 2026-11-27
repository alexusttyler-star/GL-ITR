import { useState } from 'react';
import { CheckCircle2, CreditCard, RotateCcw, ShieldAlert } from 'lucide-react';
import type {
  MembershipPlanRecord,
  PaymentProviderConfig,
  PaymentProviderId,
  RefundRecord,
  RevenueTransactionRecord,
} from '../../../shared/types';
import { api } from '../../services/api';
import { ConfirmActionModal } from './ConfirmActionModal';

interface AdminRevenueSectionProps {
  providers: PaymentProviderConfig[];
  plans: MembershipPlanRecord[];
  transactions: RevenueTransactionRecord[];
  refunds: RefundRecord[];
  canManageRevenue: boolean;
  onRevenueUpdated: (next: {
    providers?: PaymentProviderConfig[];
    plans?: MembershipPlanRecord[];
    transactions?: RevenueTransactionRecord[];
    refunds?: RefundRecord[];
  }) => void;
  onFlash: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminRevenueSection({
  providers,
  plans,
  transactions,
  refunds,
  canManageRevenue,
  onRevenueUpdated,
  onFlash,
  onError,
}: AdminRevenueSectionProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState('');
  const [planPrice, setPlanPrice] = useState(4.99);
  const [planGold, setPlanGold] = useState(50);
  const [planSilver, setPlanSilver] = useState(250);
  const [planActive, setPlanActive] = useState(true);

  const [refundTarget, setRefundTarget] = useState<RevenueTransactionRecord | null>(null);

  const handleUpdateProvider = async (
    providerId: PaymentProviderId,
    patch: Partial<{
      mode: PaymentProviderConfig['mode'];
      onboardingComplete: boolean;
      webhookVerified: boolean;
      payoutReady: boolean;
      notes: string;
    }>
  ) => {
    setBusyKey(`prov-${providerId}`);
    onError('');
    try {
      const res = await api.updatePaymentProvider(providerId, patch);
      onRevenueUpdated({ providers: res.providers });
      onFlash(`Updated payment gateway configuration for ${providerId}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update payment provider.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSavePlan = async () => {
    if (!editingPlanId || !planName.trim()) return;
    setBusyKey(`plan-${editingPlanId}`);
    onError('');
    try {
      const res = await api.saveMembershipPlan({
        id: editingPlanId,
        name: planName.trim(),
        priceMonthlyUsd: planPrice,
        goldCoinsIncluded: planGold,
        bonusSilverCoins: planSilver,
        isActive: planActive,
      });
      onRevenueUpdated({ plans: res.plans });
      onFlash(`Saved membership tier "${planName.trim()}".`);
      setEditingPlanId(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save membership plan.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmRefund = async (reason: string, extraValue: string) => {
    if (!refundTarget) return;
    setBusyKey(`refund-${refundTarget.id}`);
    onError('');
    const targetProvider = providers.find((p) => p.id === refundTarget.providerId);
    const isLive = targetProvider?.mode === 'live';
    const trimmedRef = extraValue.trim();
    try {
      const res = await api.issueRefund(
        refundTarget.id,
        reason,
        isLive || trimmedRef
          ? {
              refundMode: 'external-reference',
              externalRefundRef: trimmedRef || undefined,
            }
          : { refundMode: 'sandbox-ledger' }
      );
      onRevenueUpdated({ refunds: res.refunds, transactions: res.transactions });
      onFlash(`Issued refund for transaction ${refundTarget.id}.`);
      setRefundTarget(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to issue refund.');
    } finally {
      setBusyKey(null);
    }
  };

  const totalRevenueUsd = transactions
    .filter((t) => t.status === 'completed')
    .reduce((acc, t) => acc + t.amountUsd, 0);

  const refundProvider = refundTarget
    ? providers.find((p) => p.id === refundTarget.providerId)
    : undefined;
  const refundIsLiveProvider = refundProvider?.mode === 'live';

  return (
    <div className="space-y-6" data-testid="admin-section-revenue">
      {/* Safety Banner */}
      <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-3 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] mt-0.5" aria-hidden="true" />
        <span>
          Gateway credentials and webhook secrets remain server-side in environment variables. Switching any provider to <strong>Live</strong> requires all five readiness gates: server API credentials, server webhook secret, completed merchant onboarding, verified webhook signature, and merchant payout readiness. Live gateway refunds must be executed in your Stripe, PayPal, or Patreon dashboard first and reconciled here with the external refund reference ID.
        </span>
      </div>

      {/* Payment Providers Grid */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {providers.map((prov) => {
          const isBusy = busyKey === `prov-${prov.id}`;
          const serverEnvReady = prov.apiKeyConfigured && prov.webhookSecretConfigured;
          return (
            <div
              key={prov.id}
              className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    {prov.label}
                  </h2>
                  <p className="text-[11px] font-code text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    Mode: {prov.mode} · {prov.currency}
                  </p>
                </div>
                <CreditCard className="h-4 w-4 shrink-0 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
              </div>

              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">Server Env Ready</span>
                  <span className={serverEnvReady ? 'text-emerald-700 dark:text-emerald-300 font-medium' : 'text-amber-700 dark:text-amber-300 font-medium'}>
                    {serverEnvReady ? 'API & Webhook Set' : 'Env Unset'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">Server API Key</span>
                  <span className={prov.apiKeyConfigured ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}>
                    {prov.apiKeyConfigured ? 'Configured' : 'Env Unset'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">Webhook Secret</span>
                  <span className={prov.webhookSecretConfigured ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}>
                    {prov.webhookSecretConfigured ? 'Configured' : 'Env Unset'}
                  </span>
                </div>
              </div>

              {canManageRevenue && (
                <div className="space-y-1.5 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-3 text-xs">
                  <label className="flex min-h-[44px] sm:min-h-[32px] items-center justify-between gap-2 cursor-pointer">
                    <span>Merchant Onboarding Complete</span>
                    <input
                      type="checkbox"
                      checked={prov.onboardingComplete}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleUpdateProvider(prov.id, { onboardingComplete: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#1E3A8A] sepia:accent-[#78350F]"
                    />
                  </label>
                  <label className="flex min-h-[44px] sm:min-h-[32px] items-center justify-between gap-2 cursor-pointer">
                    <span>Webhook Signature Verified</span>
                    <input
                      type="checkbox"
                      checked={prov.webhookVerified}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleUpdateProvider(prov.id, { webhookVerified: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#1E3A8A] sepia:accent-[#78350F]"
                    />
                  </label>
                  <label className="flex min-h-[44px] sm:min-h-[32px] items-center justify-between gap-2 cursor-pointer">
                    <span>Merchant Payouts Ready</span>
                    <input
                      type="checkbox"
                      checked={Boolean(prov.payoutReady)}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleUpdateProvider(prov.id, { payoutReady: e.target.checked })
                      }
                      data-testid={`prov-payout-${prov.id}`}
                      className="h-4 w-4 accent-[#1E3A8A] sepia:accent-[#78350F]"
                    />
                  </label>
                  <div>
                    <label htmlFor={`prov-mode-${prov.id}`} className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      Operating Mode
                    </label>
                    <select
                      id={`prov-mode-${prov.id}`}
                      value={prov.mode}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleUpdateProvider(prov.id, {
                          mode: e.target.value as PaymentProviderConfig['mode'],
                        })
                      }
                      className="mt-1 w-full min-h-[44px] sm:min-h-[36px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                    >
                      <option value="account-setup-pending">Account Setup Pending</option>
                      <option value="sandbox">Sandbox / Test Mode</option>
                      <option value="live">Live Production</option>
                    </select>
                  </div>
                </div>
              )}

              <p className="text-[11px] text-[#78716C] sepia:text-[#786552] dark:text-[#8E8A82]">{prov.notes}</p>
            </div>
          );
        })}
      </section>

      {/* Membership Plans */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Membership Plans &amp; Coin Allocations
          </h2>
          <span className="font-code text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums">
            Collected (settled): ${totalRevenueUsd.toFixed(2)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-reading text-base font-semibold">{plan.name}</h3>
                <span className="font-code text-xs font-semibold tabular-nums">
                  ${plan.priceMonthlyUsd.toFixed(2)}/mo
                </span>
              </div>
              <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                {plan.badgeLabel} · {plan.isActive ? 'Active' : 'Paused'}
              </p>
              <p className="font-code text-xs tabular-nums">
                {plan.goldCoinsIncluded} Gold · +{plan.bonusSilverCoins} Silver
              </p>
              {canManageRevenue && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlanId(plan.id);
                    setPlanName(plan.name);
                    setPlanPrice(plan.priceMonthlyUsd);
                    setPlanGold(plan.goldCoinsIncluded);
                    setPlanSilver(plan.bonusSilverCoins);
                    setPlanActive(plan.isActive);
                  }}
                  className="mt-2 min-h-[44px] sm:min-h-[32px] w-full sm:w-auto rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  Edit Plan
                </button>
              )}
            </div>
          ))}
        </div>

        {editingPlanId && canManageRevenue && (
          <div className="rounded-lg border border-[#1E3A8A]/40 sepia:border-[#78350F]/40 bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4 space-y-3">
            <h3 className="text-xs font-semibold">Edit Plan ({editingPlanId})</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="plan-name" className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Plan Name
                </label>
                <input
                  id="plan-name"
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="mt-1 w-full min-h-[44px] sm:min-h-[36px] rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="plan-price" className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Monthly USD
                </label>
                <input
                  id="plan-price"
                  type="number"
                  step="0.01"
                  value={planPrice}
                  onChange={(e) => setPlanPrice(Number(e.target.value) || 0)}
                  className="mt-1 w-full min-h-[44px] sm:min-h-[36px] rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 font-code text-xs"
                />
              </div>
              <div>
                <label htmlFor="plan-gold" className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Gold Coins
                </label>
                <input
                  id="plan-gold"
                  type="number"
                  value={planGold}
                  onChange={(e) => setPlanGold(Number(e.target.value) || 0)}
                  className="mt-1 w-full min-h-[44px] sm:min-h-[36px] rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 font-code text-xs"
                />
              </div>
              <div>
                <label htmlFor="plan-silver" className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Bonus Silver
                </label>
                <input
                  id="plan-silver"
                  type="number"
                  value={planSilver}
                  onChange={(e) => setPlanSilver(Number(e.target.value) || 0)}
                  className="mt-1 w-full min-h-[44px] sm:min-h-[36px] rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 font-code text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex min-h-[44px] items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={planActive}
                  onChange={(e) => setPlanActive(e.target.checked)}
                />
                <span>Plan visible &amp; active</span>
              </label>
              <div className="flex w-full sm:w-auto gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPlanId(null)}
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[36px] rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-3 py-1.5 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleSavePlan()}
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1 rounded bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Tier</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Transactions & Refunds Ledger */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 sm:p-5 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
          Transactions ({transactions.length}) &amp; Refunds ({refunds.length})
        </h2>

        {transactions.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            No payment transactions recorded yet while billing gateways await live activation.
          </p>
        ) : (
          <>
            {/* Mobile Transaction Cards */}
            <div className="space-y-3 md:hidden">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                        {tx.userEmail}
                      </p>
                      <p className="font-code text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
                        {tx.id} · {tx.providerId} · {tx.planId}
                      </p>
                    </div>
                    <span className="shrink-0 font-code text-xs font-semibold tabular-nums">
                      {tx.amountUsd.toFixed(2)} {tx.currency}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E5DFD3]/70 dark:border-[#2D3139]">
                    <span className="font-code text-[11px] uppercase text-[#57534E] dark:text-[#A19E95]">
                      Status: {tx.status}
                    </span>
                    {canManageRevenue && tx.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => setRefundTarget(tx)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Refund</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DFD3] dark:border-[#2D3139] text-[11px] text-[#78716C] dark:text-[#A19E95]">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">User</th>
                    <th className="py-2 pr-3">Gateway / Plan</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]/60 dark:divide-[#2D3139]">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2 pr-3 font-code">{tx.id}</td>
                      <td className="py-2 pr-3">{tx.userEmail}</td>
                      <td className="py-2 pr-3">
                        {tx.providerId} · {tx.planId}
                      </td>
                      <td className="py-2 pr-3 font-code tabular-nums">
                        {tx.amountUsd.toFixed(2)} {tx.currency}
                      </td>
                      <td className="py-2 pr-3 uppercase font-code">{tx.status}</td>
                      <td className="py-2 text-right">
                        {canManageRevenue && tx.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => setRefundTarget(tx)}
                            className="inline-flex items-center gap-1 rounded border border-red-200 dark:border-red-900 px-2.5 py-1 text-[11px] text-red-700 dark:text-red-300 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Refund</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <ConfirmActionModal
        isOpen={Boolean(refundTarget)}
        title="Process Transaction Refund"
        description={
          refundIsLiveProvider
            ? `Provider "${refundProvider?.label}" is in Live mode. Automated gateway refunds are NOT executed from this server — process the refund in your merchant dashboard first, then enter the external refund reference ID below to reconcile ${refundTarget?.amountUsd.toFixed(2)} ${refundTarget?.currency} (${refundTarget?.id}).`
            : `Record a ${refundProvider?.mode ?? 'sandbox'} ledger refund of ${refundTarget?.amountUsd.toFixed(2)} ${refundTarget?.currency} for "${refundTarget?.userEmail}" (${refundTarget?.id})?`
        }
        confirmLabel={refundIsLiveProvider ? 'Record Reconciled Refund' : 'Issue Ledger Refund'}
        requireReason
        reasonPlaceholder="Enter refund reason for audit & accounting ledger..."
        extraInput={{
          label: refundIsLiveProvider
            ? 'External Gateway Refund Reference (Required)'
            : 'External Gateway Refund Reference (Optional)',
          placeholder: 'e.g. re_3Qx7abc123 or PAYPAL-REF-901',
          required: Boolean(refundIsLiveProvider),
          minLength: 4,
          helperText: refundIsLiveProvider
            ? 'Required for live gateways so ledger entries match your merchant dashboard refund.'
            : 'Leave blank for sandbox ledger refunds, or supply a reference ID (>= 4 chars).',
        }}
        busy={Boolean(refundTarget && busyKey === `refund-${refundTarget.id}`)}
        onCancel={() => setRefundTarget(null)}
        onConfirm={({ reason, extraValue }) => void handleConfirmRefund(reason, extraValue)}
      />
    </div>
  );
}
