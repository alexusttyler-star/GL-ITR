import {
  RTL_LANGUAGE_CODES,
  type LanguageCode,
  type PageTurnDirection,
  type Paragraph,
  type ParagraphSpacing,
  type ReaderLayoutMode,
  type ReadingFlowStyle,
  type TextDirectionPreference,
  type TranslationDisplayMode,
  type UserSettings,
  type WritingModePreference,
} from './types';

export interface ReadingStyleOption {
  id: ReadingFlowStyle;
  label: string;
  shortLabel: string;
  directionHint: string;
  description: string;
}

export const READING_STYLE_OPTIONS: ReadingStyleOption[] = [
  {
    id: 'vertical',
    label: 'Classic Vertical',
    shortLabel: 'Top → Down',
    directionHint: '↓',
    description: 'Traditional top-to-bottom chapter scroll with chapter footer controls.',
  },
  {
    id: 'infinite-scroll',
    label: 'Infinite Scroll',
    shortLabel: 'Continuous',
    directionHint: '∞',
    description: 'Continuously appends upcoming chapters below as you approach the end.',
  },
  {
    id: 'ltr',
    label: 'Left → Right Pages',
    shortLabel: 'Left → Right',
    directionHint: '→',
    description: 'Pagination spreads advancing left to right across the full reading surface.',
  },
  {
    id: 'rtl',
    label: 'Right → Left Pages',
    shortLabel: 'Right → Left',
    directionHint: '←',
    description: 'Pagination spreads advancing right to left (swipe right or Left key = Next page).',
  },
  {
    id: 'bottom-to-top',
    label: 'Bottom → Top',
    shortLabel: 'Bottom ↑ Top',
    directionHint: '↑',
    description:
      'Preserves logical paragraph order while supporting upward scroll or swipe-up page turns.',
  },
];

export interface ResolvedReaderConfiguration {
  layoutMode: ReaderLayoutMode;
  pageTurnDirection: PageTurnDirection;
  textDirection: TextDirectionPreference;
  writingMode: WritingModePreference;
}

export function resolveReaderConfiguration(
  settings: Partial<
    Pick<
      UserSettings,
      'readingStyle' | 'readerLayoutMode' | 'pageTurnDirection' | 'textDirection' | 'writingMode'
    >
  >
): ResolvedReaderConfiguration {
  const legacy = settings.readingStyle ?? 'vertical';

  let layoutMode: ReaderLayoutMode = settings.readerLayoutMode ?? (
    legacy === 'infinite-scroll'
      ? 'infinite-scroll'
      : legacy === 'ltr' || legacy === 'rtl'
        ? 'paginated'
        : 'vertical'
  );

  let pageTurnDirection: PageTurnDirection = settings.pageTurnDirection ?? (
    legacy === 'rtl'
      ? 'rtl'
      : legacy === 'bottom-to-top'
        ? 'bottom-to-top'
        : 'ltr'
  );

  // Respect explicit paginated selection even if combined with bottom-to-top page-turn direction
  if (settings.readerLayoutMode === 'paginated') {
    layoutMode = 'paginated';
  }
  if (settings.pageTurnDirection) {
    pageTurnDirection = settings.pageTurnDirection;
  }

  return {
    layoutMode,
    pageTurnDirection,
    textDirection: settings.textDirection ?? 'auto',
    writingMode: settings.writingMode ?? 'horizontal-tb',
  };
}

export function deriveLegacyReadingStyle(
  layoutMode: ReaderLayoutMode,
  pageTurnDirection: PageTurnDirection
): ReadingFlowStyle {
  if (layoutMode === 'paginated') {
    if (pageTurnDirection === 'rtl') return 'rtl';
    if (pageTurnDirection === 'bottom-to-top') return 'bottom-to-top';
    return 'ltr';
  }
  if (layoutMode === 'infinite-scroll') {
    return 'infinite-scroll';
  }
  return pageTurnDirection === 'bottom-to-top' ? 'bottom-to-top' : 'vertical';
}

export function resolveEffectiveTextDirection(
  preference: TextDirectionPreference,
  language?: LanguageCode
): 'ltr' | 'rtl' {
  if (preference === 'rtl') return 'rtl';
  if (preference === 'ltr') return 'ltr';
  if (language && RTL_LANGUAGE_CODES.has(language)) {
    return 'rtl';
  }
  return 'ltr';
}

export function isPaginatedReadingStyle(
  style: ReadingFlowStyle,
  explicitLayoutMode?: ReaderLayoutMode
): boolean {
  if (explicitLayoutMode) {
    return explicitLayoutMode === 'paginated';
  }
  return style === 'ltr' || style === 'rtl';
}

export function getAutoScrollDirectionMultiplier(style: ReadingFlowStyle): 1 | -1 {
  return style === 'bottom-to-top' ? -1 : 1;
}

export function paginateParagraphs<T extends Pick<Paragraph, 'index'>>(
  paragraphs: T[],
  paragraphsPerPage = 3
): T[][] {
  if (paragraphs.length === 0) return [];
  const size = Math.max(1, Math.floor(paragraphsPerPage));
  const pages: T[][] = [];
  for (let i = 0; i < paragraphs.length; i += size) {
    pages.push(paragraphs.slice(i, i + size));
  }
  return pages;
}

export interface ViewportPaginationMetrics {
  viewportWidth: number;
  viewportHeight: number;
  fontSize: number;
  lineHeight: number;
  paragraphSpacing: ParagraphSpacing;
  displayMode: TranslationDisplayMode;
  compareColumnFactor?: number;
  letterSpacingEm?: number;
  wordSpacingEm?: number;
  wideFontFactor?: number;
}

const SPACING_PX: Record<ParagraphSpacing, number> = {
  compact: 12,
  comfortable: 24,
  relaxed: 40,
};

/**
 * Viewport-aware pagination preserving logical paragraph order (never reverses paragraphs).
 * Estimates rendered height of each paragraph for current fontSize, lineHeight, spacing,
 * displayMode, accessibility typography, and container dimensions so pages stay balanced
 * on phone and desktop viewports.
 */
export function paginateParagraphsByViewport<T extends Pick<Paragraph, 'index' | 'text'>>(
  paragraphs: T[],
  metrics: ViewportPaginationMetrics
): T[][] {
  if (paragraphs.length === 0) return [];

  const usableHeight = Math.max(220, metrics.viewportHeight - 190);
  const effectiveWidth =
    metrics.displayMode === 'side-by-side' && metrics.viewportWidth >= 768
      ? Math.max(240, (metrics.viewportWidth - 88) / 2)
      : Math.max(260, metrics.viewportWidth - 48);

  const spacingMultiplier =
    1 +
    Math.max(0, metrics.letterSpacingEm ?? 0) * 1.45 +
    Math.max(0, metrics.wordSpacingEm ?? 0) * 0.4;
  const fontWidthFactor = Math.max(0.95, metrics.wideFontFactor ?? 1);
  const avgCharPx = Math.max(7.5, metrics.fontSize * 0.56 * spacingMultiplier * fontWidthFactor);
  const charsPerLine = Math.max(16, Math.floor(effectiveWidth / avgCharPx));
  const linePx = Math.max(18, metrics.fontSize * metrics.lineHeight);
  const gapPx = SPACING_PX[metrics.paragraphSpacing] ?? 24;
  const dualRowMultiplier =
    metrics.displayMode === 'original-above' || metrics.displayMode === 'translation-above'
      ? 1.72
      : metrics.displayMode === 'side-by-side' && metrics.viewportWidth < 768
        ? 2.05
        : 1;

  const pages: T[][] = [];
  let currentPage: T[] = [];
  let accumulatedHeight = 0;

  for (const para of paragraphs) {
    const cleanLen = Math.max(24, para.text.trim().length);
    // Estimate CJK characters slightly wider per glyph
    const cjkMatches = para.text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)?.length ?? 0;
    const effectiveChars = cleanLen + cjkMatches * 0.7;
    const estLines = Math.max(1, Math.ceil(effectiveChars / charsPerLine));
    const estParaHeight = Math.round(estLines * linePx * dualRowMultiplier + gapPx + 18);

    if (currentPage.length > 0 && accumulatedHeight + estParaHeight > usableHeight) {
      pages.push(currentPage);
      currentPage = [para];
      accumulatedHeight = estParaHeight;
    } else {
      currentPage.push(para);
      accumulatedHeight += estParaHeight;
    }
  }

  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  return pages;
}

export function findPageIndexForParagraph<T extends Pick<Paragraph, 'index'>>(
  pages: T[][],
  paragraphIndex: number
): number {
  if (pages.length === 0) return 0;
  const found = pages.findIndex((page) =>
    page.some((item) => item.index === paragraphIndex)
  );
  if (found >= 0) return found;
  if (paragraphIndex < 0) return 0;
  return pages.length - 1;
}

export function resolveSpreadNavigationAction(params: {
  style: ReadingFlowStyle | PageTurnDirection;
  visualSide: 'left' | 'right';
}): 'prev-page' | 'next-page' {
  if (params.style === 'rtl') {
    return params.visualSide === 'left' ? 'next-page' : 'prev-page';
  }
  return params.visualSide === 'right' ? 'next-page' : 'prev-page';
}

export interface SwipeGestureInput {
  direction: PageTurnDirection;
  deltaX: number;
  deltaY: number;
  isTextSelected?: boolean;
  startedOnInteractiveControl?: boolean;
  narrationZonesActive?: boolean;
  thresholdPx?: number;
}

/**
 * Full-reading-surface swipe resolver (works across center of reading surface as well as edges).
 * - LTR: swipe left (deltaX < 0) => next-page, swipe right (deltaX > 0) => prev-page
 * - RTL: swipe right (deltaX > 0) => next-page, swipe left (deltaX < 0) => prev-page
 * - bottom-to-top: swipe up (deltaY < 0) => next-page, swipe down (deltaY > 0) => prev-page
 */
export function resolveSwipePageAction(
  input: SwipeGestureInput
): 'next-page' | 'prev-page' | null {
  if (
    input.isTextSelected ||
    input.startedOnInteractiveControl ||
    input.narrationZonesActive
  ) {
    return null;
  }

  const minDistance = input.thresholdPx ?? 42;
  const absX = Math.abs(input.deltaX);
  const absY = Math.abs(input.deltaY);

  if (input.direction === 'bottom-to-top') {
    if (absY < minDistance || absY <= absX * 1.15) return null;
    return input.deltaY < 0 ? 'next-page' : 'prev-page';
  }

  if (absX < minDistance || absX <= absY * 1.15) return null;

  if (input.direction === 'rtl') {
    return input.deltaX > 0 ? 'next-page' : 'prev-page';
  }

  return input.deltaX < 0 ? 'next-page' : 'prev-page';
}
