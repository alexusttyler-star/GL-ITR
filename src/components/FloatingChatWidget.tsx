import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ExternalLink,
  FileText,
  LogIn,
  Mail,
  MessageCircle,
  Minimize2,
  Plus,
  Send,
  Star,
  Users,
  X,
} from 'lucide-react';
import type {
  BookSummary,
  ChatGroup,
  ChatMessage,
  CoinWallet,
  DirectMessageItem,
  DirectMessageThread,
  PageCommentKind,
  PageCommentRecord,
  UserNotificationItem,
} from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import { censorProfanityText } from '../../shared/contentModeration';
import { resolveChatBubbleSwipeAction, type ChatBubbleSwipeSurface } from '../../shared/liveChat';
import { api, getClientSessionId } from '../services/api';
import { BookShareCard } from './community/BookShareCard';
import { CommentThreadCard, emitPageCommentsUpdated } from './PageCommentsSection';
import type { AppRoute } from './TopBar';

type BubbleSidebarTab = 'groups' | 'page-comments' | 'dms' | 'alerts';

interface FloatingChatWidgetProps {
  route: AppRoute;
  unreadCount: number;
  books: BookSummary[];
  activeBookId: string | null;
  activeChapterId: string | null;
  wallet?: CoinWallet | null;
  censorProfanity?: boolean;
  readerBottomBarActive?: boolean;
  onOpenBook?: (bookId: string, chapterNumber?: number | null) => void;
  onOpenAuth?: () => void;
  onOpenFullCommunity: () => void;
}

/**
 * Compact, rounded Floating Chat Bubble constrained to at most 50% viewport height
 * with a left icon rail for Group Chat, Page Comments, Direct Messages, and Site Notifications.
 * Clicking Expand to Community Hub closes the bubble and navigates to /community.
 */
const CHAT_BUBBLE_EDGE_HIDDEN_KEY = 'glitr_chat_bubble_edge_hidden';

export function FloatingChatWidget({
  route,
  unreadCount,
  books,
  activeBookId,
  activeChapterId,
  wallet,
  censorProfanity = true,
  readerBottomBarActive = false,
  onOpenBook,
  onOpenAuth,
  onOpenFullCommunity,
}: FloatingChatWidgetProps) {
  const { user } = useAuth();
  const actorUid = user?.uid ?? getClientSessionId();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isEdgeHidden, setIsEdgeHidden] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(CHAT_BUBBLE_EDGE_HIDDEN_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [activeDragSurface, setActiveDragSurface] = useState<ChatBubbleSwipeSurface | null>(null);
  const dragSessionRef = useRef<{
    surface: ChatBubbleSwipeSurface;
    startX: number;
    startY: number;
    mode: 'pointer' | 'touch';
    pointerId?: number;
  } | null>(null);
  const suppressedClickRef = useRef(false);
  const [sidebarTab, setSidebarTab] = useState<BubbleSidebarTab>('groups');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(CHAT_BUBBLE_EDGE_HIDDEN_KEY, isEdgeHidden ? 'true' : 'false');
    } catch {
      // Ignore storage quota / privacy mode restrictions
    }
  }, [isEdgeHidden]);

  const beginSwipeDrag = useCallback(
    (
      surface: ChatBubbleSwipeSurface,
      clientX: number,
      clientY: number,
      mode: 'pointer' | 'touch',
      pointerId?: number
    ) => {
      dragSessionRef.current = { surface, startX: clientX, startY: clientY, mode, pointerId };
      setActiveDragSurface(surface);
      suppressedClickRef.current = false;
    },
    []
  );

  const updateSwipeDrag = useCallback((clientX: number, clientY: number) => {
    const sess = dragSessionRef.current;
    if (!sess) return;
    const deltaX = clientX - sess.startX;
    const deltaY = clientY - sess.startY;
    if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) {
      suppressedClickRef.current = true;
    }
    if (sess.surface === 'edge-restore') {
      setDragOffsetX(deltaX < 0 ? Math.max(-72, deltaX) : 0);
    } else {
      setDragOffsetX(deltaX > 0 ? Math.min(120, deltaX) : 0);
    }
  }, []);

  const endSwipeDrag = useCallback((clientX: number, clientY: number) => {
    const sess = dragSessionRef.current;
    if (!sess) return;
    dragSessionRef.current = null;
    setActiveDragSurface(null);
    setDragOffsetX(0);

    const deltaX = clientX - sess.startX;
    const deltaY = clientY - sess.startY;
    const action = resolveChatBubbleSwipeAction({
      surface: sess.surface,
      deltaX,
      deltaY,
    });
    if (action === 'hide-to-edge') {
      suppressedClickRef.current = true;
      setIsOpen(false);
      setIsMinimized(false);
      setIsEdgeHidden(true);
    } else if (action === 'restore-from-edge') {
      suppressedClickRef.current = true;
      setIsEdgeHidden(false);
    } else if (Math.abs(deltaX) > 6) {
      suppressedClickRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!activeDragSurface || typeof window === 'undefined') return;
    const handlePointerMove = (e: PointerEvent) => {
      const sess = dragSessionRef.current;
      if (!sess || sess.mode !== 'pointer') return;
      if (sess.pointerId !== undefined && e.pointerId !== sess.pointerId) return;
      updateSwipeDrag(e.clientX, e.clientY);
    };
    const handlePointerUp = (e: PointerEvent) => {
      const sess = dragSessionRef.current;
      if (!sess || sess.mode !== 'pointer') return;
      if (sess.pointerId !== undefined && e.pointerId !== sess.pointerId) return;
      endSwipeDrag(e.clientX, e.clientY);
    };
    const handlePointerCancel = () => {
      dragSessionRef.current = null;
      setActiveDragSurface(null);
      setDragOffsetX(0);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [activeDragSurface, updateSwipeDrag, endSwipeDrag]);

  // Groups state
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [shareBookId, setShareBookId] = useState('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Page comments state
  const [selectedBookId, setSelectedBookId] = useState<string>('');
  const [pageComments, setPageComments] = useState<PageCommentRecord[]>([]);
  const [pageKindFilter, setPageKindFilter] = useState<'all' | PageCommentKind>('all');
  const [pageDraftKind, setPageDraftKind] = useState<PageCommentKind>('comment');
  const [pageDraftRating, setPageDraftRating] = useState<number>(5);
  const [pageDraft, setPageDraft] = useState('');

  // Private DMs state
  const [dmThreads, setDmThreads] = useState<DirectMessageThread[]>([]);
  const [activeDmThreadId, setActiveDmThreadId] = useState<string>('');
  const [dmMessages, setDmMessages] = useState<DirectMessageItem[]>([]);
  const [dmDraft, setDmDraft] = useState('');
  const [showNewDmForm, setShowNewDmForm] = useState(false);
  const [newDmRecipientUid, setNewDmRecipientUid] = useState('');
  const [newDmRecipientName, setNewDmRecipientName] = useState('');

  // Alerts/notifications
  const [notifications, setNotifications] = useState<UserNotificationItem[]>([]);

  const readerChapterByBookId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const b of books) {
      map[b.id] = b.progress?.chapterNumber ?? 1;
    }
    return map;
  }, [books]);

  useEffect(() => {
    if (route === 'reader' || route === 'community') {
      setIsOpen(false);
    }
    if (route === 'reader') {
      setSidebarTab('page-comments');
    }
  }, [route]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const effectiveBook =
    books.find((b) => b.id === (activeBookId || selectedBookId)) ?? books[0] ?? null;
  const effectiveBookId = effectiveBook?.id ?? '';
  const effectiveChapterId =
    (activeBookId && effectiveBook?.id === activeBookId ? activeChapterId : null) ??
    effectiveBook?.progress.chapterId ??
    effectiveBook?.chaptersMeta[0]?.id ??
    '';
  const effectiveChapterNumber =
    effectiveBook?.chaptersMeta.find((c) => c.id === effectiveChapterId)?.chapterNumber ??
    effectiveBook?.progress.chapterNumber ??
    1;

  useEffect(() => {
    if (!selectedBookId && books.length > 0) {
      setSelectedBookId(activeBookId || books[0].id);
    }
  }, [activeBookId, books, selectedBookId]);

  const loadCommunityOverview = useCallback(async () => {
    try {
      const res = await api.getCommunityOverview();
      setGroups(res.groups);
      setDmThreads(res.dmThreads);
      setNotifications(res.notifications);
      const firstGroupId = activeGroupId || res.groups[0]?.id || '';
      setActiveGroupId(firstGroupId);
      if (firstGroupId) {
        try {
          const m = await api.getGroupMessages(firstGroupId);
          setMessages(m.messages);
        } catch {
          setMessages([]);
        }
      }
      const firstDmId = activeDmThreadId || res.dmThreads[0]?.id || '';
      setActiveDmThreadId(firstDmId);
      if (firstDmId && user) {
        try {
          const dm = await api.getDmMessages(firstDmId);
          setDmMessages(dm.messages);
        } catch {
          setDmMessages([]);
        }
      }
    } catch {
      // Ignore transient load errors in quick widget
    }
  }, [activeGroupId, activeDmThreadId, user]);

  const loadPageComments = useCallback(async () => {
    if (!effectiveBookId) return;
    try {
      const res = await api.getPageComments(effectiveBookId, {
        chapterId: effectiveChapterId || undefined,
      });
      setPageComments(res.comments);
    } catch {
      setPageComments([]);
    }
  }, [effectiveBookId, effectiveChapterId]);

  useEffect(() => {
    if (!isOpen) return;
    void loadCommunityOverview();
    void loadPageComments();
  }, [isOpen, loadCommunityOverview, loadPageComments]);

  useEffect(() => {
    if (!isOpen || !activeGroupId) return;
    void api
      .getGroupMessages(activeGroupId)
      .then((m) => setMessages(m.messages))
      .catch(() => setMessages([]));
  }, [isOpen, activeGroupId]);

  useEffect(() => {
    if (!isOpen || !activeDmThreadId || !user) return;
    void api
      .getDmMessages(activeDmThreadId)
      .then((res) => setDmMessages(res.messages))
      .catch(() => setDmMessages([]));
  }, [isOpen, activeDmThreadId, user]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = () => {
      if (isOpen) {
        void loadPageComments();
      }
    };
    const identityHandler = () => {
      if (isOpen) {
        void loadCommunityOverview();
        void loadPageComments();
      }
    };
    window.addEventListener('glitr:page-comments-updated', handler);
    window.addEventListener('glitr:identity-updated', identityHandler);
    return () => {
      window.removeEventListener('glitr:page-comments-updated', handler);
      window.removeEventListener('glitr:identity-updated', identityHandler);
    };
  }, [isOpen, loadCommunityOverview, loadPageComments]);

  if (route === 'community') {
    return null;
  }

  const handleOpenCommunityHub = () => {
    setIsOpen(false);
    onOpenFullCommunity();
  };

  const handleQuickSend = async () => {
    if (!user) {
      onOpenAuth?.();
      return;
    }
    if (!activeGroupId || (!draft.trim() && !shareBookId)) return;
    setErrMsg(null);
    try {
      const res = await api.sendGroupMessage(activeGroupId, {
        text: draft.trim() || 'Shared a book recommendation.',
        shareBookId: shareBookId || null,
      });
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
      setShareBookId('');
    } catch (err) {
      setErrMsg(
        err instanceof Error ? err.message : 'Join the group in Community first to send messages.'
      );
    }
  };

  const handlePostPageComment = async () => {
    if (!effectiveBookId || !effectiveChapterId || !pageDraft.trim()) return;
    setErrMsg(null);
    try {
      const res = await api.createPageComment(effectiveBookId, {
        chapterId: effectiveChapterId,
        chapterNumber: effectiveChapterNumber,
        kind: pageDraftKind,
        targetType: 'page',
        rating: pageDraftKind === 'review' ? pageDraftRating : null,
        text: pageDraft.trim(),
      });
      setPageComments((prev) => [res.comment, ...prev]);
      setPageDraft('');
      emitPageCommentsUpdated(effectiveBookId, effectiveChapterId);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to post page comment.');
    }
  };

  const handleSendDm = async () => {
    if (!user) {
      onOpenAuth?.();
      return;
    }
    if (!dmDraft.trim()) return;
    setErrMsg(null);
    try {
      if (showNewDmForm) {
        if (!newDmRecipientUid.trim()) {
          setErrMsg('Enter a recipient reader ID.');
          return;
        }
        const res = await api.sendDirectMessage({
          recipientUid: newDmRecipientUid.trim(),
          recipientName: newDmRecipientName.trim() || newDmRecipientUid.trim(),
          text: dmDraft.trim(),
        });
        setDmThreads((prev) => [
          res.thread,
          ...prev.filter((t) => t.id !== res.thread.id),
        ]);
        setActiveDmThreadId(res.thread.id);
        setDmMessages((prev) => [...prev, res.message]);
        setShowNewDmForm(false);
        setNewDmRecipientUid('');
        setNewDmRecipientName('');
        setDmDraft('');
        return;
      }

      if (!activeDmThreadId) return;
      const res = await api.sendDirectMessage({
        threadId: activeDmThreadId,
        text: dmDraft.trim(),
      });
      setDmMessages((prev) => [...prev, res.message]);
      setDmDraft('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to send direct message.');
    }
  };

  const launcherBottomClass =
    route === 'reader'
      ? readerBottomBarActive
        ? 'bottom-[164px] sm:bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'
        : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'
      : 'bottom-[calc(4.1rem+env(safe-area-inset-bottom))] md:bottom-5';

  if (!isOpen && isEdgeHidden) {
    return (
      <button
        type="button"
        onPointerDown={(e) => {
          if (e.pointerType === 'touch') return;
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          beginSwipeDrag('edge-restore', e.clientX, e.clientY, 'pointer', e.pointerId);
        }}
        onTouchStart={(e) => {
          if (dragSessionRef.current) return;
          const t = e.touches[0];
          if (t) beginSwipeDrag('edge-restore', t.clientX, t.clientY, 'touch');
        }}
        onTouchMove={(e) => {
          if (dragSessionRef.current?.mode !== 'touch') return;
          const t = e.touches[0];
          if (t) updateSwipeDrag(t.clientX, t.clientY);
        }}
        onTouchEnd={(e) => {
          if (dragSessionRef.current?.mode !== 'touch') return;
          const t = e.changedTouches[0];
          if (t) endSwipeDrag(t.clientX, t.clientY);
        }}
        onTouchCancel={() => {
          if (dragSessionRef.current?.mode === 'touch') {
            dragSessionRef.current = null;
            setActiveDragSurface(null);
            setDragOffsetX(0);
          }
        }}
        onClick={() => {
          if (suppressedClickRef.current) {
            suppressedClickRef.current = false;
            return;
          }
          setIsEdgeHidden(false);
        }}
        style={{
          touchAction: 'none',
          transform:
            activeDragSurface === 'edge-restore' && dragOffsetX < 0
              ? `translateX(${dragOffsetX}px)`
              : undefined,
        }}
        data-testid="floating-chat-edge-restore"
        aria-label="Show Community Chat Bubble"
        title="Click or swipe left to restore chat bubble"
        className={`fixed right-0 z-30 inline-flex items-center gap-1 rounded-l-full rounded-r-none border border-r-0 border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 shadow-lg backdrop-blur-sm select-none ${
          activeDragSurface === 'edge-restore' ? '' : 'transition-all hover:pr-2.5'
        } cursor-pointer ${launcherBottomClass} min-h-[44px] pl-2 pr-1.5 py-2 text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]`}
      >
        <ChevronLeft
          className="h-3.5 w-3.5 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
          aria-hidden="true"
        />
        <MessageCircle
          className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
          aria-hidden="true"
        />
        {unreadCount > 0 && (
          <span className="rounded-full bg-[#1E3A8A] dark:bg-[#2563EB] px-1.5 py-0.5 font-code text-[10px] font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </button>
    );
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onPointerDown={(e) => {
          if (e.pointerType === 'touch') return;
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          beginSwipeDrag('launcher', e.clientX, e.clientY, 'pointer', e.pointerId);
        }}
        onTouchStart={(e) => {
          if (dragSessionRef.current) return;
          const t = e.touches[0];
          if (t) beginSwipeDrag('launcher', t.clientX, t.clientY, 'touch');
        }}
        onTouchMove={(e) => {
          if (dragSessionRef.current?.mode !== 'touch') return;
          const t = e.touches[0];
          if (t) updateSwipeDrag(t.clientX, t.clientY);
        }}
        onTouchEnd={(e) => {
          if (dragSessionRef.current?.mode !== 'touch') return;
          const t = e.changedTouches[0];
          if (t) endSwipeDrag(t.clientX, t.clientY);
        }}
        onTouchCancel={() => {
          if (dragSessionRef.current?.mode === 'touch') {
            dragSessionRef.current = null;
            setActiveDragSurface(null);
            setDragOffsetX(0);
          }
        }}
        onClick={() => {
          if (suppressedClickRef.current) {
            suppressedClickRef.current = false;
            return;
          }
          setIsOpen(true);
          setIsMinimized(false);
          if (route === 'reader') {
            setSidebarTab('page-comments');
          }
        }}
        style={{
          touchAction: 'none',
          transform:
            activeDragSurface === 'launcher' && dragOffsetX > 0
              ? `translateX(${dragOffsetX}px)`
              : undefined,
          opacity:
            activeDragSurface === 'launcher' && dragOffsetX > 0
              ? Math.max(0.3, 1 - dragOffsetX / 110)
              : undefined,
        }}
        data-testid="floating-chat-launcher"
        aria-label="Open Community Chat Bubble (swipe right to hide to edge)"
        title="Click to open chat · Swipe right to hide to edge"
        className={`fixed z-30 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 shadow-lg backdrop-blur-sm select-none ${
          activeDragSurface === 'launcher' && dragOffsetX > 0 ? '' : 'transition-all hover:scale-105'
        } cursor-grab active:cursor-grabbing ${
          route === 'reader'
            ? `${launcherBottomClass} right-3 h-10 px-3 text-xs opacity-85 hover:opacity-100`
            : `${launcherBottomClass} right-3 sm:right-4 min-h-[42px] min-w-[42px] px-3 min-[380px]:px-3.5 py-2 text-xs font-medium`
        } text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]`}
      >
        <MessageCircle
          className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
          aria-hidden="true"
        />
        <span className={route === 'reader' ? 'hidden sm:inline' : 'hidden min-[380px]:inline'}>Chat</span>
        {unreadCount > 0 && (
          <span className="rounded-full bg-[#1E3A8A] dark:bg-[#2563EB] px-1.5 py-0.5 font-code text-[10px] font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </button>
    );
  }

  const sidebarItems: Array<{
    id: BubbleSidebarTab;
    label: string;
    icon: typeof Users;
    badge?: number;
  }> = [
    { id: 'groups', label: 'Group Chat', icon: Users },
    {
      id: 'page-comments',
      label: 'Page Comments',
      icon: FileText,
      badge: pageComments.length > 0 ? pageComments.length : undefined,
    },
    {
      id: 'dms',
      label: 'Direct Messages',
      icon: Mail,
      badge: dmThreads.length > 0 ? dmThreads.length : undefined,
    },
    {
      id: 'alerts',
      label: 'Site Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
  ];

  const activeTabTitle =
    sidebarTab === 'groups'
      ? 'Group Chat'
      : sidebarTab === 'page-comments'
        ? 'Page Comments'
        : sidebarTab === 'dms'
          ? 'Direct Messages'
          : 'Site Notifications';

  const visiblePageComments =
    pageKindFilter === 'all'
      ? pageComments
      : pageComments.filter((c) => c.kind === pageKindFilter);

  return (
    <aside
      aria-label="Floating Community Chat"
      data-testid="floating-chat-window"
      style={{
        transform:
          activeDragSurface === 'window-header' && dragOffsetX > 0
            ? `translateX(${dragOffsetX}px)`
            : undefined,
        opacity:
          activeDragSurface === 'window-header' && dragOffsetX > 0
            ? Math.max(0.4, 1 - dragOffsetX / 150)
            : undefined,
      }}
      className={`fixed z-40 right-3 md:right-4 ${
        route === 'reader'
          ? 'bottom-3 md:bottom-4'
          : 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4'
      } border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] shadow-2xl flex flex-col overflow-hidden rounded-3xl ${
        activeDragSurface === 'window-header' ? '' : 'transition-all'
      } ${
        isMinimized
          ? 'w-64'
          : route === 'reader'
            ? 'w-[min(calc(100vw-1.5rem),360px)] sm:w-[390px] h-[min(44vh,360px)] max-h-[calc(100vh-5rem)]'
            : 'w-[min(calc(100vw-1.5rem),360px)] sm:w-[390px] h-[min(42vh,360px)] max-h-[calc(100vh-9.25rem)] md:max-h-[calc(100vh-5.5rem)]'
      }`}
    >
      {/* Bubble Header (swipe right to dock chat to edge) */}
      <div
        data-testid="floating-chat-header"
        onPointerDown={(e) => {
          if (e.pointerType === 'touch') return;
          if ((e.target as HTMLElement | null)?.closest('button')) return;
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          beginSwipeDrag('window-header', e.clientX, e.clientY, 'pointer', e.pointerId);
        }}
        onTouchStart={(e) => {
          if ((e.target as HTMLElement | null)?.closest('button')) return;
          if (dragSessionRef.current) return;
          const t = e.touches[0];
          if (t) beginSwipeDrag('window-header', t.clientX, t.clientY, 'touch');
        }}
        onTouchMove={(e) => {
          if (dragSessionRef.current?.mode !== 'touch') return;
          const t = e.touches[0];
          if (t) updateSwipeDrag(t.clientX, t.clientY);
        }}
        onTouchEnd={(e) => {
          if (dragSessionRef.current?.mode !== 'touch') return;
          const t = e.changedTouches[0];
          if (t) endSwipeDrag(t.clientX, t.clientY);
        }}
        style={{ touchAction: 'none' }}
        className="flex items-center justify-between gap-2 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3.5 py-2 shrink-0 select-none cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-2 min-w-0">
          <MessageCircle
            className="h-4 w-4 shrink-0 text-[#1E3A8A] dark:text-[#93C5FD]"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold truncate">{activeTabTitle}</span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized((prev) => !prev)}
            aria-label={isMinimized ? 'Restore chat' : 'Minimize chat'}
            data-testid="floating-chat-minimize-btn"
            className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-full text-[#57534E] hover:bg-[#E5DFD3]/50 dark:hover:bg-[#22252B] cursor-pointer"
          >
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close floating chat"
            data-testid="floating-chat-close-btn"
            className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-full text-[#57534E] hover:bg-[#E5DFD3]/50 dark:hover:bg-[#22252B] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <div className="flex flex-1 min-h-0">
          {/* Left Icon Sidebar */}
          <nav
            aria-label="Chat bubble sections"
            data-testid="floating-chat-sidebar"
            className="w-12 shrink-0 flex flex-col items-center justify-between gap-2 overflow-y-auto no-scrollbar border-r border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#F5F2EB] sepia:bg-[#EFE5CC] dark:bg-[#14161A] py-2 px-1"
          >
            <div className="flex flex-col items-center gap-1 shrink-0">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = sidebarTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setErrMsg(null);
                      setSidebarTab(item.id);
                    }}
                    title={item.label}
                    aria-label={item.label}
                    aria-pressed={active}
                    data-testid={`chat-sidebar-tab-${item.id}`}
                    className={`relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-2xl transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white shadow-sm'
                        : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#E5DFD3]/70 dark:hover:bg-[#22252B]'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.badge !== undefined && (
                      <span className="absolute -top-1 -right-1 rounded-full bg-[#1C1917] dark:bg-[#ECEAE4] px-1 text-[9px] font-bold text-white dark:text-[#121316] leading-tight">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleOpenCommunityHub}
              title="Expand to Community Hub"
              aria-label="Expand to Community Hub"
              data-testid="chat-sidebar-full-hub"
              className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-2xl text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] hover:bg-[#E5DFD3]/70 dark:hover:bg-[#22252B] cursor-pointer"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </button>
          </nav>

          {/* Main Active Content Area */}
          <div className="flex flex-1 flex-col min-w-0 min-h-0">
            {/* TAB 1: GROUP CHAT */}
            {sidebarTab === 'groups' && (
              <>
                {groups.length > 0 && (
                  <div className="border-b border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 flex items-center gap-1.5 shrink-0">
                    <select
                      aria-label="Active floating chat group"
                      value={activeGroupId}
                      onChange={(e) => setActiveGroupId(e.target.value)}
                      className="flex-1 min-w-0 rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-xs"
                    >
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleOpenCommunityHub}
                      className="shrink-0 text-[10px] font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:underline cursor-pointer"
                    >
                      Full Room
                    </button>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-xs">
                  {messages.slice(-8).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 space-y-1.5"
                    >
                      <div>
                        <span className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                          {m.senderName}:{' '}
                        </span>
                        <span className="text-[#57534E] dark:text-[#A19E95]">
                          {m.isSpoilerTagged || m.chapterNumber
                            ? '[Spoiler-protected — open Community Hub to view]'
                            : censorProfanityText(m.text, censorProfanity)}
                        </span>
                      </div>
                      {m.bookShare && (
                        <BookShareCard
                          bookShare={m.bookShare}
                          readerChapterByBookId={readerChapterByBookId}
                          compact
                          onOpenSharedBook={(bookId, chapterNum) => {
                            setIsOpen(false);
                            onOpenBook?.(bookId, chapterNum);
                          }}
                        />
                      )}
                    </div>
                  ))}
                  {messages.length === 0 && (
                    <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                      Select a room above or expand to the full Community Hub.
                    </p>
                  )}
                  {errMsg && <p className="text-[11px] text-red-600 dark:text-red-300">{errMsg}</p>}
                </div>

                {!user ? (
                  <div className="flex items-center justify-between gap-2 border-t border-[#E5DFD3] dark:border-[#2D3139] px-3 py-2 text-[11px] shrink-0">
                    <span className="text-[#57534E] dark:text-[#A19E95]">
                      Sign in to chat or share books.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onOpenAuth?.();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                    >
                      <LogIn className="h-3 w-3" aria-hidden="true" />
                      <span>Sign In</span>
                    </button>
                  </div>
                ) : (
                  <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] p-2 space-y-1.5 shrink-0">
                    {books.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <BookOpen className="h-3 w-3 text-[#57534E] shrink-0" aria-hidden="true" />
                        <select
                          aria-label="Attach book recommendation"
                          value={shareBookId}
                          onChange={(e) => setShareBookId(e.target.value)}
                          className="flex-1 min-w-0 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-[10px]"
                        >
                          <option value="">Share a book (optional)...</option>
                          {books.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleQuickSend();
                          }
                        }}
                        placeholder="Quick room message..."
                        aria-label="Quick room message"
                        className="flex-1 min-w-0 rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={!draft.trim() && !shareBookId}
                        onClick={() => void handleQuickSend()}
                        aria-label="Send quick message"
                        className="inline-flex items-center justify-center rounded-xl bg-[#1E3A8A] dark:bg-[#2563EB] px-2.5 py-1.5 text-white disabled:opacity-45 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: CURRENT NOVEL PAGE COMMENTS & REVIEWS */}
            {sidebarTab === 'page-comments' && (
              <>
                <div className="border-b border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 space-y-1.5 shrink-0">
                  {activeBookId ? (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-[#1C1917] dark:text-[#ECEAE4] truncate">
                        {effectiveBook?.title ?? 'Current Novel'}
                      </span>
                      <span className="shrink-0 rounded-md bg-[#FAF8F5] dark:bg-[#121316] px-1.5 py-0.5 text-[10px] text-[#57534E] dark:text-[#A19E95]">
                        Ch. {effectiveChapterNumber}
                      </span>
                    </div>
                  ) : (
                    books.length > 0 && (
                      <select
                        aria-label="Select book for page comments"
                        value={effectiveBookId}
                        onChange={(e) => setSelectedBookId(e.target.value)}
                        className="w-full rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-[11px]"
                      >
                        {books.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title}
                          </option>
                        ))}
                      </select>
                    )
                  )}

                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <div className="flex items-center gap-1">
                      {(['all', 'comment', 'review'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setPageKindFilter(k)}
                          className={`rounded-lg px-2 py-0.5 font-medium capitalize cursor-pointer ${
                            pageKindFilter === k
                              ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                              : 'bg-[#FAF8F5] dark:bg-[#121316] text-[#57534E] dark:text-[#A19E95]'
                          }`}
                        >
                          {k === 'all' ? 'All' : k === 'comment' ? 'Comments' : 'Reviews'}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPageDraftKind((prev) => (prev === 'comment' ? 'review' : 'comment'))
                      }
                      className="text-[10px] font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:underline cursor-pointer"
                    >
                      Mode: {pageDraftKind === 'review' ? 'Review' : 'Comment'}
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-xs">
                  {visiblePageComments.length === 0 ? (
                    <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                      No page comments yet for this chapter. Share one below!
                    </p>
                  ) : (
                    visiblePageComments.map((item) => (
                      <CommentThreadCard
                        key={item.id}
                        comment={item}
                        actorUid={actorUid}
                        compact
                        censorProfanity={censorProfanity}
                        onUpdated={(updated) =>
                          setPageComments((prev) =>
                            prev.map((c) => (c.id === updated.id ? updated : c))
                          )
                        }
                      />
                    ))
                  )}
                  {errMsg && <p className="text-[11px] text-red-600 dark:text-red-300">{errMsg}</p>}
                </div>

                <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] p-2 space-y-1.5 shrink-0">
                  {pageDraftKind === 'review' && (
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[#57534E] dark:text-[#A19E95]">Page Rating:</span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setPageDraftRating(star)}
                            aria-label={`Rate ${star} stars`}
                            className="p-0.5 cursor-pointer"
                          >
                            <Star
                              className={`h-3 w-3 ${
                                pageDraftRating >= star
                                  ? 'fill-[#1E3A8A] text-[#1E3A8A] dark:fill-[#60A5FA] dark:text-[#60A5FA]'
                                  : 'text-[#A8A29E]'
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={pageDraft}
                      onChange={(e) => setPageDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handlePostPageComment();
                        }
                      }}
                      placeholder={
                        pageDraftKind === 'review' ? 'Quick page review...' : 'Comment on this page...'
                      }
                      aria-label="Quick page comment or review"
                      data-testid="floating-page-comment-input"
                      className="flex-1 min-w-0 rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!pageDraft.trim() || !effectiveBookId}
                      onClick={() => void handlePostPageComment()}
                      aria-label="Post page comment"
                      data-testid="floating-page-comment-submit"
                      className="inline-flex items-center justify-center rounded-xl bg-[#1E3A8A] dark:bg-[#2563EB] px-2.5 py-1.5 text-white disabled:opacity-45 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* TAB 3: DIRECT MESSAGES */}
            {sidebarTab === 'dms' && (
              <>
                {!user ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-4 text-center space-y-2.5 text-xs">
                    <p className="text-[#57534E] dark:text-[#A19E95]">
                      Sign in to read and send private direct messages.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onOpenAuth?.();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3 py-1.5 font-medium text-white cursor-pointer"
                    >
                      <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign In</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="border-b border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 flex items-center justify-between gap-1.5 shrink-0">
                      {dmThreads.length > 0 && !showNewDmForm ? (
                        <select
                          aria-label="Active private DM thread"
                          value={activeDmThreadId}
                          onChange={(e) => setActiveDmThreadId(e.target.value)}
                          className="flex-1 min-w-0 rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-xs"
                        >
                          {dmThreads.map((t) => {
                            const peerUid = t.participantUids.find((u) => u !== actorUid) ?? '';
                            const peerLabel = t.participantNames[peerUid] || peerUid || 'Reader';
                            return (
                              <option key={t.id} value={t.id}>
                                {peerLabel} ({t.status === 'pending-request' ? 'Pending' : 'DM'})
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <span className="text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]">
                          {showNewDmForm ? 'Start Private DM' : 'No DM threads yet'}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowNewDmForm((prev) => !prev)}
                        aria-label={showNewDmForm ? 'Back to DM list' : 'New direct message'}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2 py-1 text-[10px] font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>{showNewDmForm ? 'Threads' : 'New DM'}</span>
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-xs">
                      {showNewDmForm ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={newDmRecipientUid}
                            onChange={(e) => setNewDmRecipientUid(e.target.value)}
                            placeholder="Recipient reader ID (e.g. staff-mod-1)"
                            aria-label="Recipient reader ID"
                            className="w-full rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            value={newDmRecipientName}
                            onChange={(e) => setNewDmRecipientName(e.target.value)}
                            placeholder="Recipient display name (optional)"
                            aria-label="Recipient display name"
                            className="w-full rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      ) : dmMessages.length === 0 ? (
                        <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                          Start a private message using &ldquo;+ New DM&rdquo; or open the Community Hub.
                        </p>
                      ) : (
                        dmMessages.slice(-10).map((m) => (
                          <div
                            key={m.id}
                            className="rounded-2xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 space-y-1.5"
                          >
                            <div>
                              <span className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                                {m.senderName}:{' '}
                              </span>
                              <span className="text-[#57534E] dark:text-[#A19E95]">
                                {censorProfanityText(m.text, censorProfanity)}
                              </span>
                            </div>
                            {m.bookShare && (
                              <BookShareCard
                                bookShare={m.bookShare}
                                readerChapterByBookId={readerChapterByBookId}
                                compact
                                onOpenSharedBook={(bookId, chapterNum) => {
                                  setIsOpen(false);
                                  onOpenBook?.(bookId, chapterNum);
                                }}
                              />
                            )}
                          </div>
                        ))
                      )}
                      {errMsg && <p className="text-[11px] text-red-600 dark:text-red-300">{errMsg}</p>}
                    </div>

                    <div className="flex gap-1.5 border-t border-[#E5DFD3] dark:border-[#2D3139] p-2 shrink-0">
                      <input
                        type="text"
                        value={dmDraft}
                        onChange={(e) => setDmDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSendDm();
                          }
                        }}
                        placeholder="Write a private message..."
                        aria-label="Private message input"
                        className="flex-1 min-w-0 rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={!dmDraft.trim() || (!activeDmThreadId && !showNewDmForm)}
                        onClick={() => void handleSendDm()}
                        aria-label="Send private message"
                        className="inline-flex items-center justify-center rounded-xl bg-[#1E3A8A] dark:bg-[#2563EB] px-2.5 py-1.5 text-white disabled:opacity-45 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </>
            )}

            {/* TAB 4: SITE NOTIFICATIONS */}
            {sidebarTab === 'alerts' && (
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-xs">
                {notifications.length === 0 ? (
                  <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                    No new site notifications right now. Open Community Hub to configure release alerts and opt-in bots.
                  </p>
                ) : (
                  notifications.slice(0, 8).map((n) => (
                    <div
                      key={n.id}
                      className="rounded-2xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-2.5"
                    >
                      <div className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                        {n.title}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#57534E] dark:text-[#A19E95]">
                        {n.body}
                      </p>
                    </div>
                  ))
                )}
                <button
                  type="button"
                  onClick={handleOpenCommunityHub}
                  className="w-full rounded-2xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-center text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:underline cursor-pointer"
                >
                  Expand to Community Hub
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
