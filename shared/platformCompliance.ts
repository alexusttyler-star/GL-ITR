import { mergeModerationPolicy } from './contentModeration';
import { PAID_COIN_TIERS } from './requestQueue';
import { canIngestFullChapters } from './sourcesRss';
import { validatePublicWebUrl } from './webSourceExtractor';
import type {
  Book,
  CoinWallet,
  DataRetentionPolicyInfo,
  DesignatedAgentConfig,
  GlobalSourceRecord,
  LanguageCode,
  MembershipPlanRecord,
  ModeratorActivityRecord,
  NovelRequest,
  PaymentProviderConfig,
  PlatformAnalyticsSummary,
  PlatformSettingsConfig,
  RevenueTransactionRecord,
  RightsHolderRecord,
  TranslatedParagraph,
} from './types';

export const DATA_RETENTION_POLICY: DataRetentionPolicyInfo = {
  policyVersion: '2026-11-phase1',
  firebaseAuthDeletionScope:
    'Self-service account deletion removes your personal Firestore sync documents and permanently deletes your Firebase Authentication login credential after recent sign-in verification.',
  firestoreUserDataScope:
    'Bookmarks, reading progress, reading preferences, private email metadata, and profile metadata under /users/{uid} are deleted directly.',
  retainedRecordsSummary: [
    'Security audit log entries and moderator governance records remain append-only with PII scrubbed where feasible for legal & abuse traceability.',
    'Settled payment/refund ledger entries and published community catalog books are preserved in anonymized accounting/catalog form.',
  ],
  deletedOrAnonymizedSummary: [
    'Platform user account record, server-authoritative wallet balance, recrawl quota logs, and staff role grants are removed.',
    'Pending staff/moderator applications and reporter emails on abuse reports are scrubbed/anonymized.',
    'Submitted novel request author attribution is anonymized to "Deleted Reader".',
  ],
  adminDeletionLimitationNotice:
    'On Firebase Starter Tier without Admin IAM credentials, administrator-initiated purges remove all backend platform records and revoke API/admin access immediately, while the user’s Firebase Auth login record must be deleted by the user via self-service deletion or the Firebase Console.',
};

export function createDefaultPaymentProviders(
  env: Record<string, string | undefined> = process.env,
  nowIso = '2026-11-15T10:00:00.000Z'
): PaymentProviderConfig[] {
  return [
    {
      id: 'stripe',
      label: 'Stripe Checkout & Billing',
      mode: 'account-setup-pending',
      onboardingComplete: false,
      webhookVerified: false,
      payoutReady: false,
      currency: 'USD',
      apiKeyConfigured: Boolean(env.STRIPE_SECRET_KEY),
      webhookSecretConfigured: Boolean(env.STRIPE_WEBHOOK_SECRET),
      notes: 'Merchant account onboarding and webhook endpoint verification required before switching to live mode.',
      updatedAt: nowIso,
    },
    {
      id: 'paypal',
      label: 'PayPal Commerce',
      mode: 'account-setup-pending',
      onboardingComplete: false,
      webhookVerified: false,
      payoutReady: false,
      currency: 'USD',
      apiKeyConfigured: Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET),
      webhookSecretConfigured: Boolean(env.PAYPAL_WEBHOOK_ID),
      notes: 'Business PayPal client credentials and IPN/Webhook verification pending.',
      updatedAt: nowIso,
    },
    {
      id: 'patreon',
      label: 'Patreon Membership Sync',
      mode: 'account-setup-pending',
      onboardingComplete: false,
      webhookVerified: false,
      payoutReady: false,
      currency: 'USD',
      apiKeyConfigured: Boolean(env.PATREON_CREATOR_TOKEN),
      webhookSecretConfigured: Boolean(env.PATREON_WEBHOOK_SECRET),
      notes: 'Creator campaign OAuth client and pledge webhook secret pending.',
      updatedAt: nowIso,
    },
  ];
}

export function canEnableLivePayments(provider: PaymentProviderConfig): {
  allowed: boolean;
  reason?: string;
} {
  if (!provider.apiKeyConfigured) {
    return {
      allowed: false,
      reason: `${provider.label} cannot enter live mode until server API credentials are configured.`,
    };
  }
  if (!provider.webhookSecretConfigured) {
    return {
      allowed: false,
      reason: `${provider.label} cannot enter live mode until the webhook signing secret is configured on the server.`,
    };
  }
  if (!provider.onboardingComplete) {
    return {
      allowed: false,
      reason: `${provider.label} cannot switch to live mode until merchant onboarding is marked complete.`,
    };
  }
  if (!provider.webhookVerified) {
    return {
      allowed: false,
      reason: `${provider.label} requires verified webhook signature setup before live billing collection.`,
    };
  }
  if (!provider.payoutReady) {
    return {
      allowed: false,
      reason: `${provider.label} requires payout readiness confirmation before activating live billing.`,
    };
  }
  return { allowed: true };
}

export function evaluateRefundRequest(params: {
  tx: RevenueTransactionRecord;
  provider?: PaymentProviderConfig;
  reason: string;
  refundMode?: 'sandbox-ledger' | 'external-reference';
  externalRefundRef?: string;
}): {
  allowed: boolean;
  refundMode: 'sandbox-ledger' | 'external-reference';
  externalRefundRef?: string;
  error?: string;
} {
  if (params.tx.status === 'refunded') {
    return {
      allowed: false,
      refundMode: 'sandbox-ledger',
      error: 'Transaction has already been refunded.',
    };
  }
  if (params.tx.status !== 'completed') {
    return {
      allowed: false,
      refundMode: 'sandbox-ledger',
      error: `Only settled completed transactions can be refunded (current status: ${params.tx.status}).`,
    };
  }
  if (!params.reason.trim()) {
    return {
      allowed: false,
      refundMode: 'sandbox-ledger',
      error: 'Refund reason is required.',
    };
  }

  const trimmedRef = params.externalRefundRef?.trim() || undefined;
  const requestedMode =
    params.refundMode ?? (trimmedRef ? 'external-reference' : 'sandbox-ledger');

  if (params.provider?.mode === 'live') {
    if (requestedMode !== 'external-reference' || !trimmedRef || trimmedRef.length < 4) {
      return {
        allowed: false,
        refundMode: 'external-reference',
        error:
          'Automated live gateway refunds are not executed directly from this server. Process the refund in your merchant dashboard and supply an external refund reference ID (>= 4 chars) to reconcile the ledger.',
      };
    }
    return {
      allowed: true,
      refundMode: 'external-reference',
      externalRefundRef: trimmedRef,
    };
  }

  if (requestedMode === 'external-reference' && (!trimmedRef || trimmedRef.length < 4)) {
    return {
      allowed: false,
      refundMode: 'external-reference',
      error: 'External refund reference must be at least 4 characters.',
    };
  }

  return {
    allowed: true,
    refundMode: requestedMode,
    ...(trimmedRef ? { externalRefundRef: trimmedRef } : {}),
  };
}

function extractHost(url: string | undefined): string | null {
  if (!url?.trim()) return null;
  const check = validatePublicWebUrl(url.trim());
  if (!check.valid || !check.normalizedUrl) return null;
  try {
    return new URL(check.normalizedUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function findMatchingGlobalSourceForUrl(
  url: string,
  globalSources: GlobalSourceRecord[]
): GlobalSourceRecord | undefined {
  const targetHost = extractHost(url);
  if (!targetHost) return undefined;
  return globalSources.find((src) => {
    const canonHost = extractHost(src.canonicalUrl);
    const feedHost = extractHost(src.feedOrApiUrl);
    const hosts = [canonHost, feedHost].filter((h): h is string => Boolean(h));
    return hosts.some((h) => targetHost === h || targetHost.endsWith(`.${h}`));
  });
}

export function evaluateSourceIngestionAccess(params: {
  action: 'fetch-url' | 'recrawl';
  url: string;
  actorUid?: string | null;
  actorBlocked?: boolean;
  actorBlockedReason?: string;
  isStaffLibraryManager?: boolean;
  globalSources: GlobalSourceRecord[];
  books?: Array<Pick<Book, 'catalogStatus' | 'sourceUrl' | 'removalReason'>>;
  book?: Book;
}): {
  allowed: boolean;
  statusCode: number;
  normalizedUrl?: string;
  matchedSource?: GlobalSourceRecord;
  reason?: string;
} {
  if (!params.actorUid) {
    return {
      allowed: false,
      statusCode: 401,
      reason: 'Sign in with a verified account to fetch or recrawl web reading sources.',
    };
  }
  if (params.actorBlocked) {
    return {
      allowed: false,
      statusCode: 403,
      reason: params.actorBlockedReason || 'Your account status does not permit source ingestion.',
    };
  }

  const check = validatePublicWebUrl(params.url);
  if (!check.valid || !check.normalizedUrl) {
    return {
      allowed: false,
      statusCode: 400,
      reason: check.error || 'Invalid website URL.',
    };
  }

  const normalizedUrl = check.normalizedUrl;
  const matchedSource = findMatchingGlobalSourceForUrl(normalizedUrl, params.globalSources);

  if (matchedSource) {
    const ingestCheck = canIngestFullChapters(matchedSource);
    if (!ingestCheck.allowed) {
      return {
        allowed: false,
        statusCode: 403,
        normalizedUrl,
        matchedSource,
        reason:
          ingestCheck.reason ||
          `Source "${matchedSource.name}" is restricted from full-text ingestion.`,
      };
    }
  }

  if (params.action === 'fetch-url' && params.books) {
    const normalizedLower = normalizedUrl.toLowerCase().replace(/\/+$/, '');
    const restrictedBook = params.books.find((b) => {
      if (b.catalogStatus !== 'removed') return false;
      const bUrl = b.sourceUrl?.toLowerCase().replace(/\/+$/, '');
      return Boolean(bUrl && bUrl === normalizedLower);
    });
    if (restrictedBook) {
      return {
        allowed: false,
        statusCode: 403,
        normalizedUrl,
        reason: `This URL corresponds to a restricted catalog entry (${restrictedBook.removalReason || 'copyright/safety hold'}).`,
      };
    }
  }

  if (params.action === 'recrawl') {
    const book = params.book;
    if (!book) {
      return { allowed: false, statusCode: 404, reason: 'Book not found.' };
    }
    if (book.catalogStatus === 'removed') {
      return {
        allowed: false,
        statusCode: 403,
        reason: 'This book has been removed or restricted and cannot be recrawled.',
      };
    }

    const isOwnerOrUploader =
      Boolean(params.isStaffLibraryManager) ||
      Boolean(book.submittedByUid && book.submittedByUid === params.actorUid);

    if (!isOwnerOrUploader && !matchedSource) {
      return {
        allowed: false,
        statusCode: 403,
        reason:
          'Only library managers, the original verified uploader, or licensed directory sources may recrawl book chapters.',
      };
    }

    if (book.sourceType === 'authorized-sample' && !params.isStaffLibraryManager && !matchedSource) {
      return {
        allowed: false,
        statusCode: 403,
        reason: 'Built-in authorized sample works cannot be overwritten via external URL recrawl.',
      };
    }

    const existingHost = extractHost(book.sourceUrl);
    const incomingHost = extractHost(normalizedUrl);
    if (
      existingHost &&
      incomingHost &&
      existingHost !== incomingHost &&
      !incomingHost.endsWith(`.${existingHost}`) &&
      !params.isStaffLibraryManager
    ) {
      return {
        allowed: false,
        statusCode: 403,
        reason: `Recrawl URL domain (${incomingHost}) must match the book’s registered source domain (${existingHost}).`,
      };
    }
  }

  return {
    allowed: true,
    statusCode: 200,
    normalizedUrl,
    matchedSource,
  };
}

export function createDefaultMembershipPlans(
  nowIso = '2026-11-15T10:00:00.000Z'
): MembershipPlanRecord[] {
  return PAID_COIN_TIERS.map((tier) => ({
    id: tier.id,
    name: tier.name,
    badgeLabel: tier.badgeLabel,
    priceMonthlyUsd: Number(tier.priceDisplay.replace(/[^0-9.]/g, '')) || 4.99,
    goldCoinsIncluded: tier.goldCoinsIncluded,
    bonusSilverCoins: tier.bonusSilverCoins,
    perks: [...tier.perks],
    isActive: true,
    updatedAt: nowIso,
  }));
}

export function createDefaultDesignatedAgent(
  nowIso = '2026-11-15T10:00:00.000Z'
): DesignatedAgentConfig {
  return {
    agentName: 'GL:ITR Copyright & Rights Compliance Officer',
    organization: 'Global Library: International Translation Reader',
    email: 'copyright@gl-itr.org',
    address: 'Designated DMCA & Rights Compliance Desk (Configurable in Admin Console)',
    phone: '+1 (555) 010-4820',
    policySummary:
      'GL:ITR respects international copyright and translator rights. Verified rights holders may submit infringement notices for prompt restriction and dispute review.',
    updatedAt: nowIso,
  };
}

export function createDefaultPlatformSettings(
  nowIso = '2026-11-15T10:00:00.000Z'
): PlatformSettingsConfig {
  return {
    maintenanceMode: false,
    maintenanceMessage:
      'GL:ITR is undergoing scheduled archival indexing. Saved local progress will sync automatically.',
    featureFlags: {
      novelRequestsEnabled: true,
      coinVotingEnabled: true,
      autoScrollEnabled: true,
      rssAutoPollingEnabled: true,
      publicCopyrightIntakeEnabled: true,
      moderatorApplicationsEnabled: true,
    },
    announcements: [],
    moderation: mergeModerationPolicy(),
    updatedAt: nowIso,
  };
}

export function evaluateRepeatInfringerStrike(
  holder: RightsHolderRecord,
  increment = 1
): { nextStrikes: number; nextStatus: RightsHolderRecord['status'] } {
  const nextStrikes = Math.max(0, holder.strikeCount + increment);
  const nextStatus: RightsHolderRecord['status'] =
    nextStrikes >= 3 ? 'suspended' : nextStrikes >= 1 ? 'warned' : 'active';
  return { nextStrikes, nextStatus };
}

export function computePlatformAnalytics(params: {
  books: Book[];
  requests: NovelRequest[];
  translations: Record<string, TranslatedParagraph>;
  wallets: Record<string, CoinWallet>;
  moderatorActivity: ModeratorActivityRecord[];
}): PlatformAnalyticsSummary {
  const activeBooks = params.books.filter((b) => b.catalogStatus !== 'removed');
  const topBooks = [...activeBooks]
    .sort((a, b) => b.popularityScore - a.popularityScore)
    .slice(0, 10)
    .map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      popularityScore: b.popularityScore,
      chapterCount: b.chapters.length,
      percentComplete: b.progress.percentComplete,
    }));

  const langCounts = new Map<LanguageCode, number>();
  const catCounts = new Map<string, number>();
  for (const b of activeBooks) {
    langCounts.set(b.sourceLanguage, (langCounts.get(b.sourceLanguage) ?? 0) + 1);
    catCounts.set(b.category, (catCounts.get(b.category) ?? 0) + 1);
  }

  let totalGoldCoinsInWallets = 0;
  let totalSilverCoinsInWallets = 0;
  for (const w of Object.values(params.wallets)) {
    totalGoldCoinsInWallets += w.goldCoins;
    totalSilverCoinsInWallets += w.silverCoins;
  }

  let totalRequestGoldVotes = 0;
  let totalRequestSilverVotes = 0;
  for (const r of params.requests) {
    totalRequestGoldVotes += r.goldVotes;
    totalRequestSilverVotes += r.silverVotes;
  }

  const modCounts = new Map<string, number>();
  for (const act of params.moderatorActivity) {
    modCounts.set(act.actorEmail, (modCounts.get(act.actorEmail) ?? 0) + 1);
  }

  return {
    topBooks,
    languageDistribution: Array.from(langCounts.entries()).map(([language, count]) => ({
      language,
      count,
    })),
    categoryDistribution: Array.from(catCounts.entries()).map(([category, count]) => ({
      category,
      count,
    })),
    totalTranslatedParagraphs: Object.keys(params.translations).length,
    totalGoldCoinsInWallets,
    totalSilverCoinsInWallets,
    totalRequestGoldVotes,
    totalRequestSilverVotes,
    moderatorActionCounts: Array.from(modCounts.entries())
      .map(([actorEmail, count]) => ({ actorEmail, count }))
      .sort((a, b) => b.count - a.count),
  };
}
