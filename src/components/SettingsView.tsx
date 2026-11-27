import { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Coins,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Languages,
  LogIn,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCog,
} from 'lucide-react';
import type { ProfileSectionId, SettingsSectionTabId } from '../../shared/appRoutes';
import {
  DEFAULT_ACCESSIBILITY_SETTINGS,
  mergeAccessibilitySettings,
  resolveEffectiveReadingFontKey,
  resolveSensitivityThresholds,
} from '../../shared/accessibility';
import { ADULT_CONTENT_POLICY_VERSION, DEFAULT_ADULT_CONTENT_GATE } from '../../shared/communityTags';
import { DATA_RETENTION_POLICY } from '../../shared/platformCompliance';
import {
  resolveReaderConfiguration,
  deriveLegacyReadingStyle,
  resolveSwipePageAction,
} from '../../shared/readingStyles';
import {
  LANGUAGE_LABELS,
  TRANSLATION_STYLE_LABELS,
  type AccountDeletionResult,
  type ApiConnectionMode,
  type AutoScrollSpeed,
  type CommunityTag,
  type DataRetentionPolicyInfo,
  type DyslexiaFontChoice,
  type GlossaryTapSensitivity,
  type HighlightHoldSensitivity,
  type LanguageCode,
  type PageTurnDirection,
  type ParagraphSpacing,
  type ProviderDescriptor,
  type ReaderLayoutMode,
  type ReaderPopupSensitivity,
  type ReaderTheme,
  type ReadingWidth,
  type ScrollBehaviorPreference,
  type TasteSurveyProfile,
  type TextDirectionPreference,
  type TranslationDisplayMode,
  type TranslationProviderStatus,
  type TranslationStyle,
  type UserSettings,
  type WalletLedgerEntry,
} from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { AccessibilityCenterPanel } from './AccessibilityCenterPanel';
import { ConfirmActionModal } from './admin/ConfirmActionModal';
import type { SettingsSectionId } from './BannerProfileMenu';
import { NavigationDiagram } from './NavigationDiagrams';

const PROVIDER_STATUS_LABELS: Record<TranslationProviderStatus, string> = {
  'live-active': 'Live Ready (Verified)',
  'connection-verified': 'Connection Verified',
  'mock-active': 'Available (Built-in Mock)',
  'secret-unverified': 'Key Detected (Test Needed)',
  'secret-missing': 'Unavailable (Server Key Missing)',
  'adapter-not-implemented': 'Adapter Not Implemented (Real API Required)',
  'model-unavailable': 'Model Unavailable',
  'invalid-credential': 'Invalid Credential',
  'quota-limit': 'Quota / Rate Limit Reached',
  'network-error': 'Network Unreachable',
};

interface SettingsViewProps {
  settings: UserSettings;
  activeTab?: SettingsSectionTabId;
  onSelectTab?: (tab: SettingsSectionTabId) => void;
  focusSection?: SettingsSectionId | null;
  sectionFilter?: ProfileSectionId | 'all';
  embedded?: boolean;
  communityTags?: CommunityTag[];
  tasteProfile?: TasteSurveyProfile | null;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onOpenAuth?: () => void;
  onOpenTasteSurvey?: () => void;
  onOpenAdultGate?: () => void;
  onTasteUpdated?: (profile: TasteSurveyProfile) => void;
}

const SETTINGS_TABS: Array<{
  id: SettingsSectionTabId;
  label: string;
  Icon: typeof SlidersHorizontal;
}> = [
  { id: 'reading', label: 'Reading', Icon: SlidersHorizontal },
  { id: 'languages', label: 'Translation', Icon: Languages },
  { id: 'providers', label: 'AI Providers', Icon: Cpu },
  { id: 'accessibility', label: 'Accessibility', Icon: Accessibility },
  { id: 'privacy', label: 'Privacy & Taste', Icon: ShieldCheck },
  { id: 'account', label: 'Account & Sync', Icon: UserCog },
];

export function SettingsView({
  settings,
  activeTab,
  onSelectTab,
  focusSection = null,
  sectionFilter = 'all',
  embedded = false,
  communityTags = [],
  tasteProfile = null,
  onUpdateSettings,
  onOpenAuth,
  onOpenTasteSurvey,
  onOpenAdultGate,
  onTasteUpdated,
}: SettingsViewProps) {
  const {
    user,
    backendVerified,
    cloudSyncStatus,
    publicIdentity,
    publicDisplayName,
    resendVerificationEmail,
    signOutUser,
    deleteOwnAccount,
  } = useAuth();

  const [providers, setProviders] = useState<ProviderDescriptor[]>([]);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [savedToast, setSavedToast] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [verificationResent, setVerificationResent] = useState(false);
  const [revealPrivateEmail, setRevealPrivateEmail] = useState(false);
  const [retentionPolicy, setRetentionPolicy] =
    useState<DataRetentionPolicyInfo>(DATA_RETENTION_POLICY);
  const [walletLedger, setWalletLedger] = useState<WalletLedgerEntry[]>([]);
  const [showWalletLedger, setShowWalletLedger] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    result?: AccountDeletionResult;
  } | null>(null);
  const [connResult, setConnResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs: number;
  } | null>(null);

  const loadProviders = async () => {
    setProvidersLoading(true);
    try {
      const res = await api.getProviders();
      setProviders(res.providers);
    } finally {
      setProvidersLoading(false);
    }
  };

  useEffect(() => {
    void loadProviders();
    void api
      .getDataRetentionPolicy()
      .then((res) => setRetentionPolicy(res.policy))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!showWalletLedger) return;
    void api
      .getWalletLedger()
      .then((res) => setWalletLedger(res.ledger))
      .catch(() => {});
  }, [showWalletLedger, user?.uid]);

  const [localTab, setLocalTab] = useState<SettingsSectionTabId>(activeTab ?? 'reading');

  useEffect(() => {
    if (activeTab) {
      setLocalTab(activeTab);
    }
  }, [activeTab]);

  const currentTab: SettingsSectionTabId = activeTab ?? localTab;
  const handleSelectTab = (next: SettingsSectionTabId) => {
    setLocalTab(next);
    onSelectTab?.(next);
  };
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const sectionMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sectionMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (sectionMenuRef.current && !sectionMenuRef.current.contains(event.target as Node)) {
        setSectionMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSectionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sectionMenuOpen]);

  useEffect(() => {
    if (!focusSection) return;
    const mappedTab: SettingsSectionTabId =
      focusSection === 'translation'
        ? 'languages'
        : focusSection === 'providers'
          ? 'providers'
          : focusSection === 'accessibility'
            ? 'accessibility'
            : focusSection === 'adult-content'
              ? 'privacy'
              : 'account';
    setLocalTab(mappedTab);
    const targetId =
      focusSection === 'translation'
        ? 'settings-translation'
        : focusSection === 'providers'
          ? 'settings-providers'
          : focusSection === 'accessibility'
            ? 'settings-accessibility'
            : focusSection === 'adult-content'
              ? 'settings-adult-content'
              : 'settings-account';
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusSection]);

  const resolvedReader = resolveReaderConfiguration(settings);
  const accessibilityState = mergeAccessibilitySettings(
    settings.accessibility ?? DEFAULT_ACCESSIBILITY_SETTINGS
  );
  const sensitivityThresholds = resolveSensitivityThresholds(accessibilityState);
  const swipePreviewOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [swipePreviewFeedback, setSwipePreviewFeedback] = useState(
    'Swipe or drag across this pad to preview your page-turn direction.'
  );
  const adultGate = settings.adultContentGate ?? DEFAULT_ADULT_CONTENT_GATE;
  const hiddenTagIds = settings.hiddenTagIds ?? [];

  const handleUpdateReaderConfig = async (patch: {
    readerLayoutMode?: ReaderLayoutMode;
    pageTurnDirection?: PageTurnDirection;
    textDirection?: TextDirectionPreference;
  }) => {
    const nextLayout = patch.readerLayoutMode ?? resolvedReader.layoutMode;
    const nextTurn = patch.pageTurnDirection ?? resolvedReader.pageTurnDirection;
    const nextLegacy = deriveLegacyReadingStyle(nextLayout, nextTurn);
    await handlePatch({
      ...patch,
      readerLayoutMode: nextLayout,
      pageTurnDirection: nextTurn,
      writingMode: 'horizontal-tb',
      readingStyle: nextLegacy,
    });
  };

  const handlePatch = async (patch: Partial<UserSettings>) => {
    await onUpdateSettings(patch);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnResult(null);
    try {
      const res = await api.testProviderConnection(settings.activeProviderId);
      setConnResult({ ok: res.ok, message: res.message, latencyMs: res.latencyMs });
    } catch (err) {
      setConnResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Test failed.',
        latencyMs: 0,
      });
    } finally {
      setTestingConn(false);
    }
  };

  const handleConfirmOwnAccountDeletion = async () => {
    setDeletingAccount(true);
    setDeleteFeedback(null);
    try {
      const res = await deleteOwnAccount();
      if (!res.ok) {
        setDeleteFeedback({
          type: 'error',
          message: res.error || 'Could not complete account deletion.',
        });
        setDeleteModalOpen(false);
        return;
      }
      setDeleteModalOpen(false);
      setDeleteFeedback({
        type: 'success',
        message:
          res.error ||
          'Your Firebase Authentication login, personal Firestore sync records, and platform account profile have been deleted.',
        result: res.result,
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  const ContainerTag = embedded ? 'div' : 'main';
  const showAll = embedded && sectionFilter === 'all';
  const showReading = embedded ? showAll || sectionFilter === 'reading' : currentTab === 'reading';
  const showLanguages = embedded ? showAll || sectionFilter === 'languages' : currentTab === 'languages';
  const showProviders = embedded ? showAll || sectionFilter === 'languages' : currentTab === 'providers';
  const showAccessibility = embedded
    ? showAll || sectionFilter === 'accessibility'
    : currentTab === 'accessibility';
  const showPrivacy = embedded ? showAll || sectionFilter === 'privacy' : currentTab === 'privacy';
  const showAccount = embedded ? showAll || sectionFilter === 'overview' : currentTab === 'account';

  return (
    <ContainerTag
      className={
        embedded
          ? 'space-y-4 sm:space-y-6'
          : 'mx-auto max-w-5xl px-3 py-4 sm:px-6 sm:py-8 space-y-4 sm:space-y-6 overflow-x-hidden'
      }
      data-testid="settings-view"
    >
      {!embedded ? (
        <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
            <div>
              <h1 className="font-reading text-xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                Settings
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Configure reading preferences, translation style, AI providers, accessibility, privacy, and cloud sync.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {savedToast && (
                <span
                  role="status"
                  className="text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
                >
                  Saved
                </span>
              )}
            </div>
          </div>

          <div
            ref={sectionMenuRef}
            data-testid="settings-section-tabs"
            className="relative border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-3"
          >
            {(() => {
              const activeSection =
                SETTINGS_TABS.find((t) => t.id === currentTab) ?? SETTINGS_TABS[0];
              const ActiveIcon = activeSection.Icon;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative">
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={sectionMenuOpen}
                      aria-label={`Settings section: ${activeSection.label}`}
                      data-testid="settings-section-dropdown"
                      onClick={() => setSectionMenuOpen((open) => !open)}
                      className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ActiveIcon
                          className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]"
                          aria-hidden="true"
                        />
                        <span>{activeSection.label}</span>
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-[#57534E] dark:text-[#A19E95] transition-transform duration-150 ${
                          sectionMenuOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {sectionMenuOpen && (
                      <div
                        role="listbox"
                        aria-label="Settings sections"
                        className="absolute left-0 top-full z-30 mt-1.5 w-[min(16rem,calc(100vw-2.5rem))] rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-1.5 shadow-xl"
                      >
                        {SETTINGS_TABS.map((tab) => {
                          const Icon = tab.Icon;
                          const active = currentTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="option"
                              aria-selected={active}
                              data-testid={`settings-tab-${tab.id}`}
                              onClick={() => {
                                handleSelectTab(tab.id);
                                setSectionMenuOpen(false);
                              }}
                              className={`min-h-[42px] sm:min-h-[36px] flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] text-white'
                                  : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:bg-[#FAF8F5] sepia:hover:bg-[#F4ECD8] dark:hover:bg-[#121316]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 truncate">
                                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{tab.label}</span>
                              </span>
                              {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    Choose a settings category to configure
                  </span>
                </div>
              );
            })()}
          </div>
        </section>
      ) : (
        savedToast && (
          <div className="flex justify-end">
            <span
              role="status"
              className="text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
            >
              Saved
            </span>
          </div>
        )
      )}

      <div className={embedded ? 'space-y-6' : 'space-y-6'}>
        {/* Language & Translation Defaults */}
        {showLanguages && (
        <section
          id="settings-translation"
          className="scroll-mt-20 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6"
        >
          <h2 className="text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            Languages &amp; Translation Style
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-reading-lang"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Preferred Reading Language
              </label>
              <select
                id="settings-reading-lang"
                value={settings.preferredReadingLanguage}
                onChange={(e) =>
                  void handlePatch({ preferredReadingLanguage: e.target.value as LanguageCode })
                }
                className="mt-1.5 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] sepia:focus:border-[#78350F] focus:outline-none"
              >
                {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-target-lang"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Preferred Translation Language
              </label>
              <select
                id="settings-target-lang"
                value={settings.preferredTranslationLanguage}
                onChange={(e) =>
                  void handlePatch({
                    preferredTranslationLanguage: e.target.value as LanguageCode,
                  })
                }
                className="mt-1.5 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] sepia:focus:border-[#78350F] focus:outline-none"
              >
                {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-style"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Translation Style
              </label>
              <select
                id="settings-style"
                value={settings.translationStyle}
                onChange={(e) =>
                  void handlePatch({ translationStyle: e.target.value as TranslationStyle })
                }
                className="mt-1.5 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] sepia:focus:border-[#78350F] focus:outline-none"
              >
                {Object.entries(TRANSLATION_STYLE_LABELS).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-display-mode"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Default Reader Layout
              </label>
              <select
                id="settings-display-mode"
                value={settings.defaultDisplayMode}
                onChange={(e) =>
                  void handlePatch({
                    defaultDisplayMode: e.target.value as TranslationDisplayMode,
                  })
                }
                className="mt-1.5 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] sepia:focus:border-[#78350F] focus:outline-none"
              >
                <option value="side-by-side">Side-by-Side Comparison</option>
                <option value="translated">Translated Text Only</option>
                <option value="original-above">Small Original Above Translation</option>
                <option value="translation-above">Small Translation Above Original</option>
                <option value="original">Original Text Only</option>
              </select>
            </div>
          </div>
        </section>
        )}

        {/* Reading Appearance */}
        {showReading && (
        <section
          id="settings-appearance"
          className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6"
        >
          <h2 className="text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            Reading Appearance
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Theme
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => void handlePatch({ theme })}
                    className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-xs sm:text-sm font-medium capitalize cursor-pointer ${
                      settings.theme === theme
                        ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                        : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                    }`}
                  >
                    {theme}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Reading Typeface &amp; Focus Fonts
              </span>
              {(() => {
                const activeFontKey = resolveEffectiveReadingFontKey({
                  fontFamily: settings.fontFamily,
                  dyslexiaFont: accessibilityState.dyslexiaFont,
                });
                const fontChoices: Array<{
                  id: 'serif' | 'sans' | 'lexend' | 'atkinson' | 'opendyslexic';
                  label: string;
                  dyslexiaChoice: DyslexiaFontChoice;
                  previewClass: string;
                }> = [
                  { id: 'serif', label: 'Source Serif', dyslexiaChoice: 'default', previewClass: 'font-reading' },
                  { id: 'sans', label: 'Jakarta Sans', dyslexiaChoice: 'default', previewClass: 'font-ui' },
                  { id: 'lexend', label: 'Lexend (Focus)', dyslexiaChoice: 'lexend', previewClass: 'a11y-font-lexend' },
                  { id: 'atkinson', label: 'Atkinson Legible', dyslexiaChoice: 'atkinson', previewClass: 'a11y-font-atkinson' },
                  {
                    id: 'opendyslexic',
                    label: 'Dyslexia-Friendly',
                    dyslexiaChoice: 'opendyslexic-fallback',
                    previewClass: 'a11y-font-opendyslexic',
                  },
                ];
                return (
                  <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {fontChoices.map((opt) => {
                      const active = activeFontKey === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          data-testid={`settings-font-${opt.id === 'opendyslexic' ? 'opendyslexic-fallback' : opt.id}`}
                          onClick={() => {
                            if (opt.id === 'serif' || opt.id === 'sans') {
                              void handlePatch({
                                fontFamily: opt.id,
                                accessibility: {
                                  ...accessibilityState,
                                  dyslexiaFont: 'default',
                                },
                              });
                            } else {
                              void handlePatch({
                                accessibility: {
                                  ...accessibilityState,
                                  dyslexiaFont: opt.dyslexiaChoice,
                                },
                              });
                            }
                          }}
                          className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer ${opt.previewClass} ${
                            active
                              ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                              : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                <label htmlFor="settings-font-size">Font Size</label>
                <span className="font-code tabular-nums">{settings.fontSize}px</span>
              </div>
              <input
                id="settings-font-size"
                type="range"
                min={15}
                max={26}
                step={1}
                value={settings.fontSize}
                onChange={(e) => void handlePatch({ fontSize: Number(e.target.value) })}
                className="mt-3 w-full accent-[#1E3A8A] sepia:accent-[#78350F] dark:accent-[#60A5FA]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                <label htmlFor="settings-line-height">Line Spacing</label>
                <span className="font-code tabular-nums">{settings.lineHeight.toFixed(2)}</span>
              </div>
              <input
                id="settings-line-height"
                type="range"
                min={1.4}
                max={2.2}
                step={0.05}
                value={settings.lineHeight}
                onChange={(e) => void handlePatch({ lineHeight: Number(e.target.value) })}
                className="mt-3 w-full accent-[#1E3A8A] sepia:accent-[#78350F] dark:accent-[#60A5FA]"
              />
            </div>

            <div className="sm:col-span-2">
              <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Reading Column Width
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:gap-2">
                {(['narrow', 'standard', 'wide'] as ReadingWidth[]).map((width) => (
                  <button
                    key={width}
                    type="button"
                    onClick={() => void handlePatch({ readingWidth: width })}
                    className={`min-h-[40px] rounded-lg border px-2 sm:px-3 py-2 text-xs sm:text-sm font-medium capitalize cursor-pointer ${
                      settings.readingWidth === width
                        ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                        : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                    }`}
                  >
                    {width}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Paragraph Spacing
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:gap-2">
                {(['compact', 'comfortable', 'relaxed'] as ParagraphSpacing[]).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => void handlePatch({ paragraphSpacing: sp })}
                    className={`min-h-[40px] rounded-lg border px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-medium capitalize truncate cursor-pointer ${
                      settings.paragraphSpacing === sp
                        ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                        : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Scrolling &amp; Auto-Scroll
              </span>
              <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
                {(['smooth', 'instant'] as ScrollBehaviorPreference[]).map((beh) => (
                  <button
                    key={beh}
                    type="button"
                    onClick={() => void handlePatch({ scrollBehavior: beh })}
                    className={`min-h-[40px] rounded-lg border px-2.5 sm:px-3 py-2 text-xs font-medium capitalize whitespace-nowrap cursor-pointer ${
                      settings.scrollBehavior === beh
                        ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                        : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                    }`}
                  >
                    {beh}
                  </button>
                ))}
                <select
                  aria-label="Default auto-scroll speed"
                  value={settings.autoScrollSpeed}
                  onChange={(e) =>
                    void handlePatch({ autoScrollSpeed: e.target.value as AutoScrollSpeed })
                  }
                  className="col-span-2 sm:col-span-1 min-h-[40px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-2 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
                >
                  <option value="off">Auto: Off</option>
                  <option value="slow">Auto: Slow</option>
                  <option value="medium">Auto: Medium</option>
                  <option value="fast">Auto: Fast</option>
                </select>
              </div>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-[#E5DFD3]/70 sepia:border-[#DFD2B7]/70 dark:border-[#2D3139]/70 space-y-5">
              <div>
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  1. Layout Mode (Scroll vs. Pagination)
                </span>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'vertical', label: 'Vertical Scroll', hint: 'Top → Down Scroll' },
                      { id: 'infinite-scroll', label: 'Infinite Scroll', hint: 'Seamless Chapters' },
                      { id: 'paginated', label: 'Pagination', hint: 'Swipe Page Spreads' },
                    ] as Array<{ id: ReaderLayoutMode; label: string; hint: string }>
                  ).map((opt) => {
                    const active = resolvedReader.layoutMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`settings-layout-mode-${opt.id}`}
                        onClick={() => void handleUpdateReaderConfig({ readerLayoutMode: opt.id })}
                        className={`min-h-[56px] flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                            : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                        }`}
                      >
                        <NavigationDiagram kind={opt.id} active={active} />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">{opt.label}</span>
                          <span className={`block text-[10px] ${active ? 'text-white/85' : 'text-[#57534E] dark:text-[#A19E95]'}`}>
                            {opt.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {resolvedReader.layoutMode === 'paginated' && (
              <div data-testid="settings-page-turn-section">
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  2. Page-Turn Direction
                </span>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'ltr', label: 'Left → Right', hint: 'Swipe left for next' },
                      { id: 'rtl', label: 'Right → Left', hint: 'Swipe right for next' },
                      { id: 'bottom-to-top', label: 'Bottom ↑ Top', hint: 'Swipe up for next' },
                    ] as Array<{ id: PageTurnDirection; label: string; hint: string }>
                  ).map((dir) => {
                    const active = resolvedReader.pageTurnDirection === dir.id;
                    return (
                      <button
                        key={dir.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`settings-page-direction-${dir.id}`}
                        onClick={() => void handleUpdateReaderConfig({ pageTurnDirection: dir.id })}
                        className={`min-h-[56px] flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                            : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                        }`}
                      >
                        <NavigationDiagram kind={dir.id} active={active} />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">{dir.label}</span>
                          <span className={`block text-[10px] ${active ? 'text-white/85' : 'text-[#57534E] dark:text-[#A19E95]'}`}>
                            {dir.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div
                  data-testid="settings-swipe-test-pad"
                  onPointerDown={(e) => {
                    if (e.pointerType === 'touch') return;
                    swipePreviewOriginRef.current = { x: e.clientX, y: e.clientY };
                  }}
                  onPointerCancel={() => {
                    swipePreviewOriginRef.current = null;
                  }}
                  onPointerUp={(e) => {
                    if (e.pointerType === 'touch') return;
                    if (!swipePreviewOriginRef.current) return;
                    const start = swipePreviewOriginRef.current;
                    swipePreviewOriginRef.current = null;
                    const action = resolveSwipePageAction({
                      direction: resolvedReader.pageTurnDirection,
                      deltaX: e.clientX - start.x,
                      deltaY: e.clientY - start.y,
                      thresholdPx: sensitivityThresholds.swipeThresholdPx,
                    });
                    setSwipePreviewFeedback(
                      action === 'next-page'
                        ? `Preview: Next Page (${resolvedReader.pageTurnDirection})`
                        : action === 'prev-page'
                          ? `Preview: Previous Page (${resolvedReader.pageTurnDirection})`
                          : `Swipe at least ${sensitivityThresholds.swipeThresholdPx}px to test page turn.`
                    );
                  }}
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    if (t) swipePreviewOriginRef.current = { x: t.clientX, y: t.clientY };
                  }}
                  onTouchCancel={() => {
                    swipePreviewOriginRef.current = null;
                  }}
                  onTouchEnd={(e) => {
                    const t = e.changedTouches[0];
                    if (!t || !swipePreviewOriginRef.current) return;
                    const start = swipePreviewOriginRef.current;
                    swipePreviewOriginRef.current = null;
                    const action = resolveSwipePageAction({
                      direction: resolvedReader.pageTurnDirection,
                      deltaX: t.clientX - start.x,
                      deltaY: t.clientY - start.y,
                      thresholdPx: sensitivityThresholds.swipeThresholdPx,
                    });
                    setSwipePreviewFeedback(
                      action === 'next-page'
                        ? `Preview: Next Page (${resolvedReader.pageTurnDirection})`
                        : action === 'prev-page'
                          ? `Preview: Previous Page (${resolvedReader.pageTurnDirection})`
                          : `Swipe at least ${sensitivityThresholds.swipeThresholdPx}px to test page turn.`
                    );
                  }}
                  style={{ touchAction: 'none' }}
                  className="mt-2.5 select-none rounded-lg border border-dashed border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2.5 text-center text-xs font-medium text-[#1C1917] dark:text-[#ECEAE4] cursor-grab active:cursor-grabbing"
                >
                  {swipePreviewFeedback}
                </div>
              </div>
              )}
            </div>

            {/* Interaction & Gesture Sensitivity */}
            <div className="sm:col-span-2 pt-4 border-t border-[#E5DFD3]/70 sepia:border-[#DFD2B7]/70 dark:border-[#2D3139]/70 space-y-4">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Interaction &amp; Gesture Sensitivity
                </h3>
                <p className="mt-0.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Tune how responsive phrase highlighting, word glossary taps, and the reader options popup feel on touch and mouse.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    Highlight Hold Sensitivity
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'quick', label: 'Quick' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'deliberate', label: 'Deliberate' },
                      ] as Array<{ id: HighlightHoldSensitivity; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={accessibilityState.highlightHoldSensitivity === opt.id}
                        data-testid={`sensitivity-highlight-${opt.id}`}
                        onClick={() =>
                          void handlePatch({
                            accessibility: {
                              ...accessibilityState,
                              highlightHoldSensitivity: opt.id,
                            },
                          })
                        }
                        className={`min-h-[38px] rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                          accessibilityState.highlightHoldSensitivity === opt.id
                            ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                            : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    Glossary Tap Sensitivity
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'sensitive', label: 'Sensitive' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'deliberate', label: 'Deliberate' },
                      ] as Array<{ id: GlossaryTapSensitivity; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={accessibilityState.glossaryTapSensitivity === opt.id}
                        data-testid={`sensitivity-glossary-${opt.id}`}
                        onClick={() =>
                          void handlePatch({
                            accessibility: {
                              ...accessibilityState,
                              glossaryTapSensitivity: opt.id,
                            },
                          })
                        }
                        className={`min-h-[38px] rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                          accessibilityState.glossaryTapSensitivity === opt.id
                            ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                            : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    Reader Popup &amp; Swipe
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'sensitive', label: 'Sensitive' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'deliberate', label: 'Deliberate' },
                      ] as Array<{ id: ReaderPopupSensitivity; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={accessibilityState.readerPopupSensitivity === opt.id}
                        data-testid={`sensitivity-popup-${opt.id}`}
                        onClick={() =>
                          void handlePatch({
                            accessibility: {
                              ...accessibilityState,
                              readerPopupSensitivity: opt.id,
                            },
                          })
                        }
                        className={`min-h-[38px] rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                          accessibilityState.readerPopupSensitivity === opt.id
                            ? 'border-[#1E3A8A] sepia:border-[#78350F] bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                            : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-3 text-xs cursor-pointer">
                  <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    Auto-resume scroll position when reopening a book
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.autoResumeScroll}
                    onChange={(e) => void handlePatch({ autoResumeScroll: e.target.checked })}
                    className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A] sepia:text-[#78350F]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-3 text-xs cursor-pointer">
                  <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    Underline known glossary phrases while reading
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.showGlossaryHints}
                    onChange={(e) => void handlePatch({ showGlossaryHints: e.target.checked })}
                    className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A] sepia:text-[#78350F]"
                  />
                </label>
              </div>

              <div className="pt-2 space-y-2">
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Reading Focus &amp; Highlight Assistance
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2.5 text-xs cursor-pointer">
                    <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      Reading Focus Ruler
                    </span>
                    <input
                      type="checkbox"
                      data-testid="settings-reading-ruler-toggle"
                      checked={accessibilityState.readingRulerEnabled}
                      onChange={(e) =>
                        void handlePatch({
                          accessibility: {
                            ...accessibilityState,
                            readingRulerEnabled: e.target.checked,
                          },
                        })
                      }
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2.5 text-xs cursor-pointer">
                    <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      Dim Inactive Paragraphs
                    </span>
                    <input
                      type="checkbox"
                      data-testid="settings-dim-paragraphs-toggle"
                      checked={accessibilityState.dimSurroundingParagraphs}
                      onChange={(e) =>
                        void handlePatch({
                          accessibility: {
                            ...accessibilityState,
                            dimSurroundingParagraphs: e.target.checked,
                          },
                        })
                      }
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2.5 text-xs cursor-pointer">
                    <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      Reading Magnifier Lens
                    </span>
                    <input
                      type="checkbox"
                      data-testid="settings-magnifier-toggle"
                      checked={accessibilityState.magnifierEnabled}
                      onChange={(e) =>
                        void handlePatch({
                          accessibility: {
                            ...accessibilityState,
                            magnifierEnabled: e.target.checked,
                          },
                        })
                      }
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* Accessibility Center */}
        {showAccessibility && (
        <div className="scroll-mt-20">
          <AccessibilityCenterPanel
            accessibility={accessibilityState}
            readerSettings={settings}
            onUpdateAccessibility={(next) => void handlePatch({ accessibility: next })}
          />
        </div>
        )}

        {/* My Taste, Recommendation Privacy & Hidden Tags */}
        {showPrivacy && (
        <section
          data-testid="settings-taste-privacy"
          className="scroll-mt-20 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
                <span>My Taste &amp; Hidden Tags Privacy</span>
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Tune personal recommendation weighting, disable personalization altogether, or unhide filtered tags.
              </p>
            </div>

            {onOpenTasteSurvey && (
              <button
                type="button"
                onClick={onOpenTasteSurvey}
                className="min-h-[40px] rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                Open My Taste Survey
              </button>
            )}
          </div>

          <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-4 py-3 text-xs cursor-pointer">
            <span className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">
              Disable personalized recommendations (show non-personalized popularity order)
            </span>
            <input
              type="checkbox"
              checked={Boolean(settings.disablePersonalization)}
              onChange={(e) => void handlePatch({ disablePersonalization: e.target.checked })}
              data-testid="settings-disable-personalization"
              className="h-4 w-4 rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-4 py-3 text-xs cursor-pointer">
            <span>
              <span className="block font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                Censor mild &amp; moderate profanity in Community chat &amp; page comments
              </span>
              <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95]">
                Masks profanity locally (e.g., f***). Severe hate slurs remain automatically blocked platform-wide.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.censorProfanity !== false}
              onChange={(e) => void handlePatch({ censorProfanity: e.target.checked })}
              data-testid="settings-profanity-censor-toggle"
              className="h-4 w-4 shrink-0 rounded"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={async () => {
                const res = await api.resetTasteProfile();
                onTasteUpdated?.(res.profile);
              }}
              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 font-medium cursor-pointer"
            >
              Reset Taste Profile
            </button>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(tasteProfile ?? {}, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'glitr-my-taste.json';
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
              }}
              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 font-medium cursor-pointer"
            >
              Export Taste JSON
            </button>
          </div>

          {hiddenTagIds.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#E5DFD3]/70 dark:border-[#2D3139]/70">
              <p className="text-xs font-medium text-[#57534E] dark:text-[#A19E95]">
                Hidden Tags (click to restore):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {hiddenTagIds.map((id) => {
                  const tag = communityTags.find((t) => t.id === id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        void handlePatch({
                          hiddenTagIds: hiddenTagIds.filter((tid) => tid !== id),
                        })
                      }
                      className="rounded-md border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1 text-[11px] font-medium hover:border-[#1E3A8A] cursor-pointer"
                    >
                      Unhide {tag?.label ?? id}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
        )}

        {/* Adult Content Controls (Self-Attestation Gate) */}
        {showPrivacy && (
        <section
          id="settings-adult-content"
          data-testid="settings-adult-content"
          className="scroll-mt-20 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
                <span>Adult Content Controls (Self-Attestation)</span>
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Explicit sexual material is hidden by default. BL, GL, Yaoi, Yuri, and LGBTQ+ relationship themes remain ordinary catalog tags and are never hidden as explicit content.
              </p>
            </div>
            {onOpenAdultGate && (
              <button
                type="button"
                onClick={onOpenAdultGate}
                data-testid="settings-open-adult-gate-btn"
                className="min-h-[40px] rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                {adultGate.selfAttested && adultGate.showExplicitContent
                  ? 'Manage Adult Gate (Visible)'
                  : 'Configure Adult Gate'}
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 text-xs space-y-1">
            <p className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">
              Current Status:{' '}
              {adultGate.selfAttested && adultGate.showExplicitContent
                ? 'Self-attested · Explicit adult content shown'
                : 'Explicit adult material hidden (Default)'}
            </p>
            <p className="font-code text-[11px] text-[#57534E] dark:text-[#A19E95]">
              Policy: {adultGate.policyVersion || ADULT_CONTENT_POLICY_VERSION}
              {adultGate.attestedAt ? ` · Attested ${adultGate.attestedAt.slice(0, 19).replace('T', ' ')} UTC` : ''}
            </p>
            <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
              GL:ITR never collects government ID, credit/debit cards, facial scans, biometrics, or third-party age checks.
            </p>
          </div>

          {adultGate.showExplicitContent && (
            <button
              type="button"
              onClick={async () => {
                const res = await api.recordAdultGateAttestation({
                  selfAttested: adultGate.selfAttested,
                  showExplicitContent: false,
                });
                await handlePatch({ adultContentGate: res.settings.adultContentGate });
              }}
              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              Hide Explicit Adult Material Completely
            </button>
          )}
        </section>
        )}

        {/* AI Models & Own API Proxy Configuration */}
        {showProviders && (
        <section
          id="settings-providers"
          className="scroll-mt-20 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6 space-y-5 sm:space-y-6"
        >
          <div>
            <h2 className="text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
              Translation Engine, AI Models &amp; Custom API Routing
            </h2>
            <p className="mt-1.5 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              Choose an available translation model or configure your own OpenAI-compatible server proxy URL. Unavailable providers whose server keys are unset are automatically disabled. Secret credentials stay strictly on the server and are never exposed to the browser.
            </p>
          </div>

          <div
            data-testid="provider-status-section"
            className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Server Provider Status
                </h3>
                <p className="mt-0.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Automatic server-side detection of available credentials (no secret values are transmitted).
                </p>
              </div>
              <button
                type="button"
                disabled={providersLoading}
                onClick={() => void loadProviders()}
                className="rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] sepia:hover:border-[#78350F] disabled:opacity-50 cursor-pointer"
              >
                {providersLoading ? 'Checking...' : 'Refresh Status'}
              </button>
            </div>

            {!providersLoading && (
              <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {providers.map((provider) => {
                  const status = provider.status;
                  const badgeText =
                    PROVIDER_STATUS_LABELS[status] ?? 'Status Unknown';
                  const isHealthy =
                    status === 'live-active' ||
                    status === 'connection-verified' ||
                    status === 'mock-active';
                  const isErrorState =
                    status === 'invalid-credential' ||
                    status === 'model-unavailable' ||
                    status === 'quota-limit' ||
                    status === 'network-error';

                  return (
                    <div
                      key={`status-${provider.id}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <dt className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                          {provider.name}
                        </dt>
                        <dd className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] font-code truncate">
                          {provider.serverEnvVar ? provider.serverEnvVar : 'No API key required'}
                        </dd>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-medium ${
                          isHealthy
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : isErrorState
                              ? 'text-red-700 dark:text-red-300'
                              : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
                        }`}
                      >
                        {badgeText}
                      </span>
                    </div>
                  );
                })}
              </dl>
            )}
          </div>

          {!providersLoading &&
            providers.some((p) => p.id === settings.activeProviderId && !p.available) && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#121316] px-4 py-3 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
              >
                <span>
                  Your previously selected model is unavailable or has no implemented live adapter yet. Real API providers never silently fall back to Mock unless you explicitly select Mock Translation Service.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void handlePatch({
                      activeProviderId: 'mock-translator',
                      apiConnectionMode: 'mock',
                    })
                  }
                  className="rounded-md bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white cursor-pointer shrink-0"
                >
                  Switch to Mock Service
                </button>
              </div>
            )}

          {providersLoading ? (
            <div className="mt-4 h-20 animate-pulse rounded-lg bg-[#E5DFD3]/40 dark:bg-[#22252B]" />
          ) : (
            <div className="divide-y divide-[#E5DFD3] sepia:divide-[#DFD2B7] dark:divide-[#2D3139] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139]">
              {providers.map((provider) => {
                const isActive = settings.activeProviderId === provider.id;
                const isUnavailable =
                  !provider.available || provider.status === 'adapter-not-implemented';
                const statusLabel =
                  PROVIDER_STATUS_LABELS[provider.status] ?? provider.status;
                const nextMode: ApiConnectionMode =
                  provider.id === 'mock-translator'
                    ? 'mock'
                    : provider.id === 'custom-endpoint'
                      ? 'custom-endpoint'
                      : 'server-env';
                return (
                  <div
                    key={provider.id}
                    data-provider-id={provider.id}
                    data-provider-status={provider.status}
                    data-provider-available={!isUnavailable ? 'true' : 'false'}
                    className={`flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between ${
                      isUnavailable ? 'opacity-65 bg-[#FAF8F5]/60 sepia:bg-[#F4ECD8]/50 dark:bg-[#121316]/50' : ''
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                          {provider.name}
                        </span>
                        <span className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          {provider.vendor} · {statusLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        {provider.description}
                      </p>
                      <p className="mt-1 text-xs text-[#78716C] sepia:text-[#8C7762] dark:text-[#8E8A82]">
                        {provider.requiresVerificationNote}
                      </p>
                    </div>

                    <div className="shrink-0">
                      <button
                        type="button"
                        disabled={isUnavailable}
                        aria-disabled={isUnavailable}
                        onClick={() => {
                          if (isUnavailable) return;
                          void handlePatch({
                            activeProviderId: provider.id,
                            apiConnectionMode: nextMode,
                          });
                        }}
                        className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
                          isUnavailable
                            ? 'border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#F3EFE8] sepia:bg-[#EAE0CA] dark:bg-[#22252B] text-[#78716C] sepia:text-[#8C7762] dark:text-[#8E8A82] cursor-not-allowed'
                            : isActive
                              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white cursor-pointer'
                              : 'border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] sepia:hover:border-[#78350F] dark:hover:border-[#60A5FA] cursor-pointer'
                        }`}
                      >
                        {isUnavailable ? 'Unavailable' : isActive ? 'Selected' : 'Select Model'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {settings.activeProviderId === 'custom-endpoint' && (
            <div className="mt-5 grid grid-cols-1 gap-4 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="settings-custom-url"
                  className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                >
                  OpenAI-Compatible Server Proxy URL
                </label>
                <input
                  id="settings-custom-url"
                  type="url"
                  value={settings.customApiEndpoint}
                  onChange={(e) => void handlePatch({ customApiEndpoint: e.target.value })}
                  placeholder="http://localhost:11434/v1/chat/completions"
                  className="mt-1 w-full rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
                />
              </div>
              <div>
                <label
                  htmlFor="settings-custom-model"
                  className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                >
                  Model Identifier
                </label>
                <input
                  id="settings-custom-model"
                  type="text"
                  value={settings.customModelName}
                  onChange={(e) => void handlePatch({ customModelName: e.target.value })}
                  placeholder="qwen2.5:14b"
                  className="mt-1 w-full rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
                />
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={testingConn}
              onClick={() => void handleTestConnection()}
              className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] sepia:hover:border-[#78350F] disabled:opacity-50 cursor-pointer"
            >
              {testingConn ? 'Testing Connection...' : 'Test Active Model Connection'}
            </button>
            {connResult && (
              <span
                role="status"
                className={`text-xs font-medium ${
                  connResult.ok
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-red-700 dark:text-red-300'
                }`}
              >
                {connResult.message}{' '}
                {connResult.latencyMs > 0 ? `(${connResult.latencyMs}ms)` : ''}
              </span>
            )}
          </div>
        </section>
        )}

        {/* Account & Cloud Sync Settings */}
        {showAccount && (
        <section
          id="settings-account"
          className="scroll-mt-20 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                Account Settings &amp; Cloud Sync
              </h2>
              <p className="mt-1 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Manage your authentication session and cross-device Firestore synchronization.
              </p>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            ) : (
              onOpenAuth && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign In / Create Account</span>
                </button>
              )
            )}
          </div>

          {user ? (
            <div className="mt-5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    {publicDisplayName}
                  </span>
                  <span className="ml-2 font-code text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    @{publicIdentity.username}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  {cloudSyncStatus === 'synced' ? (
                    <>
                      <Cloud className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Cloud Synced</span>
                    </>
                  ) : cloudSyncStatus === 'offline' ? (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>Offline · Changes Queued</span>
                    </>
                  ) : cloudSyncStatus === 'verification-required' ? (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>Email Verification Required for Sync</span>
                    </>
                  ) : (
                    <>
                      <Cloud className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]" aria-hidden="true" />
                      <span>Cloud Sync Active</span>
                    </>
                  )}
                </span>
              </div>
              {user.email && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  <span className="inline-flex items-center gap-2">
                    <span>
                      Private Sign-In Email:{' '}
                      <strong className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                        {revealPrivateEmail ? user.email : 'Hidden (Protected)'}
                      </strong>
                    </span>
                    {backendVerified && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Session verified
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRevealPrivateEmail((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] hover:underline cursor-pointer"
                  >
                    {revealPrivateEmail ? (
                      <>
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        <span>Hide Email</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>Show Private Email</span>
                      </>
                    )}
                  </button>
                </div>
              )}
              {!user.emailVerified && (
                <button
                  type="button"
                  onClick={async () => {
                    await resendVerificationEmail();
                    setVerificationResent(true);
                  }}
                  className="font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] underline cursor-pointer"
                >
                  {verificationResent ? 'Verification email sent!' : 'Resend verification email'}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-5 rounded-lg border border-dashed border-[#D6CEBE] sepia:border-[#DFD2B7] dark:border-[#3A3F4B] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              Currently reading as a guest. Progress, bookmarks, and preferences are saved locally in this browser; sign in to sync across devices.
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-4">
            <div>
              <h3 className="text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                Server Coin Wallet Ledger
              </h3>
              <p className="mt-0.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Inspect recent server-verified coin grants, daily goal claims, conversions, and request votes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWalletLedger((prev) => !prev)}
              className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3.5 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] sepia:hover:border-[#78350F] dark:hover:border-[#60A5FA] cursor-pointer"
            >
              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showWalletLedger ? 'Hide Coin Ledger' : 'View Coin Ledger'}</span>
            </button>
          </div>

          {showWalletLedger && (
            <div className="mt-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3 text-xs">
              {walletLedger.length === 0 ? (
                <p className="text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  No wallet ledger activity recorded yet for this account.
                </p>
              ) : (
                <ul className="divide-y divide-[#E5DFD3]/70 dark:divide-[#2D3139]">
                  {walletLedger.slice(0, 10).map((entry) => (
                    <li key={entry.id} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                          {entry.summary}
                        </p>
                        <p className="font-code text-[10px] text-[#78716C] dark:text-[#A19E95]">
                          {entry.action} · {entry.createdAt.slice(0, 19).replace('T', ' ')}
                        </p>
                      </div>
                      <span className="shrink-0 font-code text-[11px] tabular-nums text-[#57534E] dark:text-[#A19E95]">
                        {entry.silverDelta !== 0 ? `${entry.silverDelta > 0 ? '+' : ''}${entry.silverDelta}S ` : ''}
                        {entry.goldDelta !== 0 ? `${entry.goldDelta > 0 ? '+' : ''}${entry.goldDelta}G` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Data Retention & Account Erasure */}
          <div
            data-testid="settings-data-retention"
            className="mt-5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                Data Retention &amp; Account Erasure
              </h3>
              <span className="font-code text-[10px] text-[#78716C] dark:text-[#A19E95]">
                Policy {retentionPolicy.policyVersion}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-[11px] leading-relaxed text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              <div className="space-y-1">
                <p className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                  Deleted / Anonymized Immediately
                </p>
                <p>{retentionPolicy.firebaseAuthDeletionScope}</p>
                <p>{retentionPolicy.firestoreUserDataScope}</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {retentionPolicy.deletedOrAnonymizedSummary.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                  Retained in Anonymized Compliance Logs
                </p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {retentionPolicy.retainedRecordsSummary.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="pt-1 text-[#78716C] dark:text-[#8E8A82]">
                  {retentionPolicy.adminDeletionLimitationNotice}
                </p>
              </div>
            </div>

            {deleteFeedback && (
              <div
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs ${
                  deleteFeedback.type === 'error'
                    ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                }`}
              >
                {deleteFeedback.message}
              </div>
            )}

            {user && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139]">
                <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Permanently remove your Firebase login, personal Firestore sync data, and platform profile.
                </p>
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(true)}
                  data-testid="settings-delete-account-btn"
                  className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-900 px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete My Account</span>
                </button>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-4">
            <div>
              <h3 className="text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                Project Source Export
              </h3>
              <p className="mt-0.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Download a clean archive of the GL:ITR source code and configuration files.
              </p>
            </div>
            <a
              href="/api/project-export.zip"
              download="gl-itr-project-export.zip"
              className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3.5 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] sepia:hover:border-[#78350F] dark:hover:border-[#60A5FA] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download Project Zip</span>
            </a>
          </div>
        </section>
        )}
      </div>

      <ConfirmActionModal
        isOpen={deleteModalOpen}
        busy={deletingAccount}
        title="Permanently Delete Your Account?"
        description="This immediately deletes your personal Firestore sync records, permanently deletes your Firebase Authentication login, removes your coin wallet and quota records, and anonymizes your retained community attribution. Security audit logs remain anonymized for legal compliance."
        confirmLabel="Permanently Delete Account"
        requiredPhrase="DELETE"
        onCancel={() => !deletingAccount && setDeleteModalOpen(false)}
        onConfirm={() => void handleConfirmOwnAccountDeletion()}
      />
    </ContainerTag>
  );
}
