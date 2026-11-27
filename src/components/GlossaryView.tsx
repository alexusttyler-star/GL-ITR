import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookMarked,
  Check,
  Download,
  Globe2,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  computeGlossaryStats,
  exportGlossaryToJson,
  filterAndSortGlossaryEntries,
  parseImportedGlossaryJson,
  type GlossarySortBy,
  type GlossaryVisibilityFilter,
} from '../../shared/personalGlossary';
import {
  GLOSSARY_CATEGORY_LABELS,
  LANGUAGE_LABELS,
  type BookSummary,
  type GlossaryCategory,
  type GlossaryEntry,
  type LanguageCode,
} from '../../shared/types';
import { api } from '../services/api';

interface GlossaryViewProps {
  books: BookSummary[];
  entries: GlossaryEntry[];
  loading: boolean;
  error: string | null;
  showGlossaryHints: boolean;
  onToggleGlossaryHints: (next: boolean) => void;
  onRefresh: () => Promise<void>;
}

export function GlossaryView({
  books,
  entries,
  loading,
  error,
  showGlossaryHints,
  onToggleGlossaryHints,
  onRefresh,
}: GlossaryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GlossaryCategory>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<GlossaryVisibilityFilter>('all');
  const [sortBy, setSortBy] = useState<GlossarySortBy>('alpha');

  // New entry form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSourceTerm, setNewSourceTerm] = useState('');
  const [newPreferred, setNewPreferred] = useState('');
  const [newCategory, setNewCategory] = useState<GlossaryCategory>('character');
  const [newBookId, setNewBookId] = useState<string>('');
  const [newSourceLang, setNewSourceLang] = useState<'' | LanguageCode>('');
  const [newTargetLang, setNewTargetLang] = useState<'' | LanguageCode>('');
  const [newAliases, setNewAliases] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newCaseSensitive, setNewCaseSensitive] = useState(false);
  const [newIsPublic, setNewIsPublic] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Import JSON drawer
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importScopeBookId, setImportScopeBookId] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit entry state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSourceTerm, setEditSourceTerm] = useState('');
  const [editPreferred, setEditPreferred] = useState('');
  const [editCategory, setEditCategory] = useState<GlossaryCategory>('terminology');
  const [editBookId, setEditBookId] = useState<string>('');
  const [editSourceLang, setEditSourceLang] = useState<'' | LanguageCode>('');
  const [editTargetLang, setEditTargetLang] = useState<'' | LanguageCode>('');
  const [editAliases, setEditAliases] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editCaseSensitive, setEditCaseSensitive] = useState(false);
  const [editIsPublic, setEditIsPublic] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const bookTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of books) map.set(b.id, b.title);
    return map;
  }, [books]);

  const stats = useMemo(() => computeGlossaryStats(entries), [entries]);

  const filteredEntries = useMemo(
    () =>
      filterAndSortGlossaryEntries(entries, {
        searchQuery,
        categoryFilter,
        scopeFilter,
        visibilityFilter,
        sortBy,
      }),
    [entries, searchQuery, categoryFilter, scopeFilter, visibilityFilter, sortBy]
  );

  const parsedImportPreview = useMemo(() => {
    if (!importJsonText.trim()) return null;
    return parseImportedGlossaryJson(importJsonText);
  }, [importJsonText]);

  const showNotice = (msg: string) => {
    setActionMessage(msg);
    window.setTimeout(() => setActionMessage(null), 3200);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSourceTerm.trim() || !newPreferred.trim()) {
      setFormError('Both source term and preferred translation are required.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await api.createGlossaryEntry({
        bookId: newBookId || null,
        sourceTerm: newSourceTerm.trim(),
        preferredTranslation: newPreferred.trim(),
        category: newCategory,
        ...(newSourceLang ? { sourceLanguage: newSourceLang } : {}),
        ...(newTargetLang ? { targetLanguage: newTargetLang } : {}),
        aliases: newAliases
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        notes: newNotes.trim(),
        caseSensitive: newCaseSensitive,
        isPublic: newIsPublic,
      });
      setNewSourceTerm('');
      setNewPreferred('');
      setNewAliases('');
      setNewNotes('');
      setNewCaseSensitive(false);
      setShowAddForm(false);
      await onRefresh();
      showNotice('Saved term to your Personal Glossary.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create glossary entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (entry: GlossaryEntry) => {
    setEditingId(entry.id);
    setEditSourceTerm(entry.sourceTerm);
    setEditPreferred(entry.preferredTranslation);
    setEditCategory(entry.category);
    setEditBookId(entry.bookId ?? '');
    setEditSourceLang(entry.sourceLanguage ?? '');
    setEditTargetLang(entry.targetLanguage ?? '');
    setEditAliases((entry.aliases ?? []).join(', '));
    setEditNotes(entry.notes);
    setEditCaseSensitive(Boolean(entry.caseSensitive));
    setEditIsPublic(Boolean(entry.isPublic));
    setEditError(null);
  };

  const handleSaveEdit = async (id: string) => {
    if (!editSourceTerm.trim() || !editPreferred.trim()) {
      setEditError('Both source term and preferred translation are required.');
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await api.updateGlossaryEntry(id, {
        bookId: editBookId || null,
        sourceTerm: editSourceTerm.trim(),
        preferredTranslation: editPreferred.trim(),
        category: editCategory,
        sourceLanguage: editSourceLang || undefined,
        targetLanguage: editTargetLang || undefined,
        aliases: editAliases
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        notes: editNotes.trim(),
        caseSensitive: editCaseSensitive,
        isPublic: editIsPublic,
      });
      setEditingId(null);
      await onRefresh();
      showNotice('Updated glossary entry.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save glossary changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    setEditError(null);
    try {
      await api.deleteGlossaryEntry(id);
      if (editingId === id) setEditingId(null);
      await onRefresh();
      showNotice('Removed glossary entry.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to delete glossary entry.');
    }
  };

  const handleExportJson = () => {
    const json = exportGlossaryToJson(filteredEntries.length > 0 ? filteredEntries : entries);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `glitr-personal-glossary-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showNotice('Exported Personal Glossary JSON.');
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setImportJsonText(content);
      setImportFeedback(null);
    } catch {
      setImportFeedback({ type: 'error', message: 'Could not read the selected JSON file.' });
    }
  };

  const handleImportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseImportedGlossaryJson(importJsonText);
    if (!parsed.ok) {
      setImportFeedback({ type: 'error', message: parsed.error });
      return;
    }

    setImporting(true);
    setImportFeedback(null);
    try {
      const itemsWithScope = parsed.items.map((item) => ({
        ...item,
        bookId: importScopeBookId ? importScopeBookId : item.bookId,
      }));
      const res = await api.importGlossaryEntries({ entries: itemsWithScope });
      await onRefresh();
      setImportFeedback({
        type: 'success',
        message: `Imported ${res.importedCount} term(s)${
          res.updatedCount > 0 ? ` (${res.updatedCount} updated)` : ''
        }${parsed.skippedCount > 0 ? `, skipped ${parsed.skippedCount} invalid item(s)` : ''}.`,
      });
      setImportJsonText('');
    } catch (err) {
      setImportFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to import glossary entries.',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-3.5 py-5 sm:py-8 sm:px-6 overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-4 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-5">
        <div className="min-w-0">
          <h1 className="font-reading text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            Personal Glossary
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Manage character names, locations, titles, techniques, and aliases so translations preserve your terminology consistently across chapters.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <label className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center sm:justify-start gap-2 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] cursor-pointer">
            <input
              type="checkbox"
              checked={showGlossaryHints}
              onChange={(e) => onToggleGlossaryHints(e.target.checked)}
              className="h-4 w-4 sm:h-3.5 sm:w-3.5 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
            <span>Underline Known Terms in Reader</span>
          </label>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              disabled={entries.length === 0}
              data-testid="glossary-export-btn"
              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] disabled:opacity-45 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowImportPanel((v) => !v);
                setImportFeedback(null);
              }}
              data-testid="glossary-import-toggle-btn"
              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showImportPanel ? 'Close Import' : 'Import JSON'}</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="glossary-new-term-btn"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{showAddForm ? 'Close Form' : 'New Glossary Term'}</span>
          </button>
        </div>
      </div>

      {/* Summary Stats Strip */}
      <section
        aria-label="Glossary summary"
        data-testid="glossary-stats"
        className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3"
      >
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Saved Terms
          </div>
          <div className="mt-0.5 font-code text-lg font-semibold tabular-nums text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Personal / Custom
          </div>
          <div className="mt-0.5 font-code text-lg font-semibold tabular-nums text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
            {stats.personalCount}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Global vs Book
          </div>
          <div className="mt-0.5 font-code text-sm font-semibold tabular-nums text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            {stats.globalCount} Global · {stats.bookSpecificCount} Book
          </div>
        </div>
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Private vs Public
          </div>
          <div className="mt-0.5 font-code text-sm font-semibold tabular-nums text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            {stats.privateCount} Private · {stats.publicCount} Public
          </div>
        </div>
      </section>

      {actionMessage && (
        <div
          role="status"
          data-testid="glossary-status-notice"
          className="mt-4 rounded-lg border border-[#1E3A8A]/30 sepia:border-[#78350F]/35 dark:border-[#60A5FA]/40 bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-4 py-2 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
        >
          {actionMessage}
        </div>
      )}

      {/* Batch Import Panel */}
      {showImportPanel && (
        <form
          onSubmit={handleImportSubmit}
          data-testid="glossary-import-panel"
          className="mt-5 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                Import Personal Glossary (JSON)
              </h2>
              <p className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Upload a previously exported GL:ITR glossary JSON file or paste an array of terms.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="text-xs text-[#57534E] file:mr-2 file:rounded-md file:border file:border-[#E5DFD3] file:bg-[#FAF8F5] file:px-2.5 file:py-1.5 file:text-xs file:font-medium cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="glossary-import-json" className="sr-only">
                Glossary JSON payload
              </label>
              <textarea
                id="glossary-import-json"
                data-testid="glossary-import-textarea"
                rows={4}
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder='[{"sourceTerm": "青云宗", "preferredTranslation": "Azure Cloud Sect", "category": "location", "aliases": ["Qingyun Sect"]}]'
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 font-code text-xs text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>
            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="glossary-import-scope"
                  className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                >
                  Apply Book Scope (optional)
                </label>
                <select
                  id="glossary-import-scope"
                  value={importScopeBookId}
                  onChange={(e) => setImportScopeBookId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                >
                  <option value="">Preserve Scope in JSON</option>
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      Assign to: {b.title}
                    </option>
                  ))}
                </select>
              </div>
              {parsedImportPreview && (
                <p
                  className={`text-xs ${
                    parsedImportPreview.ok
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-red-700 dark:text-red-300'
                  }`}
                >
                  {parsedImportPreview.ok
                    ? `Ready to import ${parsedImportPreview.items.length} term(s).`
                    : parsedImportPreview.error}
                </p>
              )}
              <button
                type="submit"
                disabled={importing || !importJsonText.trim()}
                data-testid="glossary-import-submit-btn"
                className="min-h-[42px] w-full rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {importing ? 'Importing...' : 'Import Valid Terms'}
              </button>
            </div>
          </div>

          {importFeedback && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs ${
                importFeedback.type === 'success'
                  ? 'border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300'
              }`}
            >
              {importFeedback.message}
            </div>
          )}
        </form>
      )}

      {/* Add Term Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          data-testid="glossary-add-form"
          className="mt-5 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 sm:p-6"
        >
          <h2 className="text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            Add Personal Glossary Entry
          </h2>
          {formError && (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-2.5 text-xs text-red-800 dark:text-red-300"
            >
              {formError}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="gloss-source"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Source Term
              </label>
              <input
                id="gloss-source"
                type="text"
                value={newSourceTerm}
                onChange={(e) => setNewSourceTerm(e.target.value)}
                placeholder="e.g., 青云宗"
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="gloss-translation"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Preferred Translation
              </label>
              <input
                id="gloss-translation"
                type="text"
                value={newPreferred}
                onChange={(e) => setNewPreferred(e.target.value)}
                placeholder="e.g., Azure Cloud Sect"
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="gloss-category"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Category
              </label>
              <select
                id="gloss-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as GlossaryCategory)}
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              >
                {Object.entries(GLOSSARY_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="gloss-scope"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Scope
              </label>
              <select
                id="gloss-scope"
                value={newBookId}
                onChange={(e) => setNewBookId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              >
                <option value="">Global (All Sources)</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <label
                htmlFor="gloss-aliases"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Aliases / Spelling Variants (comma-separated, optional)
              </label>
              <input
                id="gloss-aliases"
                type="text"
                value={newAliases}
                onChange={(e) => setNewAliases(e.target.value)}
                placeholder="e.g., Qingyun Sect, 青雲宗"
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="gloss-source-lang"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Source Language (optional)
              </label>
              <select
                id="gloss-source-lang"
                value={newSourceLang}
                onChange={(e) => setNewSourceLang(e.target.value as '' | LanguageCode)}
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              >
                <option value="">Any Source Language</option>
                {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="gloss-target-lang"
                className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              >
                Target Language (optional)
              </label>
              <select
                id="gloss-target-lang"
                value={newTargetLang}
                onChange={(e) => setNewTargetLang(e.target.value as '' | LanguageCode)}
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              >
                <option value="">Any Target Language</option>
                {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <label
              htmlFor="gloss-notes"
              className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
            >
              Usage Notes (optional)
            </label>
            <input
              id="gloss-notes"
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Context, pronunciation, or lore notes..."
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCaseSensitive}
                  onChange={(e) => setNewCaseSensitive(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                />
                <span>Match exact letter case</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsPublic}
                  onChange={(e) => setNewIsPublic(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                />
                <span>Share publicly as an alternative meaning</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-2 text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="glossary-save-new-btn"
                className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search, Visibility, Scope, Category & Sort */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search glossary terms"
              placeholder="Filter terms, aliases, translations, or notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] py-2 pl-9 pr-3 text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <label htmlFor="gloss-filter-scope" className="sr-only">
              Filter by book scope
            </label>
            <select
              id="gloss-filter-scope"
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
            >
              <option value="all">All Scopes</option>
              <option value="global">Global Only</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <label htmlFor="gloss-filter-visibility" className="sr-only">
                Filter by visibility
              </label>
              <select
                id="gloss-filter-visibility"
                data-testid="glossary-visibility-filter"
                value={visibilityFilter}
                onChange={(e) => setVisibilityFilter(e.target.value as GlossaryVisibilityFilter)}
                className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              >
                <option value="all">All Visibility</option>
                <option value="private">Private Only</option>
                <option value="public">Public Only</option>
              </select>

              <label htmlFor="gloss-sort-by" className="sr-only">
                Sort glossary entries
              </label>
              <select
                id="gloss-sort-by"
                data-testid="glossary-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as GlossarySortBy)}
                className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              >
                <option value="alpha">Sort: A → Z</option>
                <option value="updated">Sort: Recently Updated</option>
                <option value="category">Sort: Category</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-nowrap overflow-x-auto no-scrollbar snap-x sm:flex-wrap items-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-1">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`snap-start min-h-[38px] sm:min-h-0 shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] dark:hover:text-[#ECEAE4]'
            }`}
          >
            All Categories
          </button>
          {(Object.keys(GLOSSARY_CATEGORY_LABELS) as GlossaryCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`snap-start min-h-[38px] sm:min-h-0 shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                  : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] dark:hover:text-[#ECEAE4]'
              }`}
            >
              {GLOSSARY_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {editError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-2.5 text-xs text-red-800 dark:text-red-300"
        >
          {editError}
        </div>
      )}

      {/* Glossary List / Table */}
      {loading && (
        <div className="mt-6 space-y-3" aria-busy="true">
          <div className="h-12 animate-pulse rounded-lg bg-[#E5DFD3]/50 dark:bg-[#1A1C20]" />
          <div className="h-12 animate-pulse rounded-lg bg-[#E5DFD3]/50 dark:bg-[#1A1C20]" />
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-5 text-sm text-red-800 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {!loading && !error && filteredEntries.length === 0 && (
        <div className="mt-8 rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-10 text-center">
          <BookMarked className="mx-auto h-9 w-9 text-[#57534E] dark:text-[#A19E95]" aria-hidden="true" />
          <h2 className="mt-3 font-reading text-xl font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
            No glossary entries match
          </h2>
          <p className="mt-1 text-sm text-[#57534E] dark:text-[#A19E95]">
            Add character names, locations, or techniques to keep translations consistent across chapters.
          </p>
        </div>
      )}

      {!loading && !error && filteredEntries.length > 0 && (
        <>
          {/* Mobile Cards */}
          <div className="mt-5 space-y-3 md:hidden" data-testid="glossary-mobile-cards">
            {filteredEntries.map((entry) => {
              const isEditing = editingId === entry.id;
              return (
                <article
                  key={entry.id}
                  className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-3"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          Source Term
                        </label>
                        <input
                          type="text"
                          aria-label="Edit source term"
                          value={editSourceTerm}
                          onChange={(e) => setEditSourceTerm(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          Preferred Translation
                        </label>
                        <input
                          type="text"
                          aria-label="Edit preferred translation"
                          value={editPreferred}
                          onChange={(e) => setEditPreferred(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                            Category
                          </label>
                          <select
                            aria-label="Edit category"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as GlossaryCategory)}
                            className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-2 text-xs"
                          >
                            {Object.entries(GLOSSARY_CATEGORY_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                            Scope
                          </label>
                          <select
                            aria-label="Edit scope"
                            value={editBookId}
                            onChange={(e) => setEditBookId(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-2 text-xs"
                          >
                            <option value="">Global (All Sources)</option>
                            {books.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          Aliases (comma-separated)
                        </label>
                        <input
                          type="text"
                          aria-label="Edit aliases"
                          value={editAliases}
                          onChange={(e) => setEditAliases(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          Notes
                        </label>
                        <input
                          type="text"
                          aria-label="Edit notes"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-4 pt-0.5 text-xs">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editCaseSensitive}
                            onChange={(e) => setEditCaseSensitive(e.target.checked)}
                            className="h-4 w-4 rounded"
                          />
                          <span>Case-sensitive</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editIsPublic}
                            onChange={(e) => setEditIsPublic(e.target.checked)}
                            className="h-4 w-4 rounded"
                          />
                          <span>Public</span>
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel edit"
                          className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-3 py-2 text-xs font-medium cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void handleSaveEdit(entry.id)}
                          aria-label={`Save ${entry.sourceTerm}`}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-2 text-xs font-medium text-white cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] break-words">
                            {entry.sourceTerm}
                          </p>
                          <p className="mt-0.5 font-semibold text-base text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] break-words">
                            {entry.preferredTranslation}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2 py-0.5 text-[10px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          {GLOSSARY_CATEGORY_LABELS[entry.category]}
                        </span>
                      </div>

                      <p className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        {entry.bookId ? bookTitleById.get(entry.bookId) || entry.bookId : 'Global'} ·{' '}
                        {entry.isPublic ? 'Public' : 'Private'}
                        {entry.caseSensitive ? ' · Exact Case' : ''}
                      </p>

                      {entry.aliases && entry.aliases.length > 0 && (
                        <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          Aliases: {entry.aliases.join(', ')}
                        </p>
                      )}

                      {entry.notes && (
                        <p className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#C7C4BA]">
                          {entry.notes}
                        </p>
                      )}

                      <div className="flex items-center gap-2 border-t border-[#E5DFD3]/70 sepia:border-[#DFD2B7]/70 dark:border-[#2D3139]/70 pt-3">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateGlossaryEntry(entry.id, { isPublic: !entry.isPublic });
                            await onRefresh();
                          }}
                          aria-label={
                            entry.isPublic
                              ? `Make ${entry.sourceTerm} private`
                              : `Publish ${entry.sourceTerm} to community`
                          }
                          className="min-h-[44px] inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-3 py-2 text-xs font-medium cursor-pointer"
                        >
                          {entry.isPublic ? (
                            <>
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Make Private</span>
                            </>
                          ) : (
                            <>
                              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Publish</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditing(entry)}
                          aria-label={`Edit ${entry.sourceTerm}`}
                          className="min-h-[44px] inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs font-medium cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(entry.id)}
                          aria-label={`Delete ${entry.sourceTerm}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-3 py-2 text-xs text-red-700 dark:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block mt-5 overflow-x-auto rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20]">
            <table className="w-full border-collapse text-left text-sm" data-testid="glossary-table">
              <thead>
                <tr className="border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#F3EFE8]/60 sepia:bg-[#EAE0CA]/60 dark:bg-[#22252B]/60 text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  <th className="px-4 py-3">Source Term &amp; Aliases</th>
                  <th className="px-4 py-3">Preferred Translation</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Scope &amp; Visibility</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3] sepia:divide-[#DFD2B7] dark:divide-[#2D3139]">
                {filteredEntries.map((entry) => {
                  const isEditing = editingId === entry.id;
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-[#FAF8F5] sepia:hover:bg-[#F4ECD8]/60 dark:hover:bg-[#22252B]/40 transition-colors"
                    >
                      <td className="px-4 py-3 font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              aria-label="Edit source term"
                              value={editSourceTerm}
                              onChange={(e) => setEditSourceTerm(e.target.value)}
                              className="w-full rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-sm"
                            />
                            <input
                              type="text"
                              aria-label="Edit aliases"
                              placeholder="Aliases (comma-separated)"
                              value={editAliases}
                              onChange={(e) => setEditAliases(e.target.value)}
                              className="w-full rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-xs"
                            />
                          </div>
                        ) : (
                          <div>
                            <div>{entry.sourceTerm}</div>
                            {entry.aliases && entry.aliases.length > 0 && (
                              <div className="mt-0.5 text-[11px] font-normal text-[#57534E] dark:text-[#A19E95]">
                                Also: {entry.aliases.join(', ')}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              aria-label="Edit preferred translation"
                              value={editPreferred}
                              onChange={(e) => setEditPreferred(e.target.value)}
                              className="w-full rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-sm text-[#1C1917] dark:text-[#ECEAE4]"
                            />
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-normal text-[#57534E] dark:text-[#A19E95] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editCaseSensitive}
                                onChange={(e) => setEditCaseSensitive(e.target.checked)}
                                className="h-3.5 w-3.5 rounded"
                              />
                              <span>Exact case</span>
                            </label>
                          </div>
                        ) : (
                          <div>
                            <div>{entry.preferredTranslation}</div>
                            {(entry.sourceLanguage || entry.targetLanguage) && (
                              <div className="mt-0.5 text-[11px] font-normal text-[#57534E] dark:text-[#A19E95]">
                                {entry.sourceLanguage ? LANGUAGE_LABELS[entry.sourceLanguage] : 'Any'} →{' '}
                                {entry.targetLanguage ? LANGUAGE_LABELS[entry.targetLanguage] : 'Any'}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        {isEditing ? (
                          <select
                            aria-label="Edit category"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as GlossaryCategory)}
                            className="rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-xs"
                          >
                            {Object.entries(GLOSSARY_CATEGORY_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          GLOSSARY_CATEGORY_LABELS[entry.category]
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <select
                              aria-label="Edit scope"
                              value={editBookId}
                              onChange={(e) => setEditBookId(e.target.value)}
                              className="w-full max-w-[160px] rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-xs"
                            >
                              <option value="">Global (All Sources)</option>
                              {books.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.title}
                                </option>
                              ))}
                            </select>
                            <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editIsPublic}
                                onChange={(e) => setEditIsPublic(e.target.checked)}
                                className="h-3.5 w-3.5 rounded"
                              />
                              <span>Public</span>
                            </label>
                          </div>
                        ) : (
                          <div>
                            <span>{entry.bookId ? bookTitleById.get(entry.bookId) || entry.bookId : 'Global'}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{entry.isPublic ? 'Public' : 'Private'}</span>
                            {entry.caseSensitive && (
                              <span className="ml-1.5 font-code text-[10px] opacity-80">Aa</span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] max-w-xs">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label="Edit notes"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="w-full rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-xs"
                          />
                        ) : (
                          entry.notes || '—'
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void handleSaveEdit(entry.id)}
                              aria-label={`Save ${entry.sourceTerm}`}
                              className="rounded p-1.5 text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
                            >
                              <Check className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel edit"
                              className="rounded p-1.5 text-[#57534E] dark:text-[#A19E95] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await api.updateGlossaryEntry(entry.id, {
                                  isPublic: !entry.isPublic,
                                });
                                await onRefresh();
                              }}
                              aria-label={
                                entry.isPublic
                                  ? `Make ${entry.sourceTerm} private`
                                  : `Publish ${entry.sourceTerm} to community`
                              }
                              title={entry.isPublic ? 'Make private' : 'Publish to community'}
                              className="rounded p-1.5 text-[#57534E] dark:text-[#A19E95] hover:text-[#1E3A8A] dark:hover:text-[#93C5FD] cursor-pointer"
                            >
                              {entry.isPublic ? (
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditing(entry)}
                              aria-label={`Edit ${entry.sourceTerm}`}
                              className="rounded p-1.5 text-[#57534E] dark:text-[#A19E95] hover:text-[#1C1917] dark:hover:text-[#ECEAE4] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(entry.id)}
                              aria-label={`Delete ${entry.sourceTerm}`}
                              className="rounded p-1.5 text-[#57534E] dark:text-[#A19E95] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
