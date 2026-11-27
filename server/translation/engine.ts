import { GoogleGenAI, Type } from '@google/genai';
import {
  LANGUAGE_LABELS,
  type ProviderDescriptor,
  type TranslationProviderStatus,
  type UserSettings,
} from '../../shared/types';
import { applyTargetTextGlossaryOverrides } from './glossaryApplier';
import { MockTranslationProvider } from './mockProvider';
import type { TranslationProvider, TranslationRequest, TranslationResponse } from './types';

function isEnvConfigured(envName: string | null): boolean {
  if (!envName) return false;
  const val = process.env[envName];
  return Boolean(val && val.trim() && !val.startsWith('MY_'));
}

const LIVE_GEMINI_MODEL_IDS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);

interface CachedVerification {
  status: TranslationProviderStatus;
  message: string;
  verifiedAt: string;
  ok: boolean;
}

const verificationCache = new Map<string, CachedVerification>();

function classifyProviderError(err: unknown): {
  status: TranslationProviderStatus;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err || 'Connection probe failed.');
  const lower = raw.toLowerCase();
  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized') ||
    lower.includes('permission denied')
  ) {
    return {
      status: 'invalid-credential',
      message: `Invalid server credential (${raw.slice(0, 140)}).`,
    };
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return {
      status: 'quota-limit',
      message: `Provider quota or rate limit reached (${raw.slice(0, 140)}).`,
    };
  }
  if (
    lower.includes('404') ||
    lower.includes('not_found') ||
    (lower.includes('model') && (lower.includes('not found') || lower.includes('unsupported')))
  ) {
    return {
      status: 'model-unavailable',
      message: `Requested model unavailable on provider (${raw.slice(0, 140)}).`,
    };
  }
  if (
    lower.includes('fetch failed') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('timeout') ||
    lower.includes('network')
  ) {
    return {
      status: 'network-error',
      message: `Network error contacting provider (${raw.slice(0, 140)}).`,
    };
  }
  return {
    status: 'network-error',
    message: raw.slice(0, 180),
  };
}

export function buildProviderCatalog(settings?: Partial<UserSettings>): ProviderDescriptor[] {
  const mockDescriptor: ProviderDescriptor = {
    ...new MockTranslationProvider().descriptor,
    status: 'mock-active',
    available: true,
  };
  const geminiReady = isEnvConfigured('GEMINI_API_KEY');
  const openaiReady = isEnvConfigured('OPENAI_API_KEY');
  const anthropicReady = isEnvConfigured('ANTHROPIC_API_KEY');
  const deeplReady = isEnvConfigured('DEEPL_API_KEY');
  const mistralReady = isEnvConfigured('MISTRAL_API_KEY');
  const cohereReady = isEnvConfigured('COHERE_API_KEY');
  const dashscopeReady = isEnvConfigured('DASHSCOPE_API_KEY');
  const customEnvVar = settings?.customEnvVarName?.trim() || 'CUSTOM_TRANSLATION_API_KEY';
  const customReady = isEnvConfigured(customEnvVar);
  const customUrlSet = Boolean(settings?.customApiEndpoint?.trim());

  const resolveGeminiStatus = (
    id: string,
    defaultDesc: string
  ): Pick<
    ProviderDescriptor,
    'status' | 'available' | 'requiresVerificationNote' | 'verificationMessage' | 'lastVerifiedAt'
  > => {
    if (!geminiReady) {
      return {
        status: 'secret-missing',
        available: false,
        requiresVerificationNote:
          'Unavailable: GEMINI_API_KEY is missing on the server.',
        verificationMessage: defaultDesc,
        lastVerifiedAt: null,
      };
    }
    const cached = verificationCache.get(id);
    if (cached) {
      return {
        status: cached.ok
          ? settings?.activeProviderId === id
            ? 'live-active'
            : 'connection-verified'
          : cached.status,
        available: cached.ok || cached.status === 'quota-limit' || cached.status === 'network-error',
        requiresVerificationNote: cached.message,
        verificationMessage: cached.message,
        lastVerifiedAt: cached.verifiedAt,
      };
    }
    return {
      status: 'secret-unverified',
      available: true,
      requiresVerificationNote:
        'GEMINI_API_KEY detected on server (unverified — run Test Connection to verify live API).',
      verificationMessage: 'Not yet tested against live Gemini API.',
      lastVerifiedAt: null,
    };
  };

  const resolveUnimplementedVendor = (
    envVar: string,
    keyPresent: boolean
  ): Pick<
    ProviderDescriptor,
    'status' | 'available' | 'serverEnvVar' | 'serverKeyConfigured' | 'requiresVerificationNote'
  > => ({
    status: 'adapter-not-implemented',
    available: false,
    serverEnvVar: envVar,
    serverKeyConfigured: keyPresent,
    requiresVerificationNote:
      'Vendor API adapter is not implemented on this server yet (unavailable; never falls back silently to mock).',
  });

  const customCached = verificationCache.get('custom-endpoint');
  const customStatus: TranslationProviderStatus = !customUrlSet
    ? 'secret-missing'
    : customCached
      ? customCached.ok
        ? settings?.activeProviderId === 'custom-endpoint'
          ? 'live-active'
          : 'connection-verified'
        : customCached.status
      : 'secret-unverified';

  return [
    mockDescriptor,
    {
      id: 'gemini-4-hydrogen',
      name: 'Gemini 4 Hydrogen',
      vendor: 'Google',
      isMock: false,
      serverEnvVar: 'GEMINI_API_KEY',
      serverKeyConfigured: geminiReady,
      description:
        'Primary Google literary & structured JSON translation model with strict glossary term enforcement across global scripts.',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveGeminiStatus('gemini-4-hydrogen', 'Server GEMINI_API_KEY not configured.'),
    },
    {
      id: 'gemini-3.1-flash-lite',
      name: 'Gemini 3.1 Flash-Lite',
      vendor: 'Google',
      isMock: false,
      serverEnvVar: 'GEMINI_API_KEY',
      serverKeyConfigured: geminiReady,
      description:
        'High-throughput low-latency Google translation engine tuned for rapid multi-chapter batches across 35 languages.',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveGeminiStatus('gemini-3.1-flash-lite', 'Server GEMINI_API_KEY not configured.'),
    },
    {
      id: 'gpt-4o-mini',
      name: 'GPT-4o Mini',
      vendor: 'OpenAI',
      isMock: false,
      description:
        'Compact OpenAI translation model (use Custom OpenAI-Compatible Endpoint if routing via your own proxy).',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveUnimplementedVendor('OPENAI_API_KEY', openaiReady),
    },
    {
      id: 'gpt-4.1',
      name: 'GPT-4.1',
      vendor: 'OpenAI',
      isMock: false,
      description:
        'Long-context OpenAI flagship prose model (direct vendor adapter not yet implemented).',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveUnimplementedVendor('OPENAI_API_KEY', openaiReady),
    },
    {
      id: 'claude-3.5-sonnet',
      name: 'Claude 3.5 Sonnet',
      vendor: 'Anthropic',
      isMock: false,
      description: 'Editorial prose translation model (direct Anthropic adapter not yet implemented).',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveUnimplementedVendor('ANTHROPIC_API_KEY', anthropicReady),
    },
    {
      id: 'claude-3.7-sonnet',
      name: 'Claude 3.7 Sonnet',
      vendor: 'Anthropic',
      isMock: false,
      description:
        'Extended-context Anthropic literary translation model (direct Anthropic adapter not yet implemented).',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveUnimplementedVendor('ANTHROPIC_API_KEY', anthropicReady),
    },
    {
      id: 'deepl-pro',
      name: 'DeepL Neural Translator',
      vendor: 'DeepL',
      isMock: false,
      description: 'Dedicated neural machine translation engine (DeepL adapter not yet implemented).',
      supportedStyles: ['natural', 'literal', 'concise'],
      ...resolveUnimplementedVendor('DEEPL_API_KEY', deeplReady),
    },
    {
      id: 'mistral-large',
      name: 'Mistral Large Multilingual',
      vendor: 'Mistral AI',
      isMock: false,
      description: 'Multilingual frontier engine (direct Mistral adapter not yet implemented).',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveUnimplementedVendor('MISTRAL_API_KEY', mistralReady),
    },
    {
      id: 'command-a',
      name: 'Cohere Command A',
      vendor: 'Cohere',
      isMock: false,
      description: 'Cross-script multilingual translation model (Cohere adapter not yet implemented).',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveUnimplementedVendor('COHERE_API_KEY', cohereReady),
    },
    {
      id: 'qwen-plus',
      name: 'Qwen Plus Multilingual',
      vendor: 'Alibaba Cloud',
      isMock: false,
      description:
        'Cultivation, martial arts, and East/Southeast Asian idiom specialist model (DashScope adapter not yet implemented).',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      ...resolveUnimplementedVendor('DASHSCOPE_API_KEY', dashscopeReady),
    },
    {
      id: 'custom-endpoint',
      name: 'Custom OpenAI-Compatible Endpoint',
      vendor: 'BYO Server / Local Proxy',
      status: customStatus,
      available: customUrlSet,
      isMock: false,
      serverEnvVar: customEnvVar,
      serverKeyConfigured: customReady,
      description:
        'Route translations through your own server-side OpenAI-compatible proxy or local model server (e.g. Ollama, vLLM, LiteLLM, NLLB-200).',
      supportedStyles: ['natural', 'literary', 'literal', 'concise'],
      requiresVerificationNote: customUrlSet
        ? customCached
          ? customCached.message
          : `Endpoint URL configured (unverified — optional ${customEnvVar} ${
              customReady ? 'present' : 'unset'
            }).`
        : `Enter an OpenAI-compatible proxy URL in Settings or Reader Mode; optional ${customEnvVar} stays strictly on the server.`,
      verificationMessage: customCached?.message,
      lastVerifiedAt: customCached?.verifiedAt ?? null,
    },
  ];
}

export class TranslationEngine {
  private providers = new Map<string, TranslationProvider>();
  private mockProvider: MockTranslationProvider;

  constructor(initialProvider?: TranslationProvider) {
    this.mockProvider = new MockTranslationProvider();
    this.providers.set(this.mockProvider.descriptor.id, this.mockProvider);
    if (initialProvider && initialProvider.descriptor.id !== this.mockProvider.descriptor.id) {
      this.providers.set(initialProvider.descriptor.id, initialProvider);
    }
  }

  registerProvider(provider: TranslationProvider): void {
    this.providers.set(provider.descriptor.id, provider);
  }

  clearVerificationCache(): void {
    verificationCache.clear();
  }

  listProviders(settings?: Partial<UserSettings>): ProviderDescriptor[] {
    return buildProviderCatalog(settings);
  }

  async translate(
    request: TranslationRequest,
    preferredProviderId?: string,
    settings?: Partial<UserSettings>
  ): Promise<TranslationResponse> {
    const targetId = preferredProviderId || 'mock-translator';

    const registered = this.providers.get(targetId);
    if (registered) {
      return registered.translateBatch(request);
    }

    const catalog = this.listProviders(settings);
    const descriptor = catalog.find((p) => p.id === targetId);
    if (!descriptor) {
      throw new Error(`Unknown translation model or provider: ${targetId}`);
    }

    if (descriptor.status === 'adapter-not-implemented') {
      throw new Error(
        `${descriptor.name} (${descriptor.vendor}) adapter is not implemented on the server yet. Select Gemini, Custom Endpoint, or Mock Translation Service.`
      );
    }

    if (targetId === 'custom-endpoint' || settings?.apiConnectionMode === 'custom-endpoint') {
      if (!settings?.customApiEndpoint?.trim()) {
        throw new Error(
          'Custom OpenAI-Compatible Endpoint URL is missing. Configure customApiEndpoint first.'
        );
      }
      return this.translateViaCustomEndpoint(request, descriptor, settings);
    }

    if (LIVE_GEMINI_MODEL_IDS.has(targetId)) {
      if (!descriptor.serverKeyConfigured) {
        const allowFallback = settings?.fallbackToMockWhenUnconfigured ?? false;
        if (!allowFallback) {
          throw new Error(
            `${descriptor.name} requires server environment variable ${descriptor.serverEnvVar || 'GEMINI_API_KEY'}, which is not set.`
          );
        }
        const mockRes = await this.mockProvider.translateBatch(request);
        return {
          ...mockRes,
          providerId: descriptor.id,
          providerLabel: `${descriptor.name} (Mock Preview — ${descriptor.serverEnvVar || 'GEMINI_API_KEY'} unset)`,
          isMock: true,
        };
      }
      return this.translateViaGemini(request, descriptor);
    }

    throw new Error(`${descriptor.name} cannot execute live translations on this server.`);
  }

  private async translateViaGemini(
    request: TranslationRequest,
    descriptor: ProviderDescriptor
  ): Promise<TranslationResponse> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const glossaryLines = request.glossaryEntries
      .map(
        (g) =>
          `- "${g.sourceTerm}" => "${g.preferredTranslation}" (${g.category}${
            g.notes ? `; ${g.notes}` : ''
          })`
      )
      .join('\n');

    const sourceList = request.paragraphs.map((p) => ({
      paragraphId: p.id,
      index: p.index,
      isDialogue: p.isDialogue,
      text: p.text,
    }));

    const systemInstruction = [
      `You are an expert literary translator translating fiction from ${LANGUAGE_LABELS[request.sourceLanguage]} to ${LANGUAGE_LABELS[request.targetLanguage]}.`,
      `Style: ${request.style}. Preserve narrative voice, dialogue quotations, and paragraph boundaries strictly 1-to-1.`,
      glossaryLines ? `Follow these glossary translations consistently:\n${glossaryLines}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: descriptor.id,
      contents: `Translate every paragraph in this JSON array into ${LANGUAGE_LABELS[request.targetLanguage]}:\n${JSON.stringify(
        sourceList
      )}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              paragraphId: { type: Type.STRING },
              translatedText: { type: Type.STRING },
            },
            required: ['paragraphId', 'translatedText'],
          },
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty translation response.');
    }

    const parsed = JSON.parse(rawText) as Array<{
      paragraphId: string;
      translatedText: string;
    }>;
    const translatedById = new Map(parsed.map((item) => [item.paragraphId, item.translatedText]));

    const items = request.paragraphs.map((p) => {
      const candidate = translatedById.get(p.id)?.trim() || p.text;
      const overridden = applyTargetTextGlossaryOverrides(
        candidate,
        request.glossaryEntries,
        []
      );
      return {
        paragraphId: p.id,
        paragraphIndex: p.index,
        originalText: p.text,
        translatedText: overridden.text,
        appliedGlossaryTerms: overridden.appliedMatches,
      };
    });

    verificationCache.set(descriptor.id, {
      status: 'connection-verified',
      message: `${descriptor.name} live @google/genai translation succeeded.`,
      verifiedAt: new Date().toISOString(),
      ok: true,
    });

    return {
      providerId: descriptor.id,
      providerLabel: `${descriptor.name} (Live AI Translation)`,
      isMock: false,
      targetLanguage: request.targetLanguage,
      style: request.style,
      items,
    };
  }

  async testConnection(
    preferredProviderId?: string,
    settings?: Partial<UserSettings>
  ): Promise<{
    ok: boolean;
    providerId: string;
    providerLabel: string;
    status: TranslationProviderStatus;
    isMock: boolean;
    latencyMs: number;
    message: string;
    verifiedAt?: string;
  }> {
    const start = Date.now();
    const targetId = preferredProviderId || 'mock-translator';
    const catalog = this.listProviders(settings);
    const descriptor = catalog.find((p) => p.id === targetId);
    if (!descriptor) {
      return {
        ok: false,
        providerId: targetId,
        providerLabel: targetId,
        status: 'model-unavailable',
        isMock: false,
        latencyMs: Date.now() - start,
        message: `Unknown provider "${targetId}".`,
      };
    }

    if (descriptor.isMock) {
      return {
        ok: true,
        providerId: descriptor.id,
        providerLabel: descriptor.name,
        status: 'mock-active',
        isMock: true,
        latencyMs: Date.now() - start,
        message: 'Local Mock Translation Service is active (deterministic offline preview).',
        verifiedAt: new Date().toISOString(),
      };
    }

    if (descriptor.status === 'adapter-not-implemented') {
      return {
        ok: false,
        providerId: descriptor.id,
        providerLabel: descriptor.name,
        status: 'adapter-not-implemented',
        isMock: false,
        latencyMs: Date.now() - start,
        message: `${descriptor.name} adapter is not implemented yet. No live probe could be run.`,
      };
    }

    if (targetId === 'custom-endpoint' || settings?.apiConnectionMode === 'custom-endpoint') {
      const endpoint = settings?.customApiEndpoint?.trim();
      if (!endpoint) {
        return {
          ok: false,
          providerId: descriptor.id,
          providerLabel: descriptor.name,
          status: 'secret-missing',
          isMock: false,
          latencyMs: Date.now() - start,
          message: 'Enter an OpenAI-compatible endpoint URL first.',
        };
      }
      try {
        const res = await this.translateViaCustomEndpoint(
          {
            bookId: 'test',
            chapterId: 'test-ch',
            sourceLanguage: 'zh',
            targetLanguage: 'en',
            style: 'natural',
            paragraphs: [{ id: 'p0', index: 0, text: '你好。', isDialogue: false }],
            glossaryEntries: [],
          },
          descriptor,
          settings ?? {}
        );
        const now = new Date().toISOString();
        verificationCache.set('custom-endpoint', {
          status: 'connection-verified',
          message: `Verified live response from ${res.providerLabel}.`,
          verifiedAt: now,
          ok: true,
        });
        return {
          ok: true,
          providerId: res.providerId,
          providerLabel: res.providerLabel,
          status: 'connection-verified',
          isMock: false,
          latencyMs: Date.now() - start,
          message: `Connected and verified live response from ${res.providerLabel}.`,
          verifiedAt: now,
        };
      } catch (err) {
        const classified = classifyProviderError(err);
        const now = new Date().toISOString();
        verificationCache.set('custom-endpoint', {
          status: classified.status,
          message: classified.message,
          verifiedAt: now,
          ok: false,
        });
        return {
          ok: false,
          providerId: descriptor.id,
          providerLabel: descriptor.name,
          status: classified.status,
          isMock: false,
          latencyMs: Date.now() - start,
          message: classified.message,
          verifiedAt: now,
        };
      }
    }

    if (LIVE_GEMINI_MODEL_IDS.has(targetId)) {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey || apiKey.startsWith('MY_')) {
        return {
          ok: false,
          providerId: descriptor.id,
          providerLabel: descriptor.name,
          status: 'secret-missing',
          isMock: false,
          latencyMs: Date.now() - start,
          message: 'GEMINI_API_KEY is missing on the server. Add it to your environment before testing.',
        };
      }
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });
        const probe = await ai.models.generateContent({
          model: descriptor.id,
          contents: 'Reply with OK.',
        });
        const okText = probe.text?.trim();
        if (!okText) {
          throw new Error('Provider returned an empty probe response.');
        }
        const now = new Date().toISOString();
        const message = `Verified live ${descriptor.name} API probe (${Date.now() - start}ms).`;
        verificationCache.set(descriptor.id, {
          status: 'connection-verified',
          message,
          verifiedAt: now,
          ok: true,
        });
        return {
          ok: true,
          providerId: descriptor.id,
          providerLabel: descriptor.name,
          status: 'connection-verified',
          isMock: false,
          latencyMs: Date.now() - start,
          message,
          verifiedAt: now,
        };
      } catch (err) {
        const classified = classifyProviderError(err);
        const now = new Date().toISOString();
        verificationCache.set(descriptor.id, {
          status: classified.status,
          message: classified.message,
          verifiedAt: now,
          ok: false,
        });
        return {
          ok: false,
          providerId: descriptor.id,
          providerLabel: descriptor.name,
          status: classified.status,
          isMock: false,
          latencyMs: Date.now() - start,
          message: classified.message,
          verifiedAt: now,
        };
      }
    }

    return {
      ok: false,
      providerId: descriptor.id,
      providerLabel: descriptor.name,
      status: descriptor.status,
      isMock: false,
      latencyMs: Date.now() - start,
      message: descriptor.requiresVerificationNote,
    };
  }

  private async translateViaCustomEndpoint(
    request: TranslationRequest,
    descriptor: ProviderDescriptor,
    settings: Partial<UserSettings>
  ): Promise<TranslationResponse> {
    const endpoint = settings.customApiEndpoint?.trim() || '';
    const model = settings.customModelName?.trim() || 'gpt-4o-mini';
    const envVarName = settings.customEnvVarName?.trim() || 'CUSTOM_TRANSLATION_API_KEY';
    const serverToken = process.env[envVarName];

    const glossaryLines = request.glossaryEntries
      .map((g) => `- "${g.sourceTerm}" => "${g.preferredTranslation}"`)
      .join('\n');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (serverToken && !serverToken.startsWith('MY_')) {
      headers.Authorization = `Bearer ${serverToken}`;
    }

    const items = [];
    for (const p of request.paragraphs) {
      const prompt = [
        `Translate the following novel paragraph from ${LANGUAGE_LABELS[request.sourceLanguage]} to ${LANGUAGE_LABELS[request.targetLanguage]}.`,
        `Style: ${request.style}. Preserve dialogue quotes and tone.`,
        glossaryLines ? `Use these glossary translations strictly:\n${glossaryLines}` : '',
        `Text:\n${p.text}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.3,
        }),
      });

      if (!response.ok) {
        throw new Error(`Custom API endpoint returned HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawOutput = data.choices?.[0]?.message?.content?.trim() || p.text;
      const overridden = applyTargetTextGlossaryOverrides(
        rawOutput,
        request.glossaryEntries,
        []
      );

      items.push({
        paragraphId: p.id,
        paragraphIndex: p.index,
        originalText: p.text,
        translatedText: overridden.text,
        appliedGlossaryTerms: overridden.appliedMatches,
      });
    }

    return {
      providerId: descriptor.id,
      providerLabel: `${model} (Custom Server Endpoint)`,
      isMock: false,
      targetLanguage: request.targetLanguage,
      style: request.style,
      items,
    };
  }
}

export const translationEngine = new TranslationEngine();
