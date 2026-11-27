import { useEffect, useState } from 'react';
import { BookOpen, Cpu, Moon, Sun, Type, X } from 'lucide-react';
import {
  mergeAccessibilitySettings,
  resolveEffectiveReadingFontKey,
} from '../../shared/accessibility';
import {
  LANGUAGE_LABELS,
  TRANSLATION_STYLE_LABELS,
  type ApiConnectionMode,
  type DyslexiaFontChoice,
  type LanguageCode,
  type ProviderDescriptor,
  type ReaderTheme,
  type ReadingWidth,
  type TranslationDisplayMode,
  type TranslationStyle,
  type UserSettings,
} from '../../shared/types';
import { api } from '../services/api';

interface ReaderModeSheetProps {
  isOpen: boolean;
  onClose: () => void;
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onTranslateChapter: () => void;
}

export function ReaderModeSheet({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onTranslateChapter,
}: ReaderModeSheetProps) {
  const [providers, setProviders] = useState<ProviderDescriptor[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs: number;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoadingProviders(true);
    setConnResult(null);
    api
      .getProviders()
      .then((res) => setProviders(res.providers))
      .finally(() => setLoadingProviders(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedProvider = providers.find((p) => p.id === settings.activeProviderId);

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

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 md:items-center md:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Reader Mode Sheet"
        data-testid="reader-mode-sheet"
        className="w-full max-w-xl h-[38dvh] max-h-[38dvh] min-h-[240px] overflow-y-auto overscroll-contain rounded-t-2xl md:rounded-2xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-4 shadow-2xl"
      >
        {/* Sheet Drag Handle + Header */}
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D6CEBE] dark:bg-[#3A3F4B] md:hidden" />
        <div className="flex items-center justify-between gap-4 border-b border-[#E5DFD3] dark:border-[#2D3139] pb-3.5">
          <div>
            <h2 className="font-reading text-lg font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
              Reader Mode Sheet
            </h2>
            <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
              Customize reading appearance, translation behavior, AI models, and server API routing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reader mode sheet"
            className="rounded-lg p-2 text-[#57534E] dark:text-[#A19E95] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* 1. How the Site Looks */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Look & Typography</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((theme) => (
                <button
                  key={theme}
                  type="button"
                  onClick={() => void onUpdateSettings({ theme })}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-xs font-medium capitalize cursor-pointer ${
                    settings.theme === theme
                      ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                      : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4]'
                  }`}
                >
                  {theme === 'light' ? (
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : theme === 'sepia' ? (
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{theme} Paper</span>
                </button>
              ))}
            </div>

            {(() => {
              const sheetA11y = mergeAccessibilitySettings(settings.accessibility);
              const activeFontKey = resolveEffectiveReadingFontKey({
                fontFamily: settings.fontFamily,
                dyslexiaFont: sheetA11y.dyslexiaFont,
              });
              const fontButtons: Array<{
                id: 'serif' | 'sans' | 'lexend' | 'atkinson' | 'opendyslexic';
                label: string;
                dyslexiaChoice: DyslexiaFontChoice;
                previewClass: string;
              }> = [
                { id: 'serif', label: 'Book Serif', dyslexiaChoice: 'default', previewClass: 'font-reading' },
                { id: 'sans', label: 'Clean Sans', dyslexiaChoice: 'default', previewClass: 'font-ui' },
                { id: 'lexend', label: 'Lexend (Focus)', dyslexiaChoice: 'lexend', previewClass: 'a11y-font-lexend' },
                { id: 'atkinson', label: 'Atkinson Legible', dyslexiaChoice: 'atkinson', previewClass: 'a11y-font-atkinson' },
                { id: 'opendyslexic', label: 'Dyslexia-Friendly', dyslexiaChoice: 'opendyslexic-fallback', previewClass: 'a11y-font-opendyslexic' },
              ];
              return (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {fontButtons.map((btn) => {
                    const active = activeFontKey === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          if (btn.id === 'serif' || btn.id === 'sans') {
                            void onUpdateSettings({
                              fontFamily: btn.id,
                              accessibility: {
                                ...sheetA11y,
                                dyslexiaFont: 'default',
                              },
                            });
                          } else {
                            void onUpdateSettings({
                              accessibility: {
                                ...sheetA11y,
                                dyslexiaFont: btn.dyslexiaChoice,
                              },
                            });
                          }
                        }}
                        className={`rounded-lg border py-2 px-2 text-xs font-medium cursor-pointer ${btn.previewClass} ${
                          active
                            ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                            : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4]'
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            <div>
              <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
                <span>Font Size</span>
                <span className="font-code tabular-nums">{settings.fontSize}px</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateSettings({ fontSize: Math.max(15, settings.fontSize - 1) })
                  }
                  aria-label="Sheet decrease font size"
                  className="rounded-md border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  A-
                </button>
                <input
                  type="range"
                  min={15}
                  max={26}
                  step={1}
                  aria-label="Sheet font size"
                  value={settings.fontSize}
                  onChange={(e) => void onUpdateSettings({ fontSize: Number(e.target.value) })}
                  className="w-full accent-[#1E3A8A] dark:accent-[#60A5FA]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateSettings({ fontSize: Math.min(26, settings.fontSize + 1) })
                  }
                  aria-label="Sheet increase font size"
                  className="rounded-md border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  A+
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
                  <span>Line Spacing</span>
                  <span className="font-code tabular-nums">{settings.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={2.2}
                  step={0.05}
                  aria-label="Sheet line spacing"
                  value={settings.lineHeight}
                  onChange={(e) => void onUpdateSettings({ lineHeight: Number(e.target.value) })}
                  className="mt-2 w-full accent-[#1E3A8A] dark:accent-[#60A5FA]"
                />
              </div>

              <div>
                <span className="block text-xs text-[#57534E] dark:text-[#A19E95]">
                  Column Width
                </span>
                <div className="mt-1.5 flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] p-0.5">
                  {(['narrow', 'standard', 'wide'] as ReadingWidth[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => void onUpdateSettings({ readingWidth: w })}
                      className={`flex-1 rounded py-1 text-xs font-medium capitalize cursor-pointer ${
                        settings.readingWidth === w
                          ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                          : 'text-[#57534E] dark:text-[#A19E95]'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 2. How It Is Read */}
          <section className="space-y-3 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              Reading & Translation Mode
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {(
                [
                  { id: 'translated', label: 'Translated Only' },
                  { id: 'original-above', label: 'Small Original ↑' },
                  { id: 'translation-above', label: 'Small Translation ↑' },
                  { id: 'side-by-side', label: 'Side-by-Side' },
                  { id: 'original', label: 'Original Only' },
                ] as Array<{ id: TranslationDisplayMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void onUpdateSettings({ defaultDisplayMode: m.id })}
                  className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                    settings.defaultDisplayMode === m.id
                      ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                      : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sheet-target-lang"
                  className="block text-xs font-medium text-[#57534E] dark:text-[#A19E95]"
                >
                  Translate To
                </label>
                <select
                  id="sheet-target-lang"
                  value={settings.preferredTranslationLanguage}
                  onChange={(e) =>
                    void onUpdateSettings({
                      preferredTranslationLanguage: e.target.value as LanguageCode,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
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
                  htmlFor="sheet-style"
                  className="block text-xs font-medium text-[#57534E] dark:text-[#A19E95]"
                >
                  Translation Style
                </label>
                <select
                  id="sheet-style"
                  value={settings.translationStyle}
                  onChange={(e) =>
                    void onUpdateSettings({
                      translationStyle: e.target.value as TranslationStyle,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                >
                  {Object.entries(TRANSLATION_STYLE_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2.5 text-xs cursor-pointer">
              <div>
                <div className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                  Subtle Glossary Term Hints
                </div>
                <div className="text-[#57534E] dark:text-[#A19E95]">
                  Hidden glossary always opens on word hover or tap; toggle subtle underline cues.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.showGlossaryHints}
                onChange={(e) => void onUpdateSettings({ showGlossaryHints: e.target.checked })}
                className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
            </label>
          </section>

          {/* 3. AI Models & Your Own API (Server-Routed) */}
          <section className="space-y-3 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>AI Model & Your Own API</span>
            </div>

            <div>
              <label
                htmlFor="sheet-ai-model"
                className="block text-xs font-medium text-[#57534E] dark:text-[#A19E95]"
              >
                AI Translation Model
              </label>
              {loadingProviders ? (
                <div className="mt-1.5 h-9 animate-pulse rounded-lg bg-[#E5DFD3]/50 dark:bg-[#22252B]" />
              ) : (
                <select
                  id="sheet-ai-model"
                  value={settings.activeProviderId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const chosen = providers.find((p) => p.id === nextId);
                    if (chosen && !chosen.available) return;
                    const nextMode: ApiConnectionMode =
                      nextId === 'mock-translator'
                        ? 'mock'
                        : nextId === 'custom-endpoint'
                          ? 'custom-endpoint'
                          : 'server-env';
                    void onUpdateSettings({
                      activeProviderId: nextId,
                      apiConnectionMode: nextMode,
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id} disabled={!p.available}>
                      {p.name} — {p.vendor}{' '}
                      {!p.available
                        ? p.status === 'adapter-not-implemented'
                          ? '(Adapter Not Implemented)'
                          : `(Unavailable — Missing ${p.serverEnvVar || 'Key'})`
                        : p.isMock
                          ? '(Available)'
                          : p.status === 'connection-verified' || p.status === 'live-active'
                            ? '(Verified)'
                            : p.status === 'secret-unverified'
                              ? '(Key Configured — Untested)'
                              : '(Custom Proxy)'}
                    </option>
                  ))}
                </select>
              )}
              {selectedProvider && (
                <p className="mt-1.5 text-xs text-[#57534E] dark:text-[#A19E95]">
                  {selectedProvider.requiresVerificationNote}
                </p>
              )}
              {selectedProvider && !selectedProvider.available && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-[11px] text-[#57534E] dark:text-[#C7C4BA]">
                  <span>Selected model is unavailable; switch to an available engine or Local Mock.</span>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({
                        activeProviderId: 'mock-translator',
                        apiConnectionMode: 'mock',
                      })
                    }
                    className="rounded bg-[#1E3A8A] dark:bg-[#2563EB] px-2 py-1 text-[11px] font-medium text-white cursor-pointer"
                  >
                    Use Mock Service
                  </button>
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-medium text-[#57534E] dark:text-[#A19E95]">
                API Routing Mode (Keys stay strictly on Node.js server)
              </span>
              {(() => {
                const hasServerEnvProvider = providers.some(
                  (p) =>
                    !p.isMock &&
                    p.id !== 'custom-endpoint' &&
                    (p.status === 'connection-verified' ||
                      p.status === 'live-active' ||
                      p.status === 'secret-unverified') &&
                    p.available
                );
                return (
                  <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {(
                      [
                        { id: 'mock', label: 'Local Mock', disabled: false },
                        {
                          id: 'server-env',
                          label: hasServerEnvProvider ? 'Server Env Key' : 'Server Env (No Keys)',
                          disabled: !hasServerEnvProvider,
                        },
                        { id: 'custom-endpoint', label: 'Own API Proxy', disabled: false },
                      ] as Array<{ id: ApiConnectionMode; label: string; disabled: boolean }>
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        disabled={mode.disabled}
                        aria-disabled={mode.disabled}
                        onClick={() => {
                          if (mode.disabled) return;
                          const firstServerReady = providers.find(
                            (p) =>
                              !p.isMock &&
                              p.id !== 'custom-endpoint' &&
                              (p.status === 'connection-verified' ||
                                p.status === 'live-active' ||
                                p.status === 'secret-unverified') &&
                              p.available
                          );
                          void onUpdateSettings({
                            apiConnectionMode: mode.id,
                            ...(mode.id === 'mock' ? { activeProviderId: 'mock-translator' } : {}),
                            ...(mode.id === 'server-env' && firstServerReady
                              ? { activeProviderId: firstServerReady.id }
                              : {}),
                            ...(mode.id === 'custom-endpoint'
                              ? { activeProviderId: 'custom-endpoint' }
                              : {}),
                          });
                        }}
                        className={`rounded-lg border py-2 px-2 text-xs font-medium ${
                          mode.disabled
                            ? 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#F3EFE8] dark:bg-[#22252B] text-[#78716C] dark:text-[#8E8A82] cursor-not-allowed opacity-70'
                            : settings.apiConnectionMode === mode.id
                              ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB] cursor-pointer'
                              : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] cursor-pointer'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>

            {settings.apiConnectionMode === 'custom-endpoint' && (
              <div className="space-y-2.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3">
                <div>
                  <label
                    htmlFor="sheet-custom-url"
                    className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
                  >
                    Your OpenAI-Compatible Endpoint URL
                  </label>
                  <input
                    id="sheet-custom-url"
                    type="url"
                    value={settings.customApiEndpoint}
                    onChange={(e) =>
                      void onUpdateSettings({ customApiEndpoint: e.target.value })
                    }
                    placeholder="http://localhost:11434/v1/chat/completions"
                    className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="sheet-custom-model"
                      className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
                    >
                      Custom Model Name
                    </label>
                    <input
                      id="sheet-custom-model"
                      type="text"
                      value={settings.customModelName}
                      onChange={(e) =>
                        void onUpdateSettings({ customModelName: e.target.value })
                      }
                      placeholder="e.g. qwen2.5:14b or gpt-4o-mini"
                      className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sheet-custom-env"
                      className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
                    >
                      Server Env Secret Name
                    </label>
                    <input
                      id="sheet-custom-env"
                      type="text"
                      value={settings.customEnvVarName}
                      onChange={(e) =>
                        void onUpdateSettings({ customEnvVarName: e.target.value })
                      }
                      placeholder="CUSTOM_TRANSLATION_API_KEY"
                      className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 font-code text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                  Set the bearer token in your server Secrets / <span className="font-code">.env</span> under the named variable so credentials are never exposed in browser code.
                </p>
              </div>
            )}

            <label className="flex items-center gap-2.5 text-xs text-[#57534E] dark:text-[#A19E95] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.fallbackToMockWhenUnconfigured}
                onChange={(e) =>
                  void onUpdateSettings({ fallbackToMockWhenUnconfigured: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
              <span>Fallback to Local Mock Preview if server API key is unset</span>
            </label>
            {connResult && (
              <div
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs ${
                  connResult.ok
                    ? 'border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300'
                }`}
              >
                {connResult.message}{' '}
                {connResult.latencyMs > 0 && (
                  <span className="font-code tabular-nums">({connResult.latencyMs}ms)</span>
                )}
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-4">
            <button
              type="button"
              disabled={testingConn}
              onClick={() => void handleTestConnection()}
              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3.5 py-2 text-xs font-medium text-[#1C1917] dark:text-[#ECEAE4] hover:border-[#1E3A8A] disabled:opacity-50 cursor-pointer"
            >
              {testingConn ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              type="button"
              onClick={() => {
                onTranslateChapter();
                onClose();
              }}
              className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] cursor-pointer"
            >
              Apply &amp; Refresh Book
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
