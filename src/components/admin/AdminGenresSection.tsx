import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  FolderPlus,
  GitMerge,
  Globe,
  Languages,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { TAG_FAMILY_LABELS } from '../../../shared/communityTags';
import {
  LANGUAGE_CODES,
  LANGUAGE_LABELS,
  type CommunityTag,
  type GenreDefinition,
  type LanguageCode,
  type RegionalCategoryDefinition,
  type TagFamily,
  type TagModerationStatus,
  type TagReport,
} from '../../../shared/types';
import { api } from '../../services/api';
import { ConfirmActionModal } from './ConfirmActionModal';

interface AdminGenresSectionProps {
  genres: GenreDefinition[];
  regionalCategories: RegionalCategoryDefinition[];
  onGenresUpdated: (genres: GenreDefinition[]) => void;
  onRegionalCategoriesUpdated: (categories: RegionalCategoryDefinition[]) => void;
  onFlash: (message: string) => void;
  onError: (message: string) => void;
}

const LOCALIZATION_LANGS: readonly LanguageCode[] = LANGUAGE_CODES;

export function AdminGenresSection({
  genres,
  regionalCategories,
  onGenresUpdated,
  onRegionalCategoriesUpdated,
  onFlash,
  onError,
}: AdminGenresSectionProps) {
  const [subTab, setSubTab] = useState<'genres' | 'community-tags'>('genres');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editingGenreId, setEditingGenreId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLocalized, setEditLocalized] = useState<Partial<Record<LanguageCode, string>>>({});

  // Merge genres
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');

  // Regional & Language category form
  const [rcName, setRcName] = useState('');
  const [rcType, setRcType] = useState<'region' | 'language'>('region');
  const [rcCode, setRcCode] = useState('');

  // Community Tags Moderation state
  const [adminTags, setAdminTags] = useState<CommunityTag[]>([]);
  const [tagReports, setTagReports] = useState<TagReport[]>([]);
  const [tagStatusFilter, setTagStatusFilter] = useState<'all' | TagModerationStatus>('all');
  const [tagMergeSourceId, setTagMergeSourceId] = useState('');
  const [tagMergeTargetId, setTagMergeTargetId] = useState('');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editTagAliases, setEditTagAliases] = useState('');
  const [editTagFamily, setEditTagFamily] = useState<TagFamily>('theme');
  const [editTagAdult, setEditTagAdult] = useState(false);

  const [busy, setBusy] = useState(false);
  const [confirmRemoveGenre, setConfirmRemoveGenre] = useState<GenreDefinition | null>(null);

  const loadCommunityTagsAdmin = useCallback(async () => {
    try {
      const res = await api.getAdminTags();
      setAdminTags(res.tags);
      setTagReports(res.reports);
    } catch {
      // Ignore transient errors while tab inactive
    }
  }, []);

  useEffect(() => {
    if (subTab === 'community-tags') {
      void loadCommunityTagsAdmin();
    }
  }, [subTab, loadCommunityTagsAdmin]);

  const handleModerateTag = async (tagId: string, status: TagModerationStatus) => {
    setBusy(true);
    onError('');
    try {
      await api.moderateAdminTag(tagId, status);
      await loadCommunityTagsAdmin();
      onFlash(`Tag marked ${status}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to moderate tag.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTagEdit = async (tagId: string) => {
    setBusy(true);
    onError('');
    try {
      const aliases = editTagAliases
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.updateAdminTag(tagId, {
        aliases,
        family: editTagFamily,
        isAdultExplicit: editTagAdult,
      });
      setEditingTagId(null);
      await loadCommunityTagsAdmin();
      onFlash('Updated community tag metadata.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update tag.');
    } finally {
      setBusy(false);
    }
  };

  const handleMergeCommunityTags = async () => {
    if (!tagMergeSourceId || !tagMergeTargetId || tagMergeSourceId === tagMergeTargetId) return;
    setBusy(true);
    onError('');
    try {
      await api.mergeAdminTags(tagMergeSourceId, tagMergeTargetId);
      setTagMergeSourceId('');
      setTagMergeTargetId('');
      await loadCommunityTagsAdmin();
      onFlash('Merged duplicate community tags.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to merge community tags.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveTagReport = async (
    reportId: string,
    decision: 'resolved' | 'dismissed',
    removeAssignment: boolean
  ) => {
    setBusy(true);
    onError('');
    try {
      await api.resolveAdminTagReport(reportId, { decision, removeAssignment });
      await loadCommunityTagsAdmin();
      onFlash(`Tag report ${decision}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to resolve tag report.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateGenre = async () => {
    if (!newName.trim()) return;
    setBusy(true);
    onError('');
    try {
      const res = await api.createGenre({
        name: newName.trim(),
        description: newDesc.trim(),
        localizedNames: { en: newName.trim() },
      });
      onGenresUpdated(res.genres);
      setNewName('');
      setNewDesc('');
      onFlash('Created new genre.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create genre.');
    } finally {
      setBusy(false);
    }
  };

  const startEditGenre = (genre: GenreDefinition) => {
    setEditingGenreId(genre.id);
    setEditName(genre.name);
    setEditDesc(genre.description);
    setEditLocalized({ ...genre.localizedNames });
  };

  const handleSaveGenre = async () => {
    if (!editingGenreId) return;
    setBusy(true);
    onError('');
    try {
      const res = await api.updateGenre(editingGenreId, {
        name: editName.trim(),
        description: editDesc.trim(),
        localizedNames: editLocalized,
      });
      onGenresUpdated(res.genres);
      setEditingGenreId(null);
      onFlash('Saved genre details and localized names.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update genre.');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveGenre = async (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= genres.length) return;
    const copy = [...genres];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setBusy(true);
    onError('');
    try {
      const res = await api.reorderGenres(copy.map((g) => g.id));
      onGenresUpdated(res.genres);
      onFlash(`Reordered "${moved.name}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to reorder genres.');
    } finally {
      setBusy(false);
    }
  };

  const handleMergeGenres = async () => {
    if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) return;
    setBusy(true);
    onError('');
    try {
      const res = await api.mergeGenres(mergeSourceId, mergeTargetId);
      onGenresUpdated(res.genres);
      setMergeSourceId('');
      setMergeTargetId('');
      onFlash('Merged genres and reassigned matching catalog titles.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to merge genres.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveGenre = async () => {
    if (!confirmRemoveGenre) return;
    setBusy(true);
    onError('');
    try {
      const res = await api.removeGenre(confirmRemoveGenre.id);
      onGenresUpdated(res.genres);
      onFlash(`Removed genre "${confirmRemoveGenre.name}".`);
      setConfirmRemoveGenre(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove genre.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRegionalCategory = async () => {
    if (!rcName.trim()) return;
    setBusy(true);
    onError('');
    try {
      const res = await api.createRegionalCategory({
        name: rcName.trim(),
        type: rcType,
        code: rcCode.trim() || undefined,
      });
      onRegionalCategoriesUpdated(res.categories);
      setRcName('');
      setRcCode('');
      onFlash(`Added ${rcType} category "${rcName.trim()}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add category.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRegionalCategory = async (categoryId: string) => {
    setBusy(true);
    onError('');
    try {
      const res = await api.deleteRegionalCategory(categoryId);
      onRegionalCategoriesUpdated(res.categories);
      onFlash('Removed regional/language category.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove category.');
    } finally {
      setBusy(false);
    }
  };

  const filteredAdminTags = adminTags.filter((t) =>
    tagStatusFilter === 'all' ? true : t.status === tagStatusFilter
  );

  return (
    <div className="space-y-6" data-testid="admin-section-genres">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5DFD3] dark:border-[#2D3139] pb-3">
        <button
          type="button"
          onClick={() => setSubTab('genres')}
          data-testid="admin-subtab-genres"
          className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
            subTab === 'genres'
              ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
              : 'border border-[#E5DFD3] dark:border-[#2D3139] text-[#57534E] dark:text-[#A19E95]'
          }`}
        >
          Genres &amp; Regional Categories ({genres.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('community-tags')}
          data-testid="admin-subtab-community-tags"
          className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
            subTab === 'community-tags'
              ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
              : 'border border-[#E5DFD3] dark:border-[#2D3139] text-[#57534E] dark:text-[#A19E95]'
          }`}
        >
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Community Tags &amp; Reports</span>
        </button>
      </div>

      {subTab === 'genres' ? (
        <>
          {/* Create & Merge Genres */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <h2 className="font-reading text-base font-semibold">Create Genre</h2>
          </div>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Genre name (e.g., Wuxia & Martial)"
            aria-label="New genre name"
            className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short editorial description"
            aria-label="New genre description"
            className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={busy || !newName.trim()}
            onClick={() => void handleCreateGenre()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Genre</span>
          </button>
        </section>

        <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <GitMerge className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <h2 className="font-reading text-base font-semibold">Merge Genres</h2>
          </div>
          <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
            Reassign all catalog books from a redundant genre into a target genre before removing the source tag.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              aria-label="Source genre to merge from"
              value={mergeSourceId}
              onChange={(e) => setMergeSourceId(e.target.value)}
              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
            >
              <option value="">From genre...</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Target genre to merge into"
              value={mergeTargetId}
              onChange={(e) => setMergeTargetId(e.target.value)}
              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
            >
              <option value="">Into genre...</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={busy || !mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId}
            onClick={() => void handleMergeGenres()}
            className="rounded-lg border border-[#1E3A8A] px-4 py-2 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] disabled:opacity-45 cursor-pointer"
          >
            Merge Selected Genres
          </button>
        </section>
      </div>

      {/* Genres Ordered List & Translations */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Languages className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          <h2 className="font-reading text-base font-semibold">
            Genres, Ordering & Multilingual Translations ({genres.length})
          </h2>
        </div>

        <div className="space-y-2.5">
          {genres.map((g, idx) => {
            const isEditing = editingGenreId === g.id;
            return (
              <div
                key={g.id}
                data-testid={`genre-row-${g.id}`}
                className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-reading text-sm font-semibold">
                      #{idx + 1} · {g.name}
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#A19E95]">{g.description}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {Object.entries(g.localizedNames).map(
                        ([lang, label]) =>
                          label && (
                            <span
                              key={lang}
                              className="rounded bg-[#E5DFD3]/60 dark:bg-[#2D3139] px-1.5 py-0.5 font-code text-[10px]"
                            >
                              {lang}: {label}
                            </span>
                          )
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy || idx === 0}
                      onClick={() => void handleMoveGenre(idx, -1)}
                      aria-label={`Move ${g.name} up`}
                      className="rounded border border-[#E5DFD3] dark:border-[#2D3139] p-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy || idx === genres.length - 1}
                      onClick={() => void handleMoveGenre(idx, 1)}
                      aria-label={`Move ${g.name} down`}
                      className="rounded border border-[#E5DFD3] dark:border-[#2D3139] p-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingGenreId(null) : startEditGenre(g))}
                      className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1 text-xs font-medium cursor-pointer"
                    >
                      {isEditing ? 'Close' : 'Edit & Translate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveGenre(g)}
                      aria-label={`Remove genre ${g.name}`}
                      className="rounded-lg border border-red-300 dark:border-red-900/60 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-3 space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Primary genre name"
                        className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder="Description"
                        className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="max-h-60 overflow-y-auto pr-1 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {LOCALIZATION_LANGS.map((lang) => (
                        <div key={lang}>
                          <label className="block text-[10px] font-medium text-[#57534E]">
                            {LANGUAGE_LABELS[lang]} ({lang})
                          </label>
                          <input
                            type="text"
                            value={editLocalized[lang] ?? ''}
                            onChange={(e) =>
                              setEditLocalized((prev) => ({ ...prev, [lang]: e.target.value }))
                            }
                            placeholder={g.name}
                            className="mt-0.5 w-full rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-1 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveGenre()}
                      className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      Save Genre & Translations
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Regional & Language Categories */}
      <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          <h2 className="font-reading text-base font-semibold">
            Regional & Language Categories ({regionalCategories.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="text"
            value={rcName}
            onChange={(e) => setRcName(e.target.value)}
            placeholder="Category name (e.g., Southeast Asia)"
            className="sm:col-span-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-1.5 text-xs"
          />
          <select
            value={rcType}
            onChange={(e) => setRcType(e.target.value as 'region' | 'language')}
            className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
          >
            <option value="region">Region</option>
            <option value="language">Language</option>
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              value={rcCode}
              onChange={(e) => setRcCode(e.target.value)}
              placeholder="Code"
              className="w-20 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={busy || !rcName.trim()}
              onClick={() => void handleCreateRegionalCategory()}
              className="flex-1 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {regionalCategories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium truncate">{cat.name}</p>
                <p className="text-[10px] uppercase text-[#57534E]">
                  {cat.type} {cat.code ? `· ${cat.code}` : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteRegionalCategory(cat.id)}
                aria-label={`Remove ${cat.name}`}
                className="text-red-700 dark:text-red-300 p-1 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>
        </>
      ) : (
        <div className="space-y-6" data-testid="admin-community-tags-panel">
          {/* Merge Duplicate Community Tags */}
          <section className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-5 space-y-3">
            <h2 className="font-reading text-base font-semibold">Merge Duplicate Community Tags</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                aria-label="Source community tag"
                value={tagMergeSourceId}
                onChange={(e) => setTagMergeSourceId(e.target.value)}
                className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
              >
                <option value="">Source tag...</option>
                {adminTags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({t.status})
                  </option>
                ))}
              </select>
              <select
                aria-label="Target community tag"
                value={tagMergeTargetId}
                onChange={(e) => setTagMergeTargetId(e.target.value)}
                className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
              >
                <option value="">Target tag...</option>
                {adminTags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({t.status})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !tagMergeSourceId || !tagMergeTargetId || tagMergeSourceId === tagMergeTargetId}
                onClick={() => void handleMergeCommunityTags()}
                className="rounded-lg bg-[#1E3A8A] px-3 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                Merge Tags
              </button>
            </div>
          </section>

          {/* Community Tag Moderation Queue */}
          <section className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-reading text-base font-semibold">
                Community Tags Queue ({filteredAdminTags.length})
              </h2>
              <select
                aria-label="Filter community tags by status"
                value={tagStatusFilter}
                onChange={(e) => setTagStatusFilter(e.target.value as 'all' | TagModerationStatus)}
                className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending Review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="retired">Retired</option>
              </select>
            </div>

            <div className="space-y-2.5">
              {filteredAdminTags.map((tag) => {
                const isEditingTag = editingTagId === tag.id;
                return (
                  <div
                    key={tag.id}
                    data-testid={`admin-tag-row-${tag.slug}`}
                    className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-sm">{tag.label}</span>{' '}
                        <span className="font-code text-[10px] uppercase text-[#57534E]">
                          {TAG_FAMILY_LABELS[tag.family]} · {tag.status}
                          {tag.isAdultExplicit ? ' · 18+ Explicit' : ''}
                          {tag.isContentWarning ? ' · CW' : ''}
                        </span>
                        <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                          {tag.description}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tag.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleModerateTag(tag.id, 'approved')}
                            data-testid={`approve-tag-${tag.slug}`}
                            className="inline-flex items-center gap-1 rounded bg-[#1E3A8A] px-2.5 py-1 text-[11px] text-white cursor-pointer"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                        )}
                        {tag.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleModerateTag(tag.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded border border-red-300 px-2.5 py-1 text-[11px] text-red-700 cursor-pointer"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                            <span>Reject</span>
                          </button>
                        )}
                        {tag.status === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleModerateTag(tag.id, 'retired')}
                            className="rounded border border-[#E5DFD3] px-2.5 py-1 text-[11px] cursor-pointer"
                          >
                            Retire
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingTag) {
                              setEditingTagId(null);
                            } else {
                              setEditingTagId(tag.id);
                              setEditTagAliases(tag.aliases.join(', '));
                              setEditTagFamily(tag.family);
                              setEditTagAdult(tag.isAdultExplicit);
                            }
                          }}
                          className="rounded border border-[#E5DFD3] px-2.5 py-1 text-[11px] cursor-pointer"
                        >
                          {isEditingTag ? 'Cancel' : 'Edit'}
                        </button>
                      </div>
                    </div>

                    {isEditingTag && (
                      <div className="grid grid-cols-1 gap-2 border-t border-[#E5DFD3] pt-2 sm:grid-cols-3">
                        <input
                          type="text"
                          value={editTagAliases}
                          onChange={(e) => setEditTagAliases(e.target.value)}
                          placeholder="Aliases (comma-separated)"
                          className="rounded border border-[#E5DFD3] bg-[#FFFFFF] px-2 py-1 text-xs"
                        />
                        <select
                          value={editTagFamily}
                          onChange={(e) => setEditTagFamily(e.target.value as TagFamily)}
                          className="rounded border border-[#E5DFD3] bg-[#FFFFFF] px-2 py-1 text-xs"
                        >
                          {Object.entries(TAG_FAMILY_LABELS).map(([fam, lbl]) => (
                            <option key={fam} value={fam}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editTagAdult}
                              onChange={(e) => setEditTagAdult(e.target.checked)}
                            />
                            <span>18+ Explicit</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => void handleSaveTagEdit(tag.id)}
                            className="rounded bg-[#1E3A8A] px-2.5 py-1 text-white cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tag Misapplication Reports */}
          <section className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-5 space-y-3">
            <h2 className="font-reading text-base font-semibold">
              Reported Tag Assignments ({tagReports.length})
            </h2>
            {tagReports.length === 0 ? (
              <p className="text-xs text-[#57534E]">No tag reports pending.</p>
            ) : (
              <div className="space-y-2">
                {tagReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold">
                        Book: {rep.bookId} · Tag: {rep.tagId} ({rep.status})
                      </p>
                      <p className="text-[#57534E]">{rep.reason}</p>
                    </div>
                    {rep.status === 'open' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleResolveTagReport(rep.id, 'resolved', true)}
                          className="rounded bg-red-600 px-2.5 py-1 text-[11px] text-white cursor-pointer"
                        >
                          Remove Tag &amp; Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResolveTagReport(rep.id, 'dismissed', false)}
                          className="rounded border border-[#E5DFD3] px-2.5 py-1 text-[11px] cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmRemoveGenre)}
        title={`Remove Genre "${confirmRemoveGenre?.name}"?`}
        description="Removing this genre deletes the tag definition. Existing books keep their primary category string."
        confirmLabel="Remove Genre"
        danger
        busy={busy}
        onCancel={() => setConfirmRemoveGenre(null)}
        onConfirm={() => handleRemoveGenre()}
      />
    </div>
  );
}
