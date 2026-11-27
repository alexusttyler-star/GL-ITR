import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Globe, Search, ShieldCheck, X } from 'lucide-react';
import { LANGUAGE_LABELS, type PublicGlobalSource } from '../../shared/types';
import { api } from '../services/api';

interface GlobalSourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GlobalSourcesModal({ isOpen, onClose }: GlobalSourcesModalProps) {
  const [sources, setSources] = useState<PublicGlobalSource[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    void api
      .getPublicGlobalSources()
      .then((res) => setSources(res.sources))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load sources.'))
      .finally(() => setLoading(false));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const regions = useMemo(
    () => Array.from(new Set(sources.map((s) => s.continentRegion))).sort(),
    [sources]
  );

  const languages = useMemo(
    () => Array.from(new Set(sources.map((s) => s.language))).sort(),
    [sources]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sources.filter((s) => {
      if (regionFilter !== 'all' && s.continentRegion !== regionFilter) return false;
      if (languageFilter !== 'all' && s.language !== languageFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.country.toLowerCase().includes(q) ||
        s.continentRegion.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [sources, regionFilter, languageFilter, query]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-sources-modal-title"
      data-testid="global-sources-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#D6CEBE] sepia:bg-[#D5C3A1] dark:bg-[#3A3F4B] sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <Globe
              className="h-5 w-5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
              aria-hidden="true"
            />
            <div>
              <h2
                id="global-sources-modal-title"
                className="font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
              >
                Global Literary Source Directory
              </h2>
              <p className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Verified public-domain archives and publisher catalog links by region &amp; language.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global sources directory"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-lg p-1.5 text-[#57534E] sepia:text-[#786552] hover:bg-[#F3EFE8] sepia:hover:bg-[#EADFC6] dark:text-[#A19E95] dark:hover:bg-[#22252B] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 gap-2.5 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-5 py-3 sm:grid-cols-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-3 sm:top-2.5 h-3.5 w-3.5 text-[#78716C]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search sources"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, country, region..."
              className="min-h-[40px] sm:min-h-0 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            aria-label="Filter sources by region"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="min-h-[40px] sm:min-h-0 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Regions</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter sources by language"
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className="min-h-[40px] sm:min-h-0 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Languages</option>
            {languages.map((lang) => (
              <option key={lang} value={lang}>
                {LANGUAGE_LABELS[lang] || lang}
              </option>
            ))}
          </select>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <p className="py-10 text-center text-xs text-[#57534E]">Loading directory...</p>
          ) : error ? (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {error}
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#57534E]">
              No global sources matched your selected filters.
            </p>
          ) : (
            filtered.map((src) => (
              <article
                key={src.id}
                className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      {src.continentRegion} · {src.country} ·{' '}
                      {LANGUAGE_LABELS[src.language] || src.language} ({src.writingSystem})
                    </p>
                    <h3 className="mt-0.5 font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      {src.name}
                    </h3>
                    <p className="mt-1 text-xs text-[#57534E] dark:text-[#A19E95]">
                      {src.description}
                    </p>
                  </div>

                  <a
                    href={src.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white shrink-0 hover:opacity-90"
                  >
                    <span>Visit Source</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#57534E] dark:text-[#A19E95]">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span>
                      {src.supportsInAppTranslation
                        ? 'Licensed / Public Domain Translation Eligible'
                        : 'Catalog Referral Only — Read at Original Publisher'}
                    </span>
                  </span>
                  <span className="font-code tabular-nums">
                    Health: {src.healthStatus} · {src.avgResponseMs}ms · {src.successRatePct}%
                  </span>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
