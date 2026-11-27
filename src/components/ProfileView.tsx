import { useEffect, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Coins,
  Gift,
  Languages,
  ListPlus,
  LogIn,
  MessageSquare,
  Settings,
  ShieldCheck,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import type { ProfileSectionId } from '../../shared/appRoutes';
import type {
  CoinWallet,
  CommunityTag,
  GiftTransactionRecord,
  PublicIdentityMode,
  ReadingMilestonesSummary,
  TasteSurveyProfile,
  UserSettings,
} from '../../shared/types';
import { resolvePublicDisplayName } from '../../shared/userIdentity';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import type { SettingsSectionId } from './BannerProfileMenu';
import { ReadingMilestonesCard } from './ReadingMilestonesCard';
import type { AppRoute } from './TopBar';

interface ProfileViewProps {
  settings: UserSettings;
  activeSection?: ProfileSectionId;
  focusSection?: SettingsSectionId | null;
  onSelectSection?: (section: ProfileSectionId) => void;
  milestones: ReadingMilestonesSummary | null;
  milestonesLoading?: boolean;
  wallet: CoinWallet | null;
  communityTags?: CommunityTag[];
  tasteProfile?: TasteSurveyProfile | null;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
  onOpenTasteSurvey?: () => void;
  onOpenAdultGate?: () => void;
  onTasteUpdated?: (profile: TasteSurveyProfile) => void;
}

export function ProfileView({
  milestones,
  milestonesLoading = false,
  wallet,
  onNavigate,
  onOpenAuth,
}: ProfileViewProps) {
  const {
    user,
    cloudSyncStatus,
    isAdmin,
    isOwner,
    adminRole,
    publicIdentity,
    publicDisplayName,
    updatePublicIdentity,
  } = useAuth();

  const [gifts, setGifts] = useState<GiftTransactionRecord[]>([]);

  // Public identity form state
  const [usernameInput, setUsernameInput] = useState(publicIdentity.username);
  const [pseudonymInput, setPseudonymInput] = useState(publicIdentity.pseudonym);
  const [epitaphInput, setEpitaphInput] = useState(publicIdentity.epitaph);
  const [identityModeInput, setIdentityModeInput] = useState<PublicIdentityMode>(
    publicIdentity.identityMode
  );
  const [hideRealNameInput, setHideRealNameInput] = useState<boolean>(
    publicIdentity.hideRealName
  );
  const [identitySaving, setIdentitySaving] = useState(false);
  const [identityFeedback, setIdentityFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setUsernameInput(publicIdentity.username);
    setPseudonymInput(publicIdentity.pseudonym);
    setEpitaphInput(publicIdentity.epitaph);
    setIdentityModeInput(publicIdentity.identityMode);
    setHideRealNameInput(publicIdentity.hideRealName);
  }, [
    publicIdentity.username,
    publicIdentity.pseudonym,
    publicIdentity.epitaph,
    publicIdentity.identityMode,
    publicIdentity.hideRealName,
  ]);

  useEffect(() => {
    if (!user) {
      setGifts([]);
      return;
    }
    let active = true;
    void api
      .listUserGifts()
      .then((res) => {
        if (active) setGifts(res.transactions);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const previewDisplayName = resolvePublicDisplayName(
    {
      ...publicIdentity,
      username: usernameInput,
      pseudonym: pseudonymInput,
      epitaph: epitaphInput,
      identityMode: identityModeInput,
      hideRealName: hideRealNameInput,
    },
    user?.uid ?? 'guest-reader'
  );

  const handleSaveIdentity = async (event: FormEvent) => {
    event.preventDefault();
    if (identitySaving) return;
    setIdentitySaving(true);
    setIdentityFeedback(null);
    try {
      const effectiveMode: PublicIdentityMode =
        hideRealNameInput && identityModeInput === 'account-name'
          ? 'pseudonym'
          : identityModeInput;

      const res = await updatePublicIdentity({
        username: usernameInput,
        pseudonym: pseudonymInput,
        epitaph: epitaphInput,
        identityMode: effectiveMode,
        hideRealName: hideRealNameInput,
      });

      if (!res.ok) {
        setIdentityFeedback({
          type: 'error',
          message: res.error || 'Could not update public identity.',
        });
        return;
      }

      setIdentityFeedback({
        type: 'success',
        message: 'Public pseudonym, handle, and privacy preference saved.',
      });
    } finally {
      setIdentitySaving(false);
    }
  };

  const isUnlimitedStaff = Boolean(wallet?.unlimitedTokens);

  return (
    <main
      data-testid="profile-page"
      className="mx-auto max-w-5xl px-3 py-4 sm:px-6 sm:py-8 space-y-4 sm:space-y-6 overflow-x-hidden"
    >
      {/* Profile Identity Header (Privacy-first: never shows raw legal name or email) */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#121316] text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
              <UserIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  data-testid="profile-public-name"
                  className="font-reading text-xl sm:text-2xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate"
                >
                  {publicDisplayName}
                </h1>
                {(isOwner || isAdmin) && (
                  <span
                    data-testid="profile-staff-badge"
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 font-code text-[10px] font-semibold uppercase text-emerald-800 dark:text-emerald-200 whitespace-nowrap"
                  >
                    {isOwner ? 'Server Owner' : adminRole}
                  </span>
                )}
              </div>

              <p className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
                @{publicIdentity.username}
                {' · '}
                {publicIdentity.hideRealName ? 'Real Name Hidden' : 'Account Name Unlocked'}
                {user ? ` · Cloud Sync: ${cloudSyncStatus}` : ' · Guest Session'}
              </p>

              {publicIdentity.epitaph && (
                <p
                  data-testid="profile-public-epitaph"
                  className="mt-1 text-xs italic text-[#78716C] sepia:text-[#786552] dark:text-[#A19E95] line-clamp-2"
                >
                  “{publicIdentity.epitaph}”
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!user && (
              <button
                type="button"
                onClick={onOpenAuth}
                data-testid="profile-signin-btn"
                className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Library</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('glossary')}
              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Glossary</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Community</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              data-testid="profile-open-settings-btn"
              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Settings</span>
            </button>
            {(isAdmin || isOwner) && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                data-testid="profile-admin-btn"
                className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Administration</span>
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="space-y-4 sm:space-y-6" data-testid="profile-section-overview">
          {/* Public Identity & Pseudonym Editor */}
          <section
            data-testid="profile-identity-editor"
            className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5DFD3]/70 sepia:border-[#DFD2B7]/70 dark:border-[#2D3139] pb-3.5">
              <div>
                <h2 className="flex items-center gap-2 font-reading text-base sm:text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                  <UserCheck className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
                  <span>Public Identity, Pseudonym &amp; Epitaph</span>
                </h2>
                <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Your email address and real account name stay hidden by default. Choose the pseudonym, @username, and epitaph others see across Community, comments, requests, and guilds.
                </p>
              </div>
              <div className="text-left sm:text-right text-xs">
                <span className="block text-[10px] uppercase tracking-wider text-[#78716C] dark:text-[#A19E95]">
                  Public Preview
                </span>
                <span
                  data-testid="identity-public-preview"
                  className="font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
                >
                  {previewDisplayName}
                </span>
              </div>
            </div>

            <form onSubmit={(e) => void handleSaveIdentity(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="identity-mode-select"
                    className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                  >
                    Public Display Mode
                  </label>
                  <select
                    id="identity-mode-select"
                    data-testid="identity-mode-select"
                    value={identityModeInput}
                    onChange={(e) => setIdentityModeInput(e.target.value as PublicIdentityMode)}
                    className="mt-1.5 min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs sm:text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
                  >
                    <option value="anonymous">Anonymous Reader Handle (Default Safe)</option>
                    <option value="pseudonym">Custom Pen Name / Pseudonym</option>
                    <option value="username">@Username Handle</option>
                    {!hideRealNameInput && (
                      <option value="account-name">Verified Account Name</option>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="identity-username-input"
                    className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                  >
                    Unique @Username
                  </label>
                  <input
                    id="identity-username-input"
                    data-testid="identity-username-input"
                    type="text"
                    maxLength={28}
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="e.g. lantern-archivist"
                    className="mt-1.5 min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs sm:text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="identity-pseudonym-input"
                    className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                  >
                    Pseudonym / Pen Name
                  </label>
                  <input
                    id="identity-pseudonym-input"
                    data-testid="identity-pseudonym-input"
                    type="text"
                    maxLength={48}
                    value={pseudonymInput}
                    onChange={(e) => setPseudonymInput(e.target.value)}
                    placeholder="e.g. Night-Lamp Chronicler"
                    className="mt-1.5 min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs sm:text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="identity-epitaph-input"
                    className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                  >
                    Epitaph / Reader Motto (Optional)
                  </label>
                  <input
                    id="identity-epitaph-input"
                    data-testid="identity-epitaph-input"
                    type="text"
                    maxLength={140}
                    value={epitaphInput}
                    onChange={(e) => setEpitaphInput(e.target.value)}
                    placeholder="e.g. Collecting footnotes across centuries."
                    className="mt-1.5 min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs sm:text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-3 text-xs cursor-pointer">
                <div className="space-y-0.5">
                  <span className="block font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    Hide Real Name &amp; Email Everywhere
                  </span>
                  <span className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    Prevents your Google, Apple, GitHub, or Email sign-in name from ever appearing in profiles, rooms, comments, or guilds.
                  </span>
                </div>
                <input
                  type="checkbox"
                  data-testid="identity-hide-real-name-toggle"
                  checked={hideRealNameInput}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setHideRealNameInput(checked);
                    if (checked && identityModeInput === 'account-name') {
                      setIdentityModeInput('pseudonym');
                    }
                  }}
                  className="h-4 w-4 shrink-0 rounded border-[#D6CEBE] text-[#1E3A8A]"
                />
              </label>

              {identityFeedback && (
                <p
                  role="status"
                  data-testid="identity-save-feedback"
                  className={`text-xs font-medium ${
                    identityFeedback.type === 'error'
                      ? 'text-red-700 dark:text-red-300'
                      : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {identityFeedback.message}
                </p>
              )}

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={identitySaving}
                  data-testid="save-public-identity-btn"
                  className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{identitySaving ? 'Saving...' : 'Save Public Identity'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Coin Wallet & Virtual Gifts Ledger */}
          <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
            <section
              data-testid="profile-coin-wallet"
              className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 font-reading text-base font-semibold">
                  <Coins className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                  <span>Coin Wallet</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('requests')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:underline whitespace-nowrap cursor-pointer"
                >
                  <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Request Queue →</span>
                </button>
              </div>

              {isUnlimitedStaff && (
                <div
                  data-testid="profile-unlimited-wallet-notice"
                  className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200"
                >
                  Patron Privilege Active ·{' '}
                  {wallet?.unlimitedReason === 'owner'
                    ? 'Server Owner Unlimited Tokens'
                    : 'Administrator Unlimited Tokens'}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 font-code tabular-nums">
                <div className="rounded-lg border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#121316] p-3">
                  <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95]">
                    Golden Coins
                  </span>
                  <span
                    data-testid="profile-gold-balance"
                    className="mt-0.5 block text-lg font-semibold text-[#1C1917] dark:text-[#ECEAE4]"
                  >
                    {isUnlimitedStaff ? '∞ Unlimited' : (wallet?.goldCoins ?? 0)}
                  </span>
                </div>
                <div className="rounded-lg border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#121316] p-3">
                  <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95]">
                    Silver Coins
                  </span>
                  <span
                    data-testid="profile-silver-balance"
                    className="mt-0.5 block text-lg font-semibold text-[#1C1917] dark:text-[#ECEAE4]"
                  >
                    {isUnlimitedStaff ? '∞ Unlimited' : (wallet?.silverCoins ?? 0)}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                Earn Silver Coins by completing reading goals; vote on novel requests or send virtual gifts to fellow readers, translators, and guilds.
              </p>
            </section>

            <section
              data-testid="profile-virtual-gifts"
              className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 font-reading text-base font-semibold">
                  <Gift className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                  <span>Virtual Gifts History</span>
                </h2>
                <span className="font-code text-[11px] text-[#57534E]">{gifts.length} records</span>
              </div>

              {!user ? (
                <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                  Sign in to view virtual gifts sent and received across community rooms and guilds.
                </p>
              ) : gifts.length === 0 ? (
                <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                  No virtual gifts recorded yet. Visit Community Rooms or Guilds to send a Tea, Scroll, Lantern, or Seal!
                </p>
              ) : (
                <ul className="divide-y divide-[#E5DFD3] dark:divide-[#2D3139] max-h-36 overflow-y-auto text-xs">
                  {gifts.slice(0, 6).map((g) => (
                    <li key={g.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {g.giftName} · {g.senderName} → {g.recipientName}
                        </p>
                        {g.message && (
                          <p className="text-[11px] text-[#57534E] truncate">“{g.message}”</p>
                        )}
                      </div>
                      <span className="font-code text-[11px] shrink-0">
                        {g.coinCost} {g.coinType}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Reading Milestones & Badges */}
          <ReadingMilestonesCard milestones={milestones} loading={milestonesLoading} />
        </div>
    </main>
  );
}
