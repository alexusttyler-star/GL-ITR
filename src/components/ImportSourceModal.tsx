import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookCheck,
  Globe,
  ImagePlus,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  BOOK_CATEGORIES,
  BOOK_REGIONS,
  LANGUAGE_LABELS,
  WORK_FORMATS,
  WORK_FORMAT_LABELS,
  type BookCategory,
  type BookRegion,
  type BookSummary,
  type LanguageCode,
  type NovelRequest,
  type WorkFormat,
} from '../../shared/types';
import { COVER_PRESETS } from '../constants/coverPresets';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { CoverArtFrame } from './CoverArtFrame';

export type SourceModalMode = 'import' | 'request';

interface ImportSourceModalProps {
  isOpen: boolean;
  initialMode?: SourceModalMode;
  onClose: () => void;
  onImported?: (book: BookSummary) => void;
  onRequestSubmitted?: (result: { request: NovelRequest; requests: NovelRequest[] }) => void;
  onOpenAuth?: () => void;
}

async function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const maxWidth = 480;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ImportSourceModal({
  isOpen,
  onClose,
  onRequestSubmitted,
  onOpenAuth,
}: ImportSourceModalProps) {
  const { user } = useAuth();

  // Unified submission metadata & source content
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [extractedSourceUrl, setExtractedSourceUrl] = useState<string | null>(null);
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [urlFetchNotice, setUrlFetchNotice] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [summary, setSummary] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState<LanguageCode>('zh');
  const [workFormat, setWorkFormat] = useState<WorkFormat>('webnovel');
  const [category, setCategory] = useState<BookCategory>('Mystery & Archive');
  const [region, setRegion] = useState<BookRegion>('East Asia');

  const [sampleChapterTitle, setSampleChapterTitle] = useState('Chapter 1');
  const [rawText, setRawText] = useState('');
  const [coverArtUrl, setCoverArtUrl] = useState(COVER_PRESETS[0].token);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawText(text);
      setExtractedSourceUrl(null);
      setUrlFetchNotice(null);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(txt|md)$/i, ''));
      }
      setError(null);
    } catch {
      setError('Could not read the selected file.');
    }
  };

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const resized = await resizeImageFileToDataUrl(file);
      setCoverArtUrl(resized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load cover art image.');
    }
  };

  const handleFetchWebsite = async () => {
    const trimmed = websiteUrl.trim();
    if (!trimmed) {
      setError('Enter a website URL to fetch and extract readable text.');
      return;
    }

    setFetchingUrl(true);
    setError(null);
    setUrlFetchNotice(null);
    try {
      const extracted = await api.fetchWebSource(trimmed);
      setRawText(extracted.rawText);
      setExtractedSourceUrl(extracted.sourceUrl);
      setWebsiteUrl(extracted.sourceUrl);
      if (extracted.title && !title.trim()) setTitle(extracted.title);
      if (extracted.author && !author.trim()) setAuthor(extracted.author);
      if (extracted.detectedLanguage) setSourceLanguage(extracted.detectedLanguage);
      if (!summary.trim()) {
        setSummary(`Source linked from ${extracted.sourceUrl}`);
      }
      setUrlFetchNotice(
        `Extracted ${extracted.paragraphCount} readable paragraph${
          extracted.paragraphCount === 1 ? '' : 's'
        } from ${new URL(extracted.sourceUrl).hostname}. Ready to submit below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch website content.');
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleSubmitNovel = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a novel name or title.');
      return;
    }
    if (!author.trim() || !summary.trim()) {
      setError('Author and novel summary are required to submit a novel for translation.');
      return;
    }

    const effectiveSourceUrl = (extractedSourceUrl || websiteUrl.trim()) || undefined;

    setSubmitting(true);
    setError(null);
    try {
      const submittedRequestResult = await api.submitNovelRequest({
        title: title.trim(),
        author: author.trim(),
        summary: summary.trim(),
        coverArtUrl: coverArtUrl.trim() || COVER_PRESETS[0].token,
        sourceLanguage,
        workFormat,
        category,
        region,
        ...(effectiveSourceUrl ? { sourceUrl: effectiveSourceUrl } : {}),
        sampleChapterTitle: sampleChapterTitle.trim() || 'Chapter 1',
        sampleRawText: rawText.trim() || undefined,
      });

      setTitle('');
      setAuthor('');
      setSummary('');
      setRawText('');
      setWebsiteUrl('');
      setExtractedSourceUrl(null);
      setUrlFetchNotice(null);

      onRequestSubmitted?.(submittedRequestResult);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Novel submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      data-testid="import-source-modal"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 shadow-2xl"
      >
        <div
          className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D6CEBE] sepia:bg-[#D5C3A1] dark:bg-[#3A3F4B] sm:hidden"
          aria-hidden="true"
        />
        <div className="flex items-start justify-between gap-3 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] pb-3.5">
          <div className="min-w-0 flex-1">
            <h2
              id="import-modal-title"
              className="font-reading text-lg sm:text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]"
            >
              Submit Novel for Translation
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
              Link a website URL, upload a file, or paste a sample chapter to request translation and vote in the community queue.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-lg p-2 text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] hover:bg-[#F3EFE8] sepia:hover:bg-[#EADFC6] dark:hover:bg-[#1C1F28] hover:text-[#1C1917] dark:hover:text-[#F1F3F5] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmitNovel(e)}
          className="mt-4 space-y-4"
          data-testid="unified-source-submit-form"
        >
          {/* Automatic Library Addition Notice */}
          <div
            data-testid="submit-auto-library-notice"
            className="flex items-start gap-2.5 rounded-xl border border-[#1E3A8A]/25 sepia:border-[#78350F]/30 dark:border-[#3B82F6]/30 bg-[#1E3A8A]/6 sepia:bg-[#78350F]/8 dark:bg-[#3B82F6]/10 px-3.5 py-2.5 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB]"
          >
            <BookCheck
              className="h-4 w-4 mt-0.5 shrink-0 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]"
              aria-hidden="true"
            />
            <span>
              <strong>Automatic Library Delivery:</strong> Submitted novels are reviewed and translated for the public catalog. Once publicly available, a copy is automatically added to your Library.
            </span>
          </div>

          {!user && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D6CEBE] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-3.5 py-2.5 text-xs">
              <span className="text-[#57534E] dark:text-[#9CA3AF]">
                Sign in so published requests automatically attach to your Library and release alerts.
              </span>
              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="min-h-[36px] rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-3 py-1.5 font-medium text-white cursor-pointer"
                >
                  Sign In
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Website Link & Fetch Extractor */}
          <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#0B0D11] p-3.5">
            <label
              htmlFor="import-website-url"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]"
            >
              <Globe className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>Website Link / Source URL</span>
            </label>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#9CA3AF]">
              Link the original web novel or chapter URL. Click Fetch &amp; Extract to pull readable title, author, and sample chapter text automatically.
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <input
                id="import-website-url"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleFetchWebsite();
                  }
                }}
                data-testid="import-url-input"
                placeholder="https://example.org/novel/chapter-1"
                className="min-h-[44px] sm:min-h-[38px] min-w-0 flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-3 py-2 text-sm text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
              />
              <button
                type="button"
                disabled={fetchingUrl}
                onClick={() => void handleFetchWebsite()}
                data-testid="import-fetch-url-btn"
                className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-3 py-2 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#1E3A8A]/15 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {fetchingUrl ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <>
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Fetch &amp; Extract</span>
                  </>
                )}
              </button>
            </div>
            {urlFetchNotice && (
              <p
                data-testid="import-url-success"
                className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400"
              >
                {urlFetchNotice}
              </p>
            )}
          </div>

          {/* Core Novel Metadata */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="import-title"
                className="block text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]"
              >
                Novel Name / Title *
              </label>
              <input
                id="import-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Chronicles of the Glass Observatory"
                className="mt-1.5 min-h-[42px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-3 py-2 text-sm text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="import-author"
                className="block text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]"
              >
                Author / Attribution *
              </label>
              <input
                id="import-author"
                type="text"
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Original author name"
                className="mt-1.5 min-h-[42px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-3 py-2 text-sm text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="import-language"
                className="block text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]"
              >
                Source Language
              </label>
              <select
                id="import-language"
                value={sourceLanguage}
                onChange={(e) => setSourceLanguage(e.target.value as LanguageCode)}
                className="mt-1 min-h-[42px] sm:min-h-[36px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#F1F3F5]"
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
                htmlFor="import-work-format"
                className="block text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]"
              >
                Format (Webnovel / Comic)
              </label>
              <select
                id="import-work-format"
                data-testid="import-work-format-select"
                value={workFormat}
                onChange={(e) => setWorkFormat(e.target.value as WorkFormat)}
                className="mt-1 min-h-[42px] sm:min-h-[36px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#F1F3F5]"
              >
                {WORK_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {WORK_FORMAT_LABELS[fmt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="import-category"
                className="block text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]"
              >
                Category / Genre
              </label>
              <select
                id="import-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as BookCategory)}
                className="mt-1 min-h-[42px] sm:min-h-[36px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#F1F3F5]"
              >
                {BOOK_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="import-region"
                className="block text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]"
              >
                Region
              </label>
              <select
                id="import-region"
                value={region}
                onChange={(e) => setRegion(e.target.value as BookRegion)}
                className="mt-1 min-h-[42px] sm:min-h-[36px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#F1F3F5]"
              >
                {BOOK_REGIONS.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="import-summary"
              className="block text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]"
            >
              Summary / Synopsis *
            </label>
            <textarea
              id="import-summary"
              rows={2}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe the premise, setting, and why readers want this work translated..."
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-3 py-2 text-xs sm:text-sm text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
            />
          </div>

          {/* Cover Art Picker */}
          <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#0B0D11] p-3.5 flex flex-col gap-3 sm:flex-row sm:items-start">
            <CoverArtFrame src={coverArtUrl} title={title || 'New Novel'} author={author} size="md" />
            <div className="flex-1 space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]">
                  Cover Art (Preset, Upload, or Image URL)
                </span>
                <label className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2.5 py-1 text-xs font-medium text-[#1C1917] dark:text-[#F1F3F5] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] cursor-pointer shrink-0">
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Cover</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleCoverUpload(e)}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.token}
                    type="button"
                    onClick={() => setCoverArtUrl(preset.token)}
                    className={`overflow-hidden rounded-lg border p-1 text-left transition-colors cursor-pointer ${
                      coverArtUrl === preset.token
                        ? 'border-[#1E3A8A] dark:border-[#60A5FA] ring-2 ring-[#1E3A8A]/30'
                        : 'border-[#E5DFD3] dark:border-[#262A34]'
                    }`}
                  >
                    <img
                      src={preset.src}
                      alt={preset.label}
                      className="aspect-[3/4] w-full rounded object-cover"
                    />
                    <span className="mt-0.5 block truncate text-[10px] text-[#57534E] dark:text-[#9CA3AF]">
                      {preset.label}
                    </span>
                  </button>
                ))}
              </div>

              <input
                type="text"
                aria-label="Cover art URL or preset token"
                value={coverArtUrl}
                onChange={(e) => setCoverArtUrl(e.target.value)}
                placeholder="https://... or choose a preset above"
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-3 py-1.5 text-xs text-[#1C1917] dark:text-[#F1F3F5]"
              />
            </div>
          </div>

          {/* Optional Sample Chapter Input */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="import-raw-text"
                className="text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]"
              >
                Optional Sample Chapter Text (auto-filled when you Fetch URL)
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Sample chapter heading"
                  value={sampleChapterTitle}
                  onChange={(e) => setSampleChapterTitle(e.target.value)}
                  placeholder="Chapter 1"
                  className="w-28 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1 text-xs"
                />
                <label
                  htmlFor="import-file"
                  className="min-h-[36px] inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1 text-xs font-medium text-[#1C1917] dark:text-[#F1F3F5] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Load .txt/.md</span>
                  <input
                    id="import-file"
                    type="file"
                    accept=".txt,.md,text/plain"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <textarea
              id="import-raw-text"
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Chapter 1: Morning Mist\n\nPaste a sample chapter, load a text file, or fetch from a website link above...`}
              className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] p-3 font-reading text-sm leading-relaxed text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E5DFD3] dark:border-[#262A34] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] px-4 py-2 text-xs font-medium text-[#57534E] dark:text-[#9CA3AF] hover:text-[#1C1917] dark:hover:text-[#F1F3F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="import-submit-btn"
              className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Novel to Queue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
