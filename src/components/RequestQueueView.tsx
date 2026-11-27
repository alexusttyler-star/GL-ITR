import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  ExternalLink,
  ListPlus,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  LANGUAGE_LABELS,
  WORK_FORMAT_LABELS,
  type CoinWallet,
  type DailyGoalId,
  type DailyGoalStatus,
  type NovelRequest,
  type NovelRequestStatus,
  type PaidCoinTierDescriptor,
  type VoteCoinType,
} from '../../shared/types';
import { api } from '../services/api';
import { CoverArtFrame } from './CoverArtFrame';

interface RequestQueueViewProps {
  onOpenBookById: (bookId: string) => void;
  onWalletUpdated?: (wallet: CoinWallet) => void;
  onOpenSubmitModal?: () => void;
  externalRequests?: NovelRequest[] | null;
}

const STATUS_LABELS: Record<NovelRequestStatus, string> = {
  queued: 'Queued for Review',
  'info-requested': 'Info Requested',
  approved: 'Approved for Translation',
  translating: 'AI Translating',
  'translated-review': 'Translation Ready',
  published: 'Published in Library',
  declined: 'Archived',
};

export function RequestQueueView({
  onOpenBookById,
  onWalletUpdated,
  onOpenSubmitModal,
  externalRequests = null,
}: RequestQueueViewProps) {
  const [requests, setRequests] = useState<NovelRequest[]>([]);
  const [wallet, setWallet] = useState<CoinWallet | null>(null);
  const [goals, setGoals] = useState<DailyGoalStatus[]>([]);
  const [tiers, setTiers] = useState<PaidCoinTierDescriptor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | NovelRequestStatus>('all');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const [tiersModalOpen, setTiersModalOpen] = useState(false);

  // Phase 4: Inline requester response state when moderators request more info
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [responseNote, setResponseNote] = useState('');
  const [responseSourceUrl, setResponseSourceUrl] = useState('');
  const [responseSampleTitle, setResponseSampleTitle] = useState('');
  const [responseSampleText, setResponseSampleText] = useState('');

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3600);
  };

  const onWalletUpdatedRef = useRef(onWalletUpdated);
  onWalletUpdatedRef.current = onWalletUpdated;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reqRes, walletRes] = await Promise.all([
        api.getNovelRequests(),
        api.getWalletAndGoals(),
      ]);
      setRequests(reqRes.requests);
      setWallet(walletRes.wallet);
      setGoals(walletRes.goals);
      setTiers(walletRes.tiers);
      onWalletUpdatedRef.current?.(walletRes.wallet);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load request queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (externalRequests && externalRequests.length > 0) {
      setRequests(externalRequests);
    }
  }, [externalRequests]);

  useEffect(() => {
    if (!tiersModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTiersModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tiersModalOpen]);

  const filteredRequests = useMemo(() => {
    const base =
      statusFilter === 'all' ? requests : requests.filter((r) => r.status === statusFilter);
    return [...base].sort((a, b) => b.priorityScore - a.priorityScore);
  }, [requests, statusFilter]);

  const handleVote = async (requestId: string, coinType: VoteCoinType, amount: number) => {
    const actionKey = `vote:${requestId}:${coinType}:${amount}`;
    setBusyActionId(actionKey);
    try {
      const res = await api.voteNovelRequest(requestId, coinType, amount);
      setRequests(res.requests);
      setWallet(res.wallet);
      onWalletUpdated?.(res.wallet);
      flashStatus(
        coinType === 'gold'
          ? `Voted +${amount} Golden Coin (+${amount * 100} priority pts) on "${res.request.title}".`
          : `Bumped "${res.request.title}" with +${amount} Silver Coins.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cast vote.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleClaimGoal = async (goalId: DailyGoalId) => {
    setBusyActionId(`goal:${goalId}`);
    try {
      const res = await api.claimDailyGoal(goalId);
      setWallet(res.wallet);
      setGoals(res.goals);
      onWalletUpdated?.(res.wallet);
      flashStatus(`Earned +${res.awardedSilver} Silver Coins from daily goal!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim reward.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConvertSilver = async () => {
    setBusyActionId('convert-silver');
    try {
      const res = await api.convertSilverToGold(1);
      setWallet(res.wallet);
      onWalletUpdated?.(res.wallet);
      flashStatus(`Converted ${res.convertedSilver} Silver Coins into ${res.gainedGold} Golden Coin!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not enough Silver Coins to convert.');
    } finally {
      setBusyActionId(null);
    }
  };

  const openRespondForm = (req: NovelRequest) => {
    if (respondingId === req.id) {
      setRespondingId(null);
      return;
    }
    setRespondingId(req.id);
    setResponseNote('');
    setResponseSourceUrl(req.sourceUrl ?? '');
    setResponseSampleTitle(req.sourceChapters[0]?.title ?? 'Chapter 1');
    setResponseSampleText('');
  };

  const handleRespondInfo = async (requestId: string) => {
    const trimmedNote = responseNote.trim();
    if (!trimmedNote) {
      setError('Enter your clarification or license response before submitting.');
      return;
    }
    setBusyActionId(`respond:${requestId}`);
    setError(null);
    try {
      const res = await api.respondToNovelRequestInfo(requestId, {
        responseNote: trimmedNote,
        ...(responseSourceUrl.trim() ? { sourceUrl: responseSourceUrl.trim() } : {}),
        ...(responseSampleText.trim()
          ? {
              sampleChapterTitle: responseSampleTitle.trim() || 'Chapter 1',
              sampleRawText: responseSampleText.trim(),
            }
          : {}),
      });
      setRequests(res.requests);
      setRespondingId(null);
      setResponseNote('');
      setResponseSourceUrl('');
      setResponseSampleText('');
      flashStatus(`Submitted clarification for "${res.request.title}" — returned to review queue.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit clarification.');
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8 sm:px-6 space-y-6 sm:space-y-8 overflow-x-hidden">
      {/* Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-4 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
            Community Curation &amp; Release Priority
          </p>
          <h1 className="mt-1 font-reading text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            Novel Request Queue
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Submit novels with cover art, title, author, and summary. Cast Golden Coins or Silver Coins earned from daily reading goals to prioritize upcoming AI-translated releases.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setTiersModalOpen(true)}
            data-testid="open-paid-tiers-btn"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3.5 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] cursor-pointer"
          >
            <Crown className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Coin Tiers</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSubmitModal?.()}
            data-testid="open-submit-request-btn"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Submit Novel</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          data-testid="request-queue-toast"
          className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200"
        >
          {statusMessage}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-300"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Coin Wallet & Daily Goals Grid */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Wallet Balance & 100 Silver -> 1 Gold Conversion */}
        <div
          data-testid="coin-wallet-card"
          className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                <Coins className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Your Priority Coin Wallet</span>
              </h2>
              <span className="font-code text-[11px] uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
                {wallet?.unlimitedTokens
                  ? `Patron · ${wallet.unlimitedReason === 'owner' ? 'Server Owner' : 'Admin'} Unlimited`
                  : `${wallet?.paidTier ?? 'free'} tier`}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-amber-300/70 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 p-3.5">
                <span className="text-[11px] font-medium text-amber-900 dark:text-amber-300">
                  Golden Coins
                </span>
                <p
                  data-testid="wallet-gold-balance"
                  className="mt-1 font-code text-2xl font-semibold tabular-nums text-amber-800 dark:text-amber-200"
                >
                  {wallet ? (wallet.unlimitedTokens ? '∞ Unlimited' : wallet.goldCoins) : '—'}
                </p>
                <span className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                  1 Gold = 100 pts
                </span>
              </div>

              <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3.5">
                <span className="text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]">
                  Silver Coins
                </span>
                <p
                  data-testid="wallet-silver-balance"
                  className="mt-1 font-code text-2xl font-semibold tabular-nums text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
                >
                  {wallet ? (wallet.unlimitedTokens ? '∞ Unlimited' : wallet.silverCoins) : '—'}
                </p>
                <span className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                  100 Silver = 1 Gold
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-4">
            <button
              type="button"
              disabled={
                !wallet ||
                (!wallet.unlimitedTokens && wallet.silverCoins < 100) ||
                busyActionId === 'convert-silver'
              }
              onClick={() => void handleConvertSilver()}
              data-testid="convert-silver-btn"
              className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {wallet?.unlimitedTokens ? 'Unlimited Balance Active' : 'Convert 100 Silver → 1 Gold'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTiersModalOpen(true)}
              className="min-h-[44px] sm:min-h-0 px-2 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] hover:underline cursor-pointer"
            >
              Get more coins →
            </button>
          </div>
        </div>

        {/* Daily Goals for Silver Coins */}
        <div
          data-testid="daily-goals-card"
          className="lg:col-span-7 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                <Award className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                <span>Daily Goals · Earn Silver Coins</span>
              </h2>
              <p className="mt-0.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Complete daily reading habits to earn Silver Coins and bump queued requests or convert to Gold.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {goals.map((goal) => {
              const claiming = busyActionId === `goal:${goal.id}`;
              return (
                <div
                  key={goal.id}
                  data-testid={`daily-goal-${goal.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8]/70 dark:bg-[#121316] px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                        {goal.title}
                      </span>
                      <span className="shrink-0 font-code text-[11px] font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                        +{goal.rewardSilver} Silver
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      {goal.description} · {goal.progressText}
                    </p>
                  </div>

                  {goal.claimed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Claimed</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!goal.completed || claiming}
                      onClick={() => void handleClaimGoal(goal.id)}
                      data-testid={`claim-goal-btn-${goal.id}`}
                      className="min-h-[44px] sm:min-h-0 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {claiming
                        ? 'Claiming...'
                        : goal.completed
                          ? `Claim +${goal.rewardSilver} Silver`
                          : 'In Progress'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Filter Tabs */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            <ListPlus className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>Ranked Release Queue ({filteredRequests.length})</span>
          </h2>

          <div className="flex flex-nowrap overflow-x-auto no-scrollbar snap-x sm:flex-wrap items-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-1 w-full sm:w-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'queued', label: 'Queued' },
                { id: 'info-requested', label: 'Info Requested' },
                { id: 'approved', label: 'Approved' },
                { id: 'translated-review', label: 'Translated Draft' },
                { id: 'published', label: 'Published' },
              ] as Array<{ id: 'all' | NovelRequestStatus; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                data-testid={`request-filter-${tab.id}`}
                className={`snap-start min-h-[40px] sm:min-h-0 shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                    : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] dark:hover:text-[#ECEAE4]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-4" aria-busy="true">
            <div className="h-36 animate-pulse rounded-xl bg-[#E5DFD3]/45 dark:bg-[#1A1C20]" />
            <div className="h-36 animate-pulse rounded-xl bg-[#E5DFD3]/45 dark:bg-[#1A1C20]" />
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FFFFFF] dark:bg-[#1A1C20] p-10 text-center">
            <p className="text-sm font-medium text-[#1C1917] dark:text-[#ECEAE4]">
              No requests match this status filter yet.
            </p>
            <button
              type="button"
              onClick={() => onOpenSubmitModal?.()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Submit First Request</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4" data-testid="novel-requests-list">
            {filteredRequests.map((req, index) => {
              const isPublished = req.status === 'published' && req.publishedBookId;
              return (
                <article
                  key={req.id}
                  data-testid={`novel-request-card-${req.id}`}
                  className="flex flex-col gap-4 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 sm:flex-row"
                >
                  <CoverArtFrame src={req.coverArtUrl} title={req.title} author={req.author} size="lg" />

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="font-code font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] tabular-nums">
                            Rank #{index + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{STATUS_LABELS[req.status]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-1.5 py-0.5 text-[10px] font-semibold">
                            {WORK_FORMAT_LABELS[req.workFormat ?? 'webnovel']}
                          </span>
                          {(req.priorityLevel === 'urgent' || req.priorityLevel === 'high') && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-code text-[10px] font-semibold uppercase ${
                                req.priorityLevel === 'urgent'
                                  ? 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                              }`}
                            >
                              {req.priorityLevel}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{LANGUAGE_LABELS[req.sourceLanguage]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{req.category}</span>
                        </div>
                        <span className="font-code font-semibold text-[#1C1917] dark:text-[#ECEAE4] tabular-nums">
                          {req.priorityScore.toLocaleString()} Priority Pts
                        </span>
                      </div>

                      <h3 className="mt-1.5 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                        {req.title}
                      </h3>
                      <p className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        By {req.author} · Requested by {req.submittedByName}
                        {req.assignedModeratorEmail ? ` · Reviewer: ${req.assignedModeratorEmail}` : ''}
                      </p>
                      {req.sourceUrl && (
                        <a
                          href={req.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`novel-request-source-${req.id}`}
                          className="mt-1 inline-flex max-w-full items-center gap-1 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{req.sourceUrl}</span>
                        </a>
                      )}
                      <p className="mt-2.5 text-sm leading-relaxed text-[#57534E] sepia:text-[#5E4D3B] dark:text-[#C7C4BA]">
                        {req.summary}
                      </p>

                      {req.status === 'info-requested' && (
                        <div
                          data-testid={`request-info-callout-${req.id}`}
                          className="mt-3 rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/25 p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0 flex-1">
                              <AlertCircle className="h-4 w-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                                  Moderator Requested Additional Info
                                </p>
                                <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300 break-words">
                                  {req.infoRequestedNote || 'Please verify original work source or add sample chapter text.'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openRespondForm(req)}
                              data-testid={`respond-info-toggle-${req.id}`}
                              className="min-h-[40px] sm:min-h-[32px] rounded-lg bg-amber-700 dark:bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer shrink-0"
                            >
                              {respondingId === req.id ? 'Close Form' : 'Provide Info'}
                            </button>
                          </div>

                          {respondingId === req.id && (
                            <div
                              data-testid={`respond-info-form-${req.id}`}
                              className="space-y-2.5 border-t border-amber-300/60 dark:border-amber-800/50 pt-2.5"
                            >
                              <div>
                                <label
                                  htmlFor={`resp-note-${req.id}`}
                                  className="block text-[11px] font-semibold text-amber-900 dark:text-amber-200"
                                >
                                  Clarification / License Note *
                                </label>
                                <textarea
                                  id={`resp-note-${req.id}`}
                                  rows={2}
                                  value={responseNote}
                                  onChange={(e) => setResponseNote(e.target.value)}
                                  data-testid={`respond-info-note-${req.id}`}
                                  placeholder="Provide publisher link, attribution confirmation, or context..."
                                  className="mt-1 w-full rounded-lg border border-amber-300 dark:border-amber-800 bg-[#FFFFFF] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                                />
                              </div>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <input
                                  type="url"
                                  aria-label="Updated source URL"
                                  value={responseSourceUrl}
                                  onChange={(e) => setResponseSourceUrl(e.target.value)}
                                  placeholder="Optional updated source URL (https://...)"
                                  className="min-h-[40px] sm:min-h-[34px] w-full rounded-lg border border-amber-300 dark:border-amber-800 bg-[#FFFFFF] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                                />
                                <input
                                  type="text"
                                  aria-label="Sample chapter heading"
                                  value={responseSampleTitle}
                                  onChange={(e) => setResponseSampleTitle(e.target.value)}
                                  placeholder="Sample chapter heading"
                                  className="min-h-[40px] sm:min-h-[34px] w-full rounded-lg border border-amber-300 dark:border-amber-800 bg-[#FFFFFF] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                                />
                              </div>
                              <textarea
                                rows={2}
                                aria-label="Optional sample chapter text"
                                value={responseSampleText}
                                onChange={(e) => setResponseSampleText(e.target.value)}
                                placeholder="Optional sample chapter excerpt..."
                                className="w-full rounded-lg border border-amber-300 dark:border-amber-800 bg-[#FFFFFF] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                              />
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  disabled={busyActionId === `respond:${req.id}`}
                                  onClick={() => void handleRespondInfo(req.id)}
                                  data-testid={`respond-info-submit-${req.id}`}
                                  className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                >
                                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>
                                    {busyActionId === `respond:${req.id}` ? 'Submitting...' : 'Submit & Re-Queue'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {(req.actionHistory?.length ?? 0) > 0 && (
                        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#78716C] dark:text-[#8E8A82]">
                          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            Latest update: <strong className="uppercase">{req.actionHistory![0].action}</strong>
                            {req.actionHistory![0].note ? ` — ${req.actionHistory![0].note}` : ''}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD3]/70 sepia:border-[#DFD2B7]/70 dark:border-[#2D3139]/70 pt-3">
                      <div className="flex items-center gap-4 font-code text-xs tabular-nums text-[#57534E] dark:text-[#A19E95]">
                        <span>{req.goldVotes} Gold votes</span>
                        <span>{req.silverVotes} Silver votes</span>
                      </div>

                      {isPublished ? (
                        <button
                          type="button"
                          onClick={() => onOpenBookById(req.publishedBookId!)}
                          className="min-h-[44px] sm:min-h-0 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 dark:bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                        >
                          <span>Read in Library</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            disabled={
                              !wallet ||
                              (!wallet.unlimitedTokens && wallet.goldCoins < 1) ||
                              Boolean(busyActionId)
                            }
                            onClick={() => void handleVote(req.id, 'gold', 1)}
                            data-testid={`vote-gold-${req.id}`}
                            className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 dark:bg-amber-500 px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>+1 Gold (+100 pts)</span>
                          </button>

                          <button
                            type="button"
                            disabled={
                              !wallet ||
                              (!wallet.unlimitedTokens && wallet.silverCoins < 25) ||
                              Boolean(busyActionId)
                            }
                            onClick={() => void handleVote(req.id, 'silver', 25)}
                            data-testid={`vote-silver-25-${req.id}`}
                            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <span>+25 Silver</span>
                          </button>

                          <button
                            type="button"
                            disabled={
                              !wallet ||
                              (!wallet.unlimitedTokens && wallet.silverCoins < 100) ||
                              Boolean(busyActionId)
                            }
                            onClick={() => void handleVote(req.id, 'silver', 100)}
                            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <span>+100 Silver</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Paid Coin Tiers Modal (External Payment Account Configured Separately) */}
      {tiersModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Paid Coin Tiers"
          data-testid="paid-tiers-modal"
          onClick={() => setTiersModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 shadow-2xl space-y-5"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-[#D6CEBE] dark:bg-[#3A3F4B] sm:hidden" />
            <div className="flex items-start justify-between gap-3 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-4">
              <div>
                <h2 className="flex items-center gap-2 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                  <Crown className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>Paid Coin Tiers &amp; Patron Allocations</span>
                </h2>
                <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Review tier allotments for Golden Coins. Merchant payment account is configured separately outside this reader preview.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTiersModalOpen(false)}
                aria-label="Close tiers dialog"
                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center rounded-lg p-1.5 text-[#57534E] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {tiers.map((tier) => (
                <div
                  key={tier.id}
                  data-testid={`paid-tier-${tier.id}`}
                  className="flex flex-col justify-between rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-4"
                >
                  <div>
                    <span className="font-code text-[10px] font-semibold uppercase tracking-wider text-[#1E3A8A] dark:text-[#93C5FD]">
                      {tier.badgeLabel}
                    </span>
                    <h3 className="mt-1 font-reading text-lg font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                      {tier.name}
                    </h3>
                    <p className="mt-1 font-code text-xl font-semibold text-amber-700 dark:text-amber-300">
                      {tier.priceDisplay}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                      {tier.goldCoinsIncluded} Golden Coins · +{tier.bonusSilverCoins} Silver Bonus
                    </p>

                    <ul className="mt-3 space-y-1.5 text-xs text-[#57534E] dark:text-[#A19E95]">
                      {tier.perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-3">
                    <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                      {tier.billingNote}
                    </p>
                    <span className="mt-2 inline-block w-full rounded-lg border border-dashed border-[#D6CEBE] dark:border-[#3A3F4B] py-1.5 text-center text-[11px] font-medium text-[#78716C] dark:text-[#8E8A82]">
                      Billing Setup Pending
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
