import type {
  AdultContentGateState,
  CommunityTag,
  TagFamily,
  TagSentimentSummary,
  TagSentimentVote,
  WorkTagAssignment,
} from './types';

export const ADULT_CONTENT_POLICY_VERSION = '2026-11-self-attestation-v1';

export const DEFAULT_ADULT_CONTENT_GATE: AdultContentGateState = {
  selfAttested: false,
  attestedAt: null,
  policyVersion: ADULT_CONTENT_POLICY_VERSION,
  showExplicitContent: false,
};

export const TAG_FAMILY_LABELS: Record<TagFamily, string> = {
  genre: 'Genres',
  relationship: 'Relationships',
  theme: 'Themes',
  'political-cultural': 'Political & Cultural Topics',
  'content-warning': 'Content Warnings',
  'fiction-format': 'Fiction Formats',
  maturity: 'Mature Content Classifications',
};

export const RED_BLUE_MIN_VOTES_THRESHOLD = 5;

const NOW_SEED = '2026-11-15T10:00:00.000Z';

/**
 * Starter community tags across all 7 required families.
 * CRITICAL RULE: BL, GL, Yaoi, and Yuri are relationship tags with `isAdultExplicit: false`
 * and are NEVER automatically classified as explicit adult content.
 */
export function createSeedCommunityTags(): CommunityTag[] {
  const tags: Array<Omit<CommunityTag, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'tag-xianxia',
      slug: 'xianxia',
      label: 'Xianxia',
      family: 'genre',
      description: 'Daoist cultivation, sects, spirit arts, and immortal progression.',
      aliases: ['Cultivation', 'Immortal Heroes'],
      localizedNames: { en: 'Xianxia', zh: '仙侠', ja: '仙侠' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 2,
    },
    {
      id: 'tag-mystery-archive',
      slug: 'archive-mystery',
      label: 'Archive Mystery',
      family: 'theme',
      description: 'Investigations centered on manuscripts, ledgers, and hidden records.',
      aliases: ['Bibliomystery', 'Clockwork Archive'],
      localizedNames: { en: 'Archive Mystery', ja: '書庫ミステリー' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 2,
    },
    {
      id: 'tag-bl',
      slug: 'bl',
      label: 'BL',
      family: 'relationship',
      description: 'Boys Love — male/male romantic narrative focus (not inherently adult/explicit).',
      aliases: ['Boys Love', 'Danmei'],
      localizedNames: { en: 'BL', zh: '纯爱', ja: 'ボーイズラブ' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 1,
    },
    {
      id: 'tag-gl',
      slug: 'gl',
      label: 'GL',
      family: 'relationship',
      description: 'Girls Love — female/female romantic narrative focus (not inherently adult/explicit).',
      aliases: ['Girls Love', 'Baihe'],
      localizedNames: { en: 'GL', zh: '百合', ja: 'ガールズラブ' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 1,
    },
    {
      id: 'tag-yaoi',
      slug: 'yaoi',
      label: 'Yaoi',
      family: 'relationship',
      description: 'Relationship tag for male/male romance traditions; separate from explicit ratings.',
      aliases: ['M/M Romance'],
      localizedNames: { en: 'Yaoi', ja: 'やおい' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-yuri',
      slug: 'yuri',
      label: 'Yuri',
      family: 'relationship',
      description: 'Relationship tag for female/female romance traditions; separate from explicit ratings.',
      aliases: ['F/F Romance'],
      localizedNames: { en: 'Yuri', ja: '百合' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-nationalism',
      slug: 'nationalism',
      label: 'NATIONALISM',
      family: 'political-cultural',
      description: 'Explores national identity, sovereignty, or patriotic ideology.',
      aliases: ['Patriotism', 'Statecraft Themes'],
      localizedNames: { en: 'NATIONALISM' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: true,
      status: 'approved',
      usageCount: 1,
    },
    {
      id: 'tag-fan-fiction',
      slug: 'fan-fiction',
      label: 'Fan Fiction',
      family: 'fiction-format',
      description: 'Transformative or derivative fiction inspired by an existing universe.',
      aliases: ['Fanfic', 'Doujin'],
      localizedNames: { en: 'Fan Fiction', zh: '同人', ja: '二次創作' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-slow-burn',
      slug: 'slow-burn',
      label: 'Slow Burn',
      family: 'theme',
      description: 'Gradual emotional and atmospheric narrative pacing.',
      aliases: ['Quiet Pacing'],
      localizedNames: { en: 'Slow Burn' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 2,
    },
    {
      id: 'tag-violence',
      slug: 'violence',
      label: 'Violence',
      family: 'content-warning',
      description: 'Content warning for physical conflict or combat.',
      aliases: ['Combat Warning'],
      localizedNames: { en: 'Violence' },
      isAdultExplicit: false,
      isContentWarning: true,
      isSensitive: true,
      status: 'approved',
      usageCount: 1,
    },
    {
      id: 'tag-gore',
      slug: 'gore',
      label: 'Gore',
      family: 'content-warning',
      description: 'Content warning for graphic injury or anatomical horror.',
      aliases: ['Graphic Injury'],
      localizedNames: { en: 'Gore' },
      isAdultExplicit: false,
      isContentWarning: true,
      isSensitive: true,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-explicit-sexual-content',
      slug: 'explicit-sexual-content',
      label: 'Explicit Sexual Content',
      family: 'maturity',
      description: 'Maturity classification requiring self-attested adult access.',
      aliases: ['18+ Explicit', 'Adult Only'],
      localizedNames: { en: 'Explicit Sexual Content' },
      isAdultExplicit: true,
      isContentWarning: false,
      isSensitive: true,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-tien-hiep',
      slug: 'tien-hiep',
      label: 'Tiên Hiệp / Huyền Huyễn',
      family: 'genre',
      description: 'Vietnamese indigenous immortal cultivation and mythical spirit lore.',
      aliases: ['Tien Hiep', 'Huyen Huyen'],
      localizedNames: { en: 'Tiên Hiệp / Huyền Huyễn', vi: 'Tiên Hiệp / Huyền Huyễn' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-cerita-silat',
      slug: 'cerita-silat',
      label: 'Cerita Silat',
      family: 'genre',
      description: 'Indonesian & Malay martial arts fantasy and pendekar lineage tales.',
      aliases: ['Silat Fantasy', 'Pendekar'],
      localizedNames: { en: 'Cerita Silat', id: 'Cerita Silat', ms: 'Cerita Silat' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-wicha-lom-pran',
      slug: 'wicha-lom-pran',
      label: 'Wicha & Lom Pran',
      family: 'genre',
      description: 'Thai esoteric yantra sorcery and vital breath cultivation.',
      aliases: ['Wicha Sorcery', 'Lom Pran'],
      localizedNames: { en: 'Wicha & Lom Pran', th: 'วิชาและลมปราณ' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-tapasya-astra',
      slug: 'tapasya-astra',
      label: 'Tapasya & Astra',
      family: 'genre',
      description: 'Indian ascetic austerity, siddhis, and celestial astra weaponry.',
      aliases: ['Siddhis', 'Astra Hierarchies'],
      localizedNames: { en: 'Tapasya & Astra', hi: 'तपस्या और अस्त्र' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-anting-babaylan',
      slug: 'anting-babaylan',
      label: 'Anting-Anting & Babaylan',
      family: 'genre',
      description: 'Philippine talismanic amulets and babaylan elemental spirit arts.',
      aliases: ['Babaylan', 'Agimat'],
      localizedNames: { en: 'Anting-Anting & Babaylan', tl: 'Anting-Anting at Babaylan' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-simurgh-jinn',
      slug: 'simurgh-jinn',
      label: 'Simurgh & Jinn Alchemy',
      family: 'genre',
      description: 'Persian mysticism, Simurgh lore, alchemy, and jinn pacts.',
      aliases: ['Persian Fantasy', 'Jinn Pact'],
      localizedNames: { en: 'Simurgh & Jinn Alchemy', fa: 'سیمرغ و کیمیاگری' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-kam-tilsim',
      slug: 'kam-tilsim',
      label: 'Kam & Tilsım',
      family: 'genre',
      description: 'Turkish steppe Kam shamanism and talismanic tilsım combat.',
      aliases: ['Kam Shamanism', 'Tilsim'],
      localizedNames: { en: 'Kam & Tilsım', tr: 'Kam ve Tılsım' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-sihr-ruhaniyat',
      slug: 'sihr-ruhaniyat',
      label: 'Sihr & Ruhaniyat',
      family: 'genre',
      description: 'Arab world esoteric ruhaniyat cosmology and jinn-tribe hierarchies.',
      aliases: ['Jinn Hierarchies', 'Ruhaniyat'],
      localizedNames: { en: 'Sihr & Ruhaniyat', ar: 'السحر والروحانيات' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-orisha-ase',
      slug: 'orisha-ase',
      label: 'Orisha & Ase',
      family: 'genre',
      description: 'West African Orisha channeling, Ase force, and sacred Juju systems.',
      aliases: ['Ase', 'Juju Systems'],
      localizedNames: { en: 'Orisha & Ase', yo: 'Òrìṣà àti Àṣẹ' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-tengri-bakhsy',
      slug: 'tengri-bakhsy',
      label: 'Tengri & Bakhsy',
      family: 'genre',
      description: 'Central Asian Tengri sky totemism and Bakhsy steppe magic.',
      aliases: ['Tengri Totemism', 'Bakhsy'],
      localizedNames: { en: 'Tengri & Bakhsy', kk: 'Тәңір және Бақсы' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-sangoma-muti',
      slug: 'sangoma-muti',
      label: 'Sangoma & Muti',
      family: 'genre',
      description: 'Southern African Sangoma ancestral divination and Muti alchemy.',
      aliases: ['Muti Alchemy', 'Sangoma'],
      localizedNames: { en: 'Sangoma & Muti', zu: 'ISangoma noMuti' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-wiedzmin-charakternyk',
      slug: 'wiedzmin-charakternyk',
      label: 'Wiedźmin & Charakternyk',
      family: 'genre',
      description: 'Eastern European monster-hunter mutations and Cossack Charakternyk magic.',
      aliases: ['Charakternyk', 'Wiedzmin'],
      localizedNames: { en: 'Wiedźmin & Charakternyk', pl: 'Wiedźmin i Charakternyk', uk: 'Характерництво' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-weizza',
      slug: 'weizza',
      label: 'Weizza Cultivation',
      family: 'genre',
      description: 'Burmese Weizza esoteric immortality paths, alchemical pills, and in-squares.',
      aliases: ['Weizza', 'Zawgyi Alchemy'],
      localizedNames: { en: 'Weizza Cultivation', my: 'ဝိဇ္ဇာကျင့်စဉ်' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-tummo-ngagpa',
      slug: 'tummo-ngagpa',
      label: 'Tummo & Ngagpa',
      family: 'genre',
      description: 'Himalayan Tummo inner heat mastery and Ngagpa lay-tantric systems.',
      aliases: ['Tummo Inner Fire', 'Ngagpa'],
      localizedNames: { en: 'Tummo & Ngagpa', bo: 'གཏུམ་མོ་དང་སྔགས་པ' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
    {
      id: 'tag-debtera-zar',
      slug: 'debtera-zar',
      label: 'Debtera & Zar',
      family: 'genre',
      description: 'Ethiopian & Horn of Africa Debtera protective scrolls and Zar spirit courts.',
      aliases: ['Debtera Scrolls', 'Zar Spirits'],
      localizedNames: { en: 'Debtera & Zar', am: 'ደብተራ እና ዛር' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 0,
    },
  ];

  return tags.map((t) => ({ ...t, createdAt: NOW_SEED, updatedAt: NOW_SEED }));
}

export function createSeedWorkTagAssignments(): WorkTagAssignment[] {
  return [
    {
      id: 'wta-1',
      bookId: 'book-rain-pavilion',
      tagId: 'tag-xianxia',
      appliedByUid: 'community-seed',
      blueVotes: 9,
      redVotes: 1,
      userVotes: {},
      reportedCount: 0,
      createdAt: NOW_SEED,
      updatedAt: NOW_SEED,
    },
    {
      id: 'wta-2',
      bookId: 'book-rain-pavilion',
      tagId: 'tag-mystery-archive',
      appliedByUid: 'community-seed',
      blueVotes: 6,
      redVotes: 2,
      userVotes: {},
      reportedCount: 0,
      createdAt: NOW_SEED,
      updatedAt: NOW_SEED,
    },
    {
      id: 'wta-3',
      bookId: 'book-clocktower-ledger',
      tagId: 'tag-mystery-archive',
      appliedByUid: 'community-seed',
      blueVotes: 8,
      redVotes: 0,
      userVotes: {},
      reportedCount: 0,
      createdAt: NOW_SEED,
      updatedAt: NOW_SEED,
    },
    {
      id: 'wta-4',
      bookId: 'book-seoul-teahouse',
      tagId: 'tag-slow-burn',
      appliedByUid: 'community-seed',
      blueVotes: 7,
      redVotes: 1,
      userVotes: {},
      reportedCount: 0,
      createdAt: NOW_SEED,
      updatedAt: NOW_SEED,
    },
    {
      id: 'wta-5',
      bookId: 'book-jade-sword-pavilion',
      tagId: 'tag-xianxia',
      appliedByUid: 'community-seed',
      blueVotes: 5,
      redVotes: 0,
      userVotes: {},
      reportedCount: 0,
      createdAt: NOW_SEED,
      updatedAt: NOW_SEED,
    },
    {
      id: 'wta-6',
      bookId: 'book-meditations-public',
      tagId: 'tag-nationalism',
      appliedByUid: 'community-seed',
      blueVotes: 2,
      redVotes: 6,
      userVotes: {},
      reportedCount: 0,
      createdAt: NOW_SEED,
      updatedAt: NOW_SEED,
    },
  ];
}

/**
 * Ensures BL, GL, Yaoi, and Yuri are never automatically treated as adult explicit content.
 */
export function inferSafeAdultFlag(params: {
  slug: string;
  label: string;
  family: TagFamily;
  requestedAdultExplicit?: boolean;
}): boolean {
  const normalized = `${params.slug} ${params.label}`.toLowerCase();
  if (/\b(bl|gl|yaoi|yuri|boys love|girls love|danmei|baihe)\b/.test(normalized)) {
    return Boolean(params.requestedAdultExplicit && params.family === 'maturity');
  }
  if (params.family === 'maturity') {
    return Boolean(params.requestedAdultExplicit);
  }
  return Boolean(params.requestedAdultExplicit);
}

/**
 * Computes Wilson score lower bound & balanced percentage for Red/Blue tag voting.
 * Displays neutral/unverified below `minVotesThreshold` (default 5) so small sample sizes
 * cannot skew public tag sentiment badges. Immune to coin/paid tier status.
 */
export function computeTagSentimentSummary(
  blueVotes: number,
  redVotes: number,
  minVotesThreshold = RED_BLUE_MIN_VOTES_THRESHOLD
): TagSentimentSummary {
  const b = Math.max(0, Math.floor(blueVotes));
  const r = Math.max(0, Math.floor(redVotes));
  const total = b + r;

  if (total === 0) {
    return {
      blueVotes: 0,
      redVotes: 0,
      totalVotes: 0,
      bluePercent: 50,
      redPercent: 50,
      wilsonBlueScore: 0.5,
      label: 'Needs More Votes',
      meetsThreshold: false,
    };
  }

  const bluePercent = Math.round((b / total) * 100);
  const redPercent = 100 - bluePercent;
  const p = b / total;
  const z = 1.645; // 90% confidence lower bound
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = p + z2 / (2 * total);
  const radius = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total);
  const wilsonBlueScore = Math.round(((center - radius) / denom) * 1000) / 1000;

  const meetsThreshold = total >= minVotesThreshold;
  let label: TagSentimentSummary['label'] = 'Needs More Votes';
  if (meetsThreshold) {
    if (bluePercent >= 60) label = 'Blue Endorsed';
    else if (redPercent >= 60) label = 'Red Disputed';
    else label = 'Balanced';
  }

  return {
    blueVotes: b,
    redVotes: r,
    totalVotes: total,
    bluePercent,
    redPercent,
    wilsonBlueScore,
    label,
    meetsThreshold,
  };
}

export function applyWorkTagVote(
  assignment: WorkTagAssignment,
  uid: string,
  vote: TagSentimentVote | null
): WorkTagAssignment {
  const prevVote = assignment.userVotes[uid];
  let blue = assignment.blueVotes;
  let red = assignment.redVotes;
  const nextVotes = { ...assignment.userVotes };

  if (prevVote === 'blue') blue = Math.max(0, blue - 1);
  if (prevVote === 'red') red = Math.max(0, red - 1);

  if (vote === null || prevVote === vote) {
    delete nextVotes[uid];
  } else {
    nextVotes[uid] = vote;
    if (vote === 'blue') blue += 1;
    if (vote === 'red') red += 1;
  }

  return {
    ...assignment,
    blueVotes: blue,
    redVotes: red,
    userVotes: nextVotes,
    updatedAt: new Date().toISOString(),
  };
}

export function isWorkAllowedByAdultGate(params: {
  bookTags: CommunityTag[];
  gate?: AdultContentGateState | null;
}): boolean {
  const hasExplicit = params.bookTags.some((t) => t.isAdultExplicit);
  if (!hasExplicit) return true;
  return Boolean(params.gate?.selfAttested && params.gate?.showExplicitContent);
}
