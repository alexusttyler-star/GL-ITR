import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookCheck,
  CheckCircle2,
  Clock,
  Globe,
  HelpCircle,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  LANGUAGE_LABELS,
  TRANSLATION_STYLE_LABELS,
  WORK_FORMAT_LABELS,
  type BookSummary,
  type LanguageCode,
  type NovelRequest,
  type NovelRequestPriority,
  type NovelRequestStatus,
  type NovelRequestTranslatedChapter,
  type PlatformUserRecord,
  type ProviderDescriptor,
  type TranslationStyle,
} from '../../../shared/types';
import { api } from '../../services/api';
import { CoverArtFrame } from '../CoverArtFrame';
import type { AppRoute } from '../TopBar';

interface AdminApprovalsSectionProps {
  requests: NovelRequest[];
  users: PlatformUserRecord[];
  providers: ProviderDescriptor[];
  onRequestsUpdated: (requests: NovelRequest[]) => void;
  onBookPublished: (book: BookSummary) => void;
  onNavigate: (route: AppRoute) => void;
  onFlash: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminApprovalsSection({
  requests,
  users,
  providers,
  onRequestsUpdated,
  onBookPublished,
  onNavigate,
  onFlash,
  onError,
}: AdminApprovalsSectionProps) {
  const [selectedId, setSelectedId] = useState<string | null>(requests[0]?.id ?? null);
  const [statusFilter, setStatusFilter] = useState<NovelRequestStatus | 'all'>('all');

  // Review workflow controls
  const [priorityLevel, setPriorityLevel] = useState<NovelRequestPriority>('normal');
  const [assignedModUid, setAssignedModUid] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState('');
  const [infoPromptNote, setInfoPromptNote] = useState('');

  // AI translation workbench controls (preserved)
  const [sourceRawText, setSourceRawText] = useState('');
  const [chapterHeading, setChapterHeading] = useState('Chapter 1');
  const [fetchUrlInput, setFetchUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [targetLang, setTargetLang] = useState<LanguageCode>('en');
  const [style, setStyle] = useState<TranslationStyle>('natural');
  const [providerId, setProviderId] = useState(
    providers.find((p) => p.id === 'gemini-4-hydrogen' && p.available)?.id ??
      providers.find((p) => p.available)?.id ??
      'mock-translator'
  );
  const [translatedDrafts, setTranslatedDrafts] = useState<NovelRequestTranslatedChapter[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const staffUsers = users.filter((u) => u.role !== 'user' && u.accountStatus === 'active');

  const filteredRequests = requests.filter(
    (r) => statusFilter === 'all' || r.status === statusFilter
  );

  const selectedRequest =
    requests.find((r) => r.id === selectedId) ?? filteredRequests[0] ?? requests[0] ?? null;

  const syncFromRequest = (req: NovelRequest | null) => {
    if (!req) return;
    setPriorityLevel(req.priorityLevel ?? 'normal');
    setAssignedModUid(req.assignedModeratorUid ?? '');
    setInternalNotes(req.adminNotes ?? '');
    setInfoPromptNote(req.infoRequestedNote ?? '');
    setTargetLang(req.translationTargetLanguage || 'en');
    setStyle(req.translationStyle || 'natural');
    if (req.sourceChapters.length > 0) {
      setChapterHeading(req.sourceChapters[0].title || 'Chapter 1');
      setSourceRawText(req.sourceChapters.map((c) => `${c.title}\n\n${c.rawText}`).join('\n\n'));
    } else {
      setChapterHeading('Chapter 1');
      setSourceRawText('');
    }
    setTranslatedDrafts(req.translatedChapters ?? []);
  };

  useEffect(() => {
    if (selectedRequest) {
      setSelectedId(selectedRequest.id);
      syncFromRequest(selectedRequest);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRequest?.id]);

  const handleReviewAction = async (
    action: 'approve' | 'reject' | 'request-info' | 'assign-moderator' | 'set-priority' | 'save-notes',
    overrideNote?: string
  ) => {
    if (!selectedRequest) return;
    setBusyAction(action);
    onError('');
    try {
      const res = await api.reviewNovelRequestAction(selectedRequest.id, {
        action,
        note: overrideNote ?? internalNotes,
        priorityLevel,
        assignedModeratorUid: assignedModUid || null,
      });
      onRequestsUpdated(res.requests);
      syncFromRequest(res.request);
      onFlash(`Approval Center: applied "${action}" to "${res.request.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Approval action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFetchSourceUrl = async () => {
    if (!fetchUrlInput.trim()) return;
    setFetchingUrl(true);
    onError('');
    try {
      const fetched = await api.fetchWebSource(fetchUrlInput.trim());
      setSourceRawText(fetched.rawText);
      if (fetched.title) setChapterHeading(fetched.title);
      onFlash(`Imported ${fetched.paragraphCount} paragraphs from website source.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to import source URL.');
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleRunAiTranslation = async () => {
    if (!selectedRequest) return;
    if (!sourceRawText.trim() && selectedRequest.sourceChapters.length === 0) {
      onError('Provide source chapter text or import a URL before translating.');
      return;
    }
    setBusyAction('translate');
    onError('');
    try {
      const res = await api.translateNovelRequestAdmin(selectedRequest.id, {
        targetLanguage: targetLang,
        style,
        providerId,
        rawText: sourceRawText.trim() || undefined,
        chapterTitle: chapterHeading.trim() || 'Chapter 1',
      });
      onRequestsUpdated(res.requests);
      syncFromRequest(res.request);
      onFlash(`AI translation completed for "${res.request.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'AI translation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateTranslatedParagraph = (
    chapterIdx: number,
    paragraphIdx: number,
    nextText: string
  ) => {
    setTranslatedDrafts((prev) =>
      prev.map((ch, cIdx) =>
        cIdx !== chapterIdx
          ? ch
          : {
              ...ch,
              paragraphs: ch.paragraphs.map((p, pIdx) =>
                pIdx !== paragraphIdx ? p : { ...p, translatedText: nextText }
              ),
            }
      )
    );
  };

  const handleSaveEditedDrafts = async () => {
    if (!selectedRequest) return;
    setBusyAction('save-draft');
    onError('');
    try {
      const res = await api.updateRequestAdmin(selectedRequest.id, {
        translatedChapters: translatedDrafts,
      });
      onRequestsUpdated(res.requests);
      onFlash('Saved edited AI translation drafts.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save draft edits.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublishToLibrary = async () => {
    if (!selectedRequest) return;
    setBusyAction('publish');
    onError('');
    try {
      if (translatedDrafts.length > 0) {
        await api.updateRequestAdmin(selectedRequest.id, {
          translatedChapters: translatedDrafts,
        });
      }
      const res = await api.publishNovelRequestAdmin(selectedRequest.id);
      onRequestsUpdated(res.requests);
      onFlash(`Published "${res.book.title}" directly to the Library!`);
      onBookPublished(res.book);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" data-testid="admin-section-approvals">
      {/* Left Queue */}
      <div className="lg:col-span-4 space-y-3">
        <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              Approval Queue ({filteredRequests.length})
            </h2>
            <select
              aria-label="Filter request status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as never)}
              className="rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-[11px]"
            >
              <option value="all">All Statuses</option>
              <option value="queued">Queued</option>
              <option value="info-requested">Info Requested</option>
              <option value="approved">Approved</option>
              <option value="translated-review">Translated Review</option>
              <option value="published">Published</option>
              <option value="declined">Declined</option>
            </select>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto">
            {filteredRequests.map((req, idx) => {
              const active = req.id === selectedRequest?.id;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(req.id);
                    syncFromRequest(req);
                  }}
                  className={`flex w-full items-start gap-3 rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#1E3A8A] bg-[#1E3A8A]/8 dark:border-[#60A5FA] dark:bg-[#2563EB]/15'
                      : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316]'
                  }`}
                >
                  <CoverArtFrame src={req.coverArtUrl} title={req.title} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[10px] font-code text-[#57534E] dark:text-[#A19E95]">
                      <span>
                        #{idx + 1} · {req.priorityLevel ?? 'normal'}
                      </span>
                      <span>{req.priorityScore} pts</span>
                    </div>
                    <p className="truncate font-reading text-sm font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                      {req.title}
                    </p>
                    <p className="truncate text-[11px] text-[#57534E] dark:text-[#A19E95]">
                      {req.author} · {req.status}
                    </p>
                    {req.assignedModeratorEmail && (
                      <p className="truncate text-[10px] text-[#1E3A8A] dark:text-[#93C5FD]">
                        Mod: {req.assignedModeratorEmail}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right Unified Review & Workbench */}
      <div className="lg:col-span-8">
        {!selectedRequest ? (
          <div className="rounded-xl border border-dashed border-[#D6CEBE] p-10 text-center text-sm text-[#57534E]">
            Select a novel submission on the left to review, assign, translate, and publish.
          </div>
        ) : (
          <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-6 space-y-6">
            {/* Request Summary */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start border-b border-[#E5DFD3] dark:border-[#2D3139] pb-5">
              <CoverArtFrame
                src={selectedRequest.coverArtUrl}
                title={selectedRequest.title}
                author={selectedRequest.author}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E] dark:text-[#A19E95]">
                  <span>
                    {LANGUAGE_LABELS[selectedRequest.sourceLanguage]} ·{' '}
                    {WORK_FORMAT_LABELS[selectedRequest.workFormat ?? 'webnovel']} ·{' '}
                    {selectedRequest.category}
                  </span>
                  <span className="font-code font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                    {selectedRequest.priorityScore} pts ({selectedRequest.goldVotes} Gold ·{' '}
                    {selectedRequest.silverVotes} Silver)
                  </span>
                </div>
                <h2 className="mt-1 font-reading text-2xl font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                  {selectedRequest.title}
                </h2>
                <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                  {selectedRequest.author} · Status:{' '}
                  <strong className="uppercase">{selectedRequest.status}</strong> · Submitted by{' '}
                  {selectedRequest.submittedByName}
                </p>
                <p className="mt-2 text-sm text-[#57534E] dark:text-[#C7C4BA]">
                  {selectedRequest.summary}
                </p>
              </div>
            </div>

            {/* Review Decision, Priority, Assigned Moderator & Internal Notes */}
            <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleReviewAction('approve')}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleReviewAction('request-info', infoPromptNote)}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 cursor-pointer"
                >
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Request Info</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleReviewAction('reject')}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Decline</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#57534E]">
                    Editorial Priority Level
                  </label>
                  <div className="mt-1 flex gap-2">
                    <select
                      aria-label="Priority level"
                      value={priorityLevel}
                      onChange={(e) => setPriorityLevel(e.target.value as NovelRequestPriority)}
                      className="min-h-[44px] sm:min-h-0 flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleReviewAction('set-priority')}
                      className="min-h-[44px] sm:min-h-0 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#57534E]">
                    Assigned Moderator / Staff
                  </label>
                  <div className="mt-1 flex gap-2">
                    <select
                      aria-label="Assigned moderator"
                      value={assignedModUid}
                      onChange={(e) => setAssignedModUid(e.target.value)}
                      className="flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Unassigned</option>
                      {staffUsers.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} ({u.role})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleReviewAction('assign-moderator')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      <UserCheck className="h-3 w-3" aria-hidden="true" />
                      <span>Assign</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#57534E]">
                    Request Additional Info Prompt
                  </label>
                  <input
                    type="text"
                    value={infoPromptNote}
                    onChange={(e) => setInfoPromptNote(e.target.value)}
                    placeholder="e.g., Clarify original publisher license URL..."
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#57534E]">
                    Internal Editorial Notes
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder="Staff-only verification or translation notes..."
                      className="flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleReviewAction('save-notes')}
                      className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Preserved AI Translation & Publishing Workbench */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="admin-source-text"
                  className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]"
                >
                  Source Manuscript / Chapter Draft
                </label>
                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                  <Globe className="h-3.5 w-3.5 text-[#78716C] shrink-0" aria-hidden="true" />
                  <input
                    type="url"
                    aria-label="Fetch source URL"
                    value={fetchUrlInput}
                    onChange={(e) => setFetchUrlInput(e.target.value)}
                    placeholder="https://authorized-source.org/ch1"
                    className="min-h-[38px] sm:min-h-0 flex-1 w-full sm:w-52 rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={fetchingUrl || !fetchUrlInput.trim()}
                    onClick={() => void handleFetchSourceUrl()}
                    className="min-h-[38px] sm:min-h-0 rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-3 py-1 text-xs font-medium hover:border-[#1E3A8A] disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {fetchingUrl ? 'Fetching...' : 'Fetch URL'}
                  </button>
                </div>
              </div>

              <textarea
                id="admin-source-text"
                rows={6}
                value={sourceRawText}
                onChange={(e) => setSourceRawText(e.target.value)}
                placeholder="Paste original chapters or fetch from URL above..."
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 font-reading text-sm text-[#1C1917] dark:text-[#ECEAE4]"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
                <div>
                  <label htmlFor="admin-target-lang" className="block text-[11px] text-[#57534E]">
                    Target Language
                  </label>
                  <select
                    id="admin-target-lang"
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value as LanguageCode)}
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
                  >
                    {Object.entries(LANGUAGE_LABELS).map(([c, l]) => (
                      <option key={c} value={c}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-style" className="block text-[11px] text-[#57534E]">
                    Prose Style
                  </label>
                  <select
                    id="admin-style"
                    value={style}
                    onChange={(e) => setStyle(e.target.value as TranslationStyle)}
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
                  >
                    {Object.entries(TRANSLATION_STYLE_LABELS).map(([c, l]) => (
                      <option key={c} value={c}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-provider" className="block text-[11px] text-[#57534E]">
                    AI Engine
                  </label>
                  <select
                    id="admin-provider"
                    value={providerId}
                    onChange={(e) => setProviderId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
                  >
                    {providers.map((p) => (
                      <option key={p.id} value={p.id} disabled={!p.available}>
                        {p.name} {!p.available ? '(Key Unset)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={busyAction === 'translate'}
                  onClick={() => void handleRunAiTranslation()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busyAction === 'translate' ? 'Translating...' : 'Translate with AI'}</span>
                </button>
              </div>
            </div>

            {translatedDrafts.length > 0 && (
              <div className="space-y-4 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-reading text-lg font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                      Translated Draft Review ({translatedDrafts.length} chapter
                      {translatedDrafts.length === 1 ? '' : 's'})
                    </h3>
                    <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                      Polish any paragraph before publishing directly to the public Library.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction === 'save-draft'}
                    onClick={() => void handleSaveEditedDrafts()}
                    className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium hover:border-[#1E3A8A] cursor-pointer"
                  >
                    {busyAction === 'save-draft' ? 'Saving...' : 'Save Edits'}
                  </button>
                </div>

                <div className="space-y-4 max-h-[340px] overflow-y-auto pr-1">
                  {translatedDrafts.map((ch, cIdx) => (
                    <div
                      key={`${ch.chapterNumber}-${ch.title}`}
                      className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD]">
                        <span>
                          Ch. {ch.chapterNumber}: {ch.title}
                        </span>
                        <span className="font-code text-[11px] text-[#57534E]">
                          {ch.providerLabel}
                        </span>
                      </div>
                      {ch.paragraphs.map((p, pIdx) => (
                        <div key={p.paragraphIndex} className="space-y-1.5">
                          <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                            {p.originalText}
                          </p>
                          <textarea
                            rows={2}
                            value={p.translatedText}
                            onChange={(e) =>
                              handleUpdateTranslatedParagraph(cIdx, pIdx, e.target.value)
                            }
                            className="w-full rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 font-reading text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-4">
                  {selectedRequest.publishedBookId ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('library')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white cursor-pointer"
                    >
                      <BookCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Published · Open Library</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction === 'publish'}
                      onClick={() => void handlePublishToLibrary()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 dark:bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <BookCheck className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {busyAction === 'publish'
                          ? 'Publishing to Library...'
                          : 'Approve & Publish to Library'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Complete Action History */}
            {(selectedRequest.actionHistory?.length ?? 0) > 0 && (
              <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Action History</span>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {selectedRequest.actionHistory?.map((act) => (
                    <div
                      key={act.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FAF8F5] dark:bg-[#121316] px-3 py-1.5 text-[11px]"
                    >
                      <span>
                        <strong className="uppercase">{act.action}</strong> by {act.actorEmail}
                        {act.note ? ` — ${act.note}` : ''}
                      </span>
                      <span className="font-code text-[10px] text-[#78716C]">
                        {new Date(act.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
