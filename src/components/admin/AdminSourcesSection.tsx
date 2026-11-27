import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  Rss,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  BOOK_CATEGORIES,
  LANGUAGE_LABELS,
  type BookCategory,
  type GlobalSourceRecord,
  type LanguageCode,
  type RssCheckLogEntry,
  type RssReviewQueueItem,
  type SourcePermissionMode,
  type SourcePermissionStatus,
} from '../../../shared/types';
import { api } from '../../services/api';
import { ConfirmActionModal } from './ConfirmActionModal';

interface AdminSourcesSectionProps {
  sources: GlobalSourceRecord[];
  rssLogs: RssCheckLogEntry[];
  reviewQueue: RssReviewQueueItem[];
  canManageSources: boolean;
  canManageRss: boolean;
  onSourcesUpdated: (sources: GlobalSourceRecord[]) => void;
  onRssUpdated: (state: {
    sources: GlobalSourceRecord[];
    logs: RssCheckLogEntry[];
    reviewQueue: RssReviewQueueItem[];
  }) => void;
  onFlash: (message: string) => void;
  onError: (message: string) => void;
}

const PERMISSION_MODE_LABELS: Record<SourcePermissionMode, string> = {
  'catalog-only': 'A. Catalog Only (Metadata & Outbound Link)',
  'authorized-updates': 'B. Authorized Updates (RSS/API Feed Check)',
  'licensed-translation': 'C. Licensed Translation (Full Chapter Ingestion)',
};

export function AdminSourcesSection({
  sources,
  rssLogs,
  reviewQueue,
  canManageSources,
  canManageRss,
  onSourcesUpdated,
  onRssUpdated,
  onFlash,
  onError,
}: AdminSourcesSectionProps) {
  const [subTab, setSubTab] = useState<'directory' | 'rss'>('directory');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Source form fields
  const [name, setName] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [continentRegion, setContinentRegion] = useState('East Asia');
  const [country, setCountry] = useState('Japan');
  const [language, setLanguage] = useState<LanguageCode>('ja');
  const [writingSystem, setWritingSystem] = useState('Kanji / Kana');
  const [category, setCategory] = useState<BookCategory>('Historical & Philosophy');
  const [feedOrApiUrl, setFeedOrApiUrl] = useState('');
  const [sourceType, setSourceType] = useState<GlobalSourceRecord['sourceType']>('rss');
  const [rightsHolder, setRightsHolder] = useState('');
  const [licenseReference, setLicenseReference] = useState('');
  const [permissionMode, setPermissionMode] = useState<SourcePermissionMode>('catalog-only');
  const [permissionStatus, setPermissionStatus] = useState<SourcePermissionStatus>('pending-review');
  const [pollIntervalMinutes, setPollIntervalMinutes] = useState(360);
  const [isEnabled, setIsEnabled] = useState(true);
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<GlobalSourceRecord | null>(null);

  const regions = useMemo(
    () => Array.from(new Set(sources.map((s) => s.continentRegion))).sort(),
    [sources]
  );

  const filteredSources = useMemo(
    () =>
      sources.filter((s) => regionFilter === 'all' || s.continentRegion === regionFilter),
    [sources, regionFilter]
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCanonicalUrl('');
    setContinentRegion('East Asia');
    setCountry('Japan');
    setLanguage('ja');
    setWritingSystem('Kanji / Kana');
    setCategory('Historical & Philosophy');
    setFeedOrApiUrl('');
    setSourceType('rss');
    setRightsHolder('');
    setLicenseReference('');
    setPermissionMode('catalog-only');
    setPermissionStatus('pending-review');
    setPollIntervalMinutes(360);
    setIsEnabled(true);
    setDescription('');
    setNotes('');
  };

  const loadForEdit = (src: GlobalSourceRecord) => {
    setEditingId(src.id);
    setName(src.name);
    setCanonicalUrl(src.canonicalUrl);
    setContinentRegion(src.continentRegion);
    setCountry(src.country);
    setLanguage(src.language);
    setWritingSystem(src.writingSystem);
    setCategory(src.category);
    setFeedOrApiUrl(src.feedOrApiUrl);
    setSourceType(src.sourceType);
    setRightsHolder(src.rightsHolder);
    setLicenseReference(src.licenseReference);
    setPermissionMode(src.permissionMode);
    setPermissionStatus(src.permissionStatus);
    setPollIntervalMinutes(src.pollIntervalMinutes);
    setIsEnabled(src.isEnabled);
    setDescription(src.description);
    setNotes(src.notes);
    setShowForm(true);
  };

  const handleSaveSource = async () => {
    if (!name.trim() || !canonicalUrl.trim() || !rightsHolder.trim()) {
      onError('Source name, canonical URL, and rights holder are required.');
      return;
    }
    setBusyId('save-source');
    onError('');
    try {
      const permittedOperations =
        permissionMode === 'licensed-translation'
          ? ['metadata', 'rss-monitor', 'chapter-translation']
          : permissionMode === 'authorized-updates'
            ? ['metadata', 'rss-monitor']
            : ['metadata', 'outbound-link'];

      const res = await api.saveAdminGlobalSource({
        id: editingId ?? undefined,
        name: name.trim(),
        canonicalUrl: canonicalUrl.trim(),
        continentRegion: continentRegion.trim(),
        country: country.trim(),
        language,
        writingSystem: writingSystem.trim(),
        category,
        feedOrApiUrl: feedOrApiUrl.trim(),
        sourceType,
        rightsHolder: rightsHolder.trim(),
        licenseReference: licenseReference.trim(),
        permissionMode,
        permissionStatus,
        permittedOperations,
        pollIntervalMinutes,
        updateFrequencyMinutes: pollIntervalMinutes,
        isEnabled,
        description: description.trim(),
        notes: notes.trim(),
      });
      onSourcesUpdated(res.sources);
      onFlash(editingId ? `Updated source "${name.trim()}".` : `Added source "${name.trim()}".`);
      resetForm();
      setShowForm(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save global source.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSource = async () => {
    if (!confirmDelete) return;
    setBusyId(`del-${confirmDelete.id}`);
    onError('');
    try {
      const res = await api.deleteAdminGlobalSource(confirmDelete.id);
      onSourcesUpdated(res.sources);
      onFlash(`Removed "${confirmDelete.name}" from source directory.`);
      setConfirmDelete(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove source.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePollNow = async (sourceId: string) => {
    setBusyId(`poll-${sourceId}`);
    onError('');
    try {
      const res = await api.pollRssSourceNow(sourceId);
      onRssUpdated({
        sources: res.sources,
        logs: res.logs,
        reviewQueue: res.reviewQueue,
      });
      onFlash(
        res.log.ok
          ? `Polled "${res.log.sourceName}": ${res.newItemsCount} new item(s) detected.`
          : `Poll recorded issue for "${res.log.sourceName}": ${res.log.errorMessage || 'Check logs'}`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to poll feed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewQueueItem = async (
    itemId: string,
    decision: 'dismiss' | 'queue-for-translation'
  ) => {
    setBusyId(`item-${itemId}`);
    onError('');
    try {
      const res = await api.reviewRssQueueItem(itemId, decision);
      onRssUpdated({
        sources: res.sources,
        logs: res.logs,
        reviewQueue: res.reviewQueue,
      });
      onFlash(
        decision === 'queue-for-translation'
          ? `Submitted "${res.item.title}" to the translation queue.`
          : `Dismissed "${res.item.title}".`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to review detected item.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingQueueItems = reviewQueue.filter((i) => i.status === 'pending');

  return (
    <div className="space-y-5" data-testid="admin-section-sources">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Global sources and RSS tabs"
          className="inline-flex rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'directory'}
            onClick={() => setSubTab('directory')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              subTab === 'directory'
                ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Global Source Directory ({sources.length})</span>
          </button>
          {canManageRss && (
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'rss'}
              onClick={() => setSubTab('rss')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                subTab === 'rss'
                  ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                  : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
              }`}
            >
              <Rss className="h-3.5 w-3.5" aria-hidden="true" />
              <span>RSS Monitor &amp; Review ({pendingQueueItems.length} pending)</span>
            </button>
          )}
        </div>

        {subTab === 'directory' && canManageSources && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showForm ? 'Close Editor' : 'Add Global Source'}</span>
          </button>
        )}
      </div>

      {/* Legal Rights Compliance Notice */}
      <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-3 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] mt-0.5" aria-hidden="true" />
        <span>
          Copyright &amp; Licensing Boundary: A public RSS feed does not authorize chapter reproduction. Full chapter ingestion into the translation queue is strictly enforced backend-side for <strong>Licensed Translation</strong> sources with verified status and written license documentation.
        </span>
      </div>

      {subTab === 'directory' && (
        <div className="space-y-5">
          {showForm && canManageSources && (
            <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
              <h2 className="font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                {editingId ? 'Edit Global Source Record' : 'Register Global Literary Source'}
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label htmlFor="src-name" className="block text-[11px] font-medium text-[#57534E]">
                    Source Name *
                  </label>
                  <input
                    id="src-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Aozora Bunko Archive"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="src-url" className="block text-[11px] font-medium text-[#57534E]">
                    Canonical Website URL *
                  </label>
                  <input
                    id="src-url"
                    type="url"
                    value={canonicalUrl}
                    onChange={(e) => setCanonicalUrl(e.target.value)}
                    placeholder="https://example.org"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="src-feed" className="block text-[11px] font-medium text-[#57534E]">
                    RSS Feed or Authorized API URL
                  </label>
                  <input
                    id="src-feed"
                    type="url"
                    value={feedOrApiUrl}
                    onChange={(e) => setFeedOrApiUrl(e.target.value)}
                    placeholder="https://example.org/feed.rss"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="src-region" className="block text-[11px] font-medium text-[#57534E]">
                    Continent / Region
                  </label>
                  <input
                    id="src-region"
                    type="text"
                    value={continentRegion}
                    onChange={(e) => setContinentRegion(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="src-country" className="block text-[11px] font-medium text-[#57534E]">
                    Country
                  </label>
                  <input
                    id="src-country"
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="src-lang" className="block text-[11px] font-medium text-[#57534E]">
                    Language &amp; Writing System
                  </label>
                  <div className="mt-1 flex gap-2">
                    <select
                      id="src-lang"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                      className="flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-2 text-xs"
                    >
                      {Object.entries(LANGUAGE_LABELS).map(([c, l]) => (
                        <option key={c} value={c}>
                          {l}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      aria-label="Writing system"
                      value={writingSystem}
                      onChange={(e) => setWritingSystem(e.target.value)}
                      placeholder="Script"
                      className="w-28 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="src-cat" className="block text-[11px] font-medium text-[#57534E]">
                    Content Category
                  </label>
                  <select
                    id="src-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as BookCategory)}
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
                  >
                    {BOOK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="src-type" className="block text-[11px] font-medium text-[#57534E]">
                    Source Type &amp; Poll Interval (min)
                  </label>
                  <div className="mt-1 flex gap-2">
                    <select
                      id="src-type"
                      value={sourceType}
                      onChange={(e) => setSourceType(e.target.value as GlobalSourceRecord['sourceType'])}
                      className="flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-2 text-xs"
                    >
                      <option value="rss">RSS 2.0</option>
                      <option value="atom">Atom</option>
                      <option value="api">Authorized API</option>
                      <option value="catalog-web">Catalog Web</option>
                    </select>
                    <input
                      type="number"
                      min={30}
                      max={10080}
                      aria-label="Poll interval minutes"
                      value={pollIntervalMinutes}
                      onChange={(e) => setPollIntervalMinutes(Number(e.target.value) || 240)}
                      className="w-24 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-2 font-code text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="src-rights" className="block text-[11px] font-medium text-[#57534E]">
                    Rights Holder *
                  </label>
                  <input
                    id="src-rights"
                    type="text"
                    value={rightsHolder}
                    onChange={(e) => setRightsHolder(e.target.value)}
                    placeholder="Publisher or Public Domain Registry"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="src-mode" className="block text-[11px] font-medium text-[#57534E]">
                    Permission Mode
                  </label>
                  <select
                    id="src-mode"
                    value={permissionMode}
                    onChange={(e) => setPermissionMode(e.target.value as SourcePermissionMode)}
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
                  >
                    {Object.entries(PERMISSION_MODE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="src-status" className="block text-[11px] font-medium text-[#57534E]">
                    Permission Status
                  </label>
                  <select
                    id="src-status"
                    value={permissionStatus}
                    onChange={(e) => setPermissionStatus(e.target.value as SourcePermissionStatus)}
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
                  >
                    <option value="pending-review">Pending Review</option>
                    <option value="authorized">Authorized</option>
                    <option value="restricted">Restricted</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor="src-license" className="block text-[11px] font-medium text-[#57534E]">
                    Written License / Authorization Reference
                  </label>
                  <input
                    id="src-license"
                    type="text"
                    value={licenseReference}
                    onChange={(e) => setLicenseReference(e.target.value)}
                    placeholder="Required for Authorized Updates or Licensed Translation (e.g., Agreement #2026-04 / PD-US)"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="src-desc" className="block text-[11px] font-medium text-[#57534E]">
                    Reader Directory Description
                  </label>
                  <input
                    id="src-desc"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short public description visible in Reader Sources browser"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="src-notes" className="block text-[11px] font-medium text-[#57534E]">
                    Internal Admin Notes
                  </label>
                  <input
                    id="src-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Stripped from public Reader endpoint"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => setIsEnabled(e.target.checked)}
                  />
                  <span>Enable source polling &amp; visibility</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setShowForm(false);
                    }}
                    className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3.5 py-2 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busyId === 'save-source'}
                    onClick={() => void handleSaveSource()}
                    className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
                  >
                    {busyId === 'save-source' ? 'Saving...' : editingId ? 'Update Source' : 'Save Source'}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Filter by region */}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="src-region-filter" className="text-xs font-medium text-[#57534E]">
              Region:
            </label>
            <select
              id="src-region-filter"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Regions ({sources.length})</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {filteredSources.map((src) => (
              <article
                key={src.id}
                className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#57534E] dark:text-[#A19E95]">
                      <span>{src.continentRegion}</span>
                      <span aria-hidden="true">·</span>
                      <span>{src.country}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {LANGUAGE_LABELS[src.language]} ({src.writingSystem})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-code uppercase">{src.sourceType}</span>
                    </div>
                    <h3 className="mt-1 font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      {src.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#A19E95]">
                      {src.description || src.canonicalUrl}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canManageRss && src.feedOrApiUrl && (
                      <button
                        type="button"
                        disabled={busyId === `poll-${src.id}`}
                        onClick={() => void handlePollNow(src.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 text-xs font-medium hover:border-[#1E3A8A] cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{busyId === `poll-${src.id}` ? 'Polling...' : 'Poll Now'}</span>
                      </button>
                    )}
                    {canManageSources && (
                      <>
                        <button
                          type="button"
                          onClick={() => loadForEdit(src)}
                          className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(src)}
                          aria-label={`Remove ${src.name}`}
                          className="rounded-lg border border-red-200 dark:border-red-900/50 px-2.5 py-1.5 text-xs text-red-700 dark:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 rounded-lg bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3 text-[11px] sm:grid-cols-3">
                  <div>
                    <span className="text-[#78716C]">Mode &amp; Status: </span>
                    <span className="font-medium">
                      {src.permissionMode} ({src.permissionStatus})
                    </span>
                  </div>
                  <div>
                    <span className="text-[#78716C]">Rights: </span>
                    <span className="font-medium">{src.rightsHolder}</span>
                  </div>
                  <div className="font-code tabular-nums">
                    <span className="text-[#78716C]">Health: </span>
                    <span>
                      {src.healthStatus} · {src.avgResponseMs}ms · {src.successRatePct}%
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {subTab === 'rss' && canManageRss && (
        <div className="space-y-5">
          {/* Source Poll Controls & Metrics */}
          <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              Feed Health &amp; Scheduled Polling
            </h2>
            <div className="md:hidden space-y-2.5">
              {sources.map((src) => (
                <div
                  key={`mob-${src.id}`}
                  className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium truncate text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                        {src.name}
                      </p>
                      <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        {src.permissionMode} · every {src.pollIntervalMinutes}m
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!src.feedOrApiUrl || busyId === `poll-${src.id}`}
                      onClick={() => void handlePollNow(src.id)}
                      className="min-h-[38px] shrink-0 rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-1 text-[11px] font-medium disabled:opacity-45 cursor-pointer"
                    >
                      {busyId === `poll-${src.id}` ? 'Polling...' : 'Poll Now'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-3 font-code text-[11px] tabular-nums text-[#57534E] dark:text-[#A19E95]">
                    <span>Success: {src.successRatePct}%</span>
                    <span>Latency: {src.avgResponseMs}ms</span>
                    <span>Retries: {src.retryCount}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DFD3] dark:border-[#2D3139] text-[11px] text-[#78716C]">
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Permission Mode</th>
                    <th className="py-2 pr-3">Interval</th>
                    <th className="py-2 pr-3">Success %</th>
                    <th className="py-2 pr-3">Latency</th>
                    <th className="py-2 pr-3">Retries</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]/60 dark:divide-[#2D3139]">
                  {sources.map((src) => (
                    <tr key={src.id}>
                      <td className="py-2.5 pr-3 font-medium">{src.name}</td>
                      <td className="py-2.5 pr-3 text-[#57534E] dark:text-[#A19E95]">
                        {src.permissionMode}
                      </td>
                      <td className="py-2.5 pr-3 font-code tabular-nums">
                        {src.pollIntervalMinutes}m
                      </td>
                      <td className="py-2.5 pr-3 font-code tabular-nums">
                        {src.successRatePct}%
                      </td>
                      <td className="py-2.5 pr-3 font-code tabular-nums">{src.avgResponseMs}ms</td>
                      <td className="py-2.5 pr-3 font-code tabular-nums">{src.retryCount}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          disabled={!src.feedOrApiUrl || busyId === `poll-${src.id}`}
                          onClick={() => void handlePollNow(src.id)}
                          className="rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1 text-[11px] font-medium disabled:opacity-45 cursor-pointer"
                        >
                          {busyId === `poll-${src.id}` ? 'Polling...' : 'Poll Now'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Detected Feed Items Review Queue */}
          <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              Detected Feed Updates Review Queue ({reviewQueue.length})
            </h2>

            {reviewQueue.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#57534E] dark:text-[#A19E95]">
                No RSS items detected yet. Use Poll Now on an authorized feed to check for updates.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {reviewQueue.map((item) => {
                  const canQueue = item.permissionMode === 'licensed-translation';
                  return (
                    <div
                      key={item.id}
                      className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 flex flex-wrap items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] text-[#78716C]">
                          {item.sourceName} · {item.permissionMode} ·{' '}
                          <span className="uppercase">{item.status}</span>
                        </p>
                        <p className="mt-0.5 font-medium text-xs text-[#1C1917] dark:text-[#ECEAE4]">
                          {item.title}
                        </p>
                        {item.summary && (
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[#57534E] dark:text-[#A19E95]">
                            {item.summary}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {item.link && (
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2 py-1 text-[11px]"
                          >
                            <span>Source</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                        {item.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={!canQueue || busyId === `item-${item.id}`}
                              title={
                                canQueue
                                  ? 'Create translation queue entry'
                                  : 'Blocked: source is not licensed-translation'
                              }
                              onClick={() => void handleReviewQueueItem(item.id, 'queue-for-translation')}
                              className="inline-flex items-center gap-1 rounded bg-[#1E3A8A] dark:bg-[#2563EB] px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              <span>Queue Translation</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === `item-${item.id}`}
                              onClick={() => void handleReviewQueueItem(item.id, 'dismiss')}
                              className="rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1 text-[11px] cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Check History Log */}
          <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-3">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recent Poll Execution History ({rssLogs.length})</span>
            </h2>
            {rssLogs.length === 0 ? (
              <p className="py-4 text-xs text-[#78716C]">No feed checks executed in this session.</p>
            ) : (
              <ul className="divide-y divide-[#E5DFD3]/60 dark:divide-[#2D3139] max-h-60 overflow-y-auto text-xs">
                {rssLogs.map((log) => (
                  <li key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{log.sourceName}</strong> ·{' '}
                      <span className={log.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>
                        {log.ok ? 'OK' : `Failed: ${log.errorMessage || 'Error'}`}
                      </span>{' '}
                      · +{log.newCount} new / {log.duplicateCount} dup
                    </span>
                    <span className="font-code text-[11px] text-[#78716C] tabular-nums">
                      {log.responseMs}ms · {new Date(log.checkedAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmDelete)}
        title="Remove Global Source"
        description={`Remove "${confirmDelete?.name}" from the Global Source Directory and RSS monitor?`}
        confirmLabel="Remove Source"
        busy={Boolean(confirmDelete && busyId === `del-${confirmDelete.id}`)}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleDeleteSource()}
      />
    </div>
  );
}
