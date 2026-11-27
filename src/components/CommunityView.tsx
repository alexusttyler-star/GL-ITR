import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Bot,
  Check,
  Crown,
  Eye,
  Flag,
  Gift,
  Hash,
  Lock,
  Menu,
  MessageCircle,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Plus,
  Radio,
  Reply,
  Send,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_ACCESSIBILITY_SETTINGS } from '../../shared/accessibility';
import { isMessageHiddenBySpoilerBoundary } from '../../shared/communityChat';
import { censorProfanityText } from '../../shared/contentModeration';
import { DEFAULT_LIVE_CHAT_CHANNELS } from '../../shared/liveChat';
import type {
  AccessibilitySettings,
  BookSummary,
  ChatBotId,
  ChatBotPreference,
  ChatGroup,
  ChatGroupVisibility,
  ChatMemberRole,
  ChatMessage,
  ChatNotificationPrefs,
  ChatPrivacySettings,
  CoinWallet,
  DirectMessageThread,
  LiveChatChannel,
  UserNotificationItem,
} from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import type { MobileKeyboardLayoutState } from '../hooks/useMobileKeyboardLayout';
import { api, getClientSessionId } from '../services/api';
import { BookShareCard } from './community/BookShareCard';
import { GuildsPanel } from './community/GuildsPanel';
import { LiveChatPane } from './community/LiveChatPane';
import { VirtualGiftModal } from './community/VirtualGiftModal';

interface CommunityViewProps {
  books: BookSummary[];
  wallet?: CoinWallet | null;
  accessibility?: AccessibilitySettings;
  censorProfanity?: boolean;
  onToggleCensorProfanity?: (next: boolean) => void;
  keyboardLayout?: MobileKeyboardLayoutState;
  onWalletUpdated?: (wallet: CoinWallet) => void;
  onUnreadCountChange?: (count: number) => void;
  onOpenBook?: (bookId: string, chapterNumber?: number | null) => void;
  onOpenAuth?: () => void;
}

type CommunitySection = 'live' | 'groups' | 'guilds' | 'dms' | 'bots' | 'notifications';

const BOT_DESCRIPTIONS: Record<
  ChatBotId,
  { name: string; summary: string; requiresTasteConsent?: boolean }
> = {
  'platform-notifications': {
    name: 'Platform Notification Bot',
    summary: 'Opt in for official chapter releases, approved tag changes, and moderation updates.',
  },
  'recommendation-bot': {
    name: 'Recommendation Bot',
    summary:
      'Delivers curated reading picks. Requires your explicit consent toggle before reading My Taste preferences.',
    requiresTasteConsent: true,
  },
  'community-assistant': {
    name: 'Community Assistant',
    summary: 'Answers quick questions about spoiler protection rules, DM privacy, and tag etiquette.',
  },
};

const QUICK_REACTIONS = ['👍', '❤️', '🔖', '✨'];

export function CommunityView({
  books,
  wallet = null,
  accessibility = DEFAULT_ACCESSIBILITY_SETTINGS,
  censorProfanity = true,
  onToggleCensorProfanity,
  keyboardLayout,
  onWalletUpdated,
  onUnreadCountChange,
  onOpenBook,
  onOpenAuth,
}: CommunityViewProps) {
  const { user } = useAuth();
  const myActorId = user?.uid ?? getClientSessionId();

  // Collapsible Left Navigation Sidebar (replaces old top multi-tab toolbar)
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<CommunitySection>('live');
  const [liveChannels, setLiveChannels] = useState<LiveChatChannel[]>(DEFAULT_LIVE_CHAT_CHANNELS);
  const [selectedLiveChannelId, setSelectedLiveChannelId] = useState<string>(
    DEFAULT_LIVE_CHAT_CHANNELS[0].id
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [dmThreads, setDmThreads] = useState<DirectMessageThread[]>([]);
  const [privacy, setPrivacy] = useState<ChatPrivacySettings | null>(null);
  const [botPrefs, setBotPrefs] = useState<ChatBotPreference[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<ChatNotificationPrefs | null>(null);
  const [notifications, setNotifications] = useState<UserNotificationItem[]>([]);

  // Active forum room & right participants drawer
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);
  const [groupMessages, setGroupMessages] = useState<ChatMessage[]>([]);
  const [revealedSpoilerIds, setRevealedSpoilerIds] = useState<Set<string>>(new Set());
  const [composeText, setComposeText] = useState('');
  const [composeChapter, setComposeChapter] = useState('');
  const [composeSpoiler, setComposeSpoiler] = useState(false);
  const [shareBookId, setShareBookId] = useState('');
  const [shareChapterNumber, setShareChapterNumber] = useState('');
  const [replyToMsg, setReplyToMsg] = useState<ChatMessage | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');

  // Create forum group inline form
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupVisibility, setNewGroupVisibility] = useState<ChatGroupVisibility>('public');
  const [newGroupBookId, setNewGroupBookId] = useState('');
  const [newGroupSlowMode, setNewGroupSlowMode] = useState(0);

  // DM state (Telegram-style Live DMs + Book Sharing + Request Controls)
  const [selectedDmId, setSelectedDmId] = useState<string | null>(null);
  const [dmShareBookId, setDmShareBookId] = useState('');
  const [newDmRecipientUid, setNewDmRecipientUid] = useState('');
  const [newDmRecipientName, setNewDmRecipientName] = useState('');
  const [newDmFirstText, setNewDmFirstText] = useState('');
  const [dmFilter, setDmFilter] = useState<'active' | 'archived'>('active');

  // Virtual Gift modal target
  const [giftTarget, setGiftTarget] = useState<{
    recipientType: 'user' | 'author' | 'guild';
    recipientId: string;
    recipientName: string;
    contextGroupId?: string | null;
  } | null>(null);

  // Bots state
  const [botPrompts, setBotPrompts] = useState<Record<string, string>>({});
  const [botReplies, setBotReplies] = useState<Record<string, string>>({});

  // Reporting inline state
  const [reportingTarget, setReportingTarget] = useState<{
    targetType: 'chat-message' | 'chat-group' | 'user';
    targetId: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');

  const readerChapterByBookId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const book of books) {
      map[book.id] = book.progress?.chapterNumber ?? 1;
    }
    return map;
  }, [books]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, liveRes] = await Promise.all([
        api.getCommunityOverview(),
        api.getLiveChatChannels().catch(() => ({ channels: DEFAULT_LIVE_CHAT_CHANNELS })),
      ]);
      setGroups(res.groups);
      setDmThreads(res.dmThreads);
      setPrivacy(res.privacySettings);
      setBotPrefs(res.botPrefs);
      setNotifPrefs(res.notificationPrefs);
      setNotifications(res.notifications);
      if (liveRes.channels.length > 0) {
        setLiveChannels(liveRes.channels);
      }
      const unread = res.notifications.filter((n) => !n.read).length;
      onUnreadCountChange?.(unread);
      setSelectedGroupId((prev) => prev ?? res.groups[0]?.id ?? null);
      setSelectedDmId((prev) => prev ?? res.dmThreads[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load community hub.');
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, user?.uid]);

  const loadGroupMessages = useCallback(async (groupId: string) => {
    try {
      const res = await api.getGroupMessages(groupId);
      setGroupMessages(res.messages);
    } catch {
      setGroupMessages([]);
    }
  }, []);

  useEffect(() => {
    if (selectedGroupId) {
      void loadGroupMessages(selectedGroupId);
    }
  }, [selectedGroupId, loadGroupMessages, user?.uid]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onIdentityUpdated = () => {
      void loadOverview();
      if (selectedGroupId) void loadGroupMessages(selectedGroupId);
    };
    window.addEventListener('glitr:identity-updated', onIdentityUpdated);
    return () => window.removeEventListener('glitr:identity-updated', onIdentityUpdated);
  }, [loadOverview, loadGroupMessages, selectedGroupId]);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId]
  );

  const selectedLiveChannel = useMemo(
    () => liveChannels.find((c) => c.id === selectedLiveChannelId) ?? liveChannels[0] ?? null,
    [liveChannels, selectedLiveChannelId]
  );

  const selectedGroupMember = useMemo(
    () => selectedGroup?.members.find((m) => m.uid === myActorId) ?? null,
    [selectedGroup, myActorId]
  );

  const isMemberOfSelectedGroup = Boolean(user && selectedGroupMember);
  const myGroupRole = selectedGroupMember?.role ?? null;
  const canModerateGroup =
    myGroupRole === 'owner' || myGroupRole === 'admin' || myGroupRole === 'moderator';

  const handleAuthAction = (fn: () => Promise<void>) => {
    if (!user) {
      onOpenAuth?.();
      return;
    }
    void fn();
  };

  const handleCreateGroup = () =>
    handleAuthAction(async () => {
      if (!newGroupName.trim()) return;
      setError(null);
      try {
        const book = books.find((b) => b.id === newGroupBookId) ?? null;
        const res = await api.createChatGroup({
          name: newGroupName.trim(),
          description: newGroupDesc.trim(),
          visibility: newGroupVisibility,
          bookId: book?.id ?? null,
          slowModeSeconds: newGroupSlowMode,
        });
        setGroups((prev) => [res.group, ...prev]);
        setSelectedGroupId(res.group.id);
        setActiveTab('groups');
        setShowCreateGroup(false);
        setNewGroupName('');
        setNewGroupDesc('');
        setStatusMsg(`Created "${res.group.name}".`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create group.');
      }
    });

  const handleJoinGroup = (group: ChatGroup) =>
    handleAuthAction(async () => {
      setError(null);
      try {
        const res = await api.joinChatGroup(group.id, {
          inviteCode: inviteCodeInput.trim() || undefined,
        });
        setGroups((prev) => prev.map((g) => (g.id === group.id ? res.group : g)));
        setStatusMsg(res.joined ? `Joined ${group.name}.` : `Join request sent to ${group.name}.`);
        setInviteCodeInput('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not join group.');
      }
    });

  const handleLeaveGroup = (groupId: string) =>
    handleAuthAction(async () => {
      setError(null);
      try {
        const res = await api.leaveChatGroup(groupId);
        setGroups((prev) => prev.map((g) => (g.id === groupId ? res.group : g)));
        setStatusMsg('Left room.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to leave room.');
      }
    });

  const handleSendGroupMessage = () =>
    handleAuthAction(async () => {
      if (!selectedGroup || (!composeText.trim() && !shareBookId)) return;
      setError(null);
      try {
        const chapterNum = composeChapter.trim() ? Number(composeChapter) : null;
        const shareChap = shareChapterNumber.trim() ? Number(shareChapterNumber) : null;
        const res = await api.sendGroupMessage(selectedGroup.id, {
          text: composeText.trim() || 'Shared a book recommendation.',
          bookId: selectedGroup.bookId,
          chapterNumber: Number.isFinite(chapterNum) && (chapterNum ?? 0) > 0 ? chapterNum : null,
          isSpoilerTagged: composeSpoiler,
          replyToMessageId: replyToMsg?.id ?? null,
          shareBookId: shareBookId || null,
          shareChapterNumber: shareChap && Number.isFinite(shareChap) && shareChap > 0 ? shareChap : null,
          shareIsSpoiler: composeSpoiler,
        });
        setGroupMessages((prev) => [...prev, res.message]);
        setComposeText('');
        setComposeChapter('');
        setComposeSpoiler(false);
        setShareBookId('');
        setShareChapterNumber('');
        setReplyToMsg(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to send message.');
      }
    });

  const handleMutateMessage = (
    messageId: string,
    payload: { action: 'edit' | 'delete' | 'react' | 'pin' | 'unpin'; text?: string; emoji?: string }
  ) =>
    handleAuthAction(async () => {
      if (!selectedGroup) return;
      setError(null);
      try {
        const res = await api.mutateGroupMessage(selectedGroup.id, messageId, payload);
        setGroupMessages(res.messages);
        setGroups((prev) => prev.map((g) => (g.id === selectedGroup.id ? res.group : g)));
        setEditingMsgId(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Message action failed.');
      }
    });

  const handleReviewJoinRequest = (requestId: string, decision: 'approved' | 'rejected') =>
    handleAuthAction(async () => {
      if (!selectedGroup) return;
      try {
        const res = await api.reviewGroupJoinRequest(selectedGroup.id, requestId, decision);
        setGroups((prev) => prev.map((g) => (g.id === selectedGroup.id ? res.group : g)));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to review join request.');
      }
    });

  const handleMemberRoleChange = (memberUid: string, role: ChatMemberRole | 'kick') =>
    handleAuthAction(async () => {
      if (!selectedGroup) return;
      try {
        const res = await api.updateGroupMemberRole(selectedGroup.id, memberUid, role);
        setGroups((prev) => prev.map((g) => (g.id === selectedGroup.id ? res.group : g)));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update member role.');
      }
    });

  const handleShareBookToDm = () =>
    handleAuthAction(async () => {
      if (!dmShareBookId || !selectedDmId) return;
      setError(null);
      try {
        const res = await api.sendDirectMessage({
          threadId: selectedDmId,
          text: 'Shared a book recommendation.',
          shareBookId: dmShareBookId,
        });
        setDmThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
        setDmShareBookId('');
        setStatusMsg('Shared book recommendation to live DM.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not share book.');
      }
    });

  const handleStartNewDm = () =>
    handleAuthAction(async () => {
      if (!newDmRecipientUid.trim() || !newDmFirstText.trim()) return;
      setError(null);
      try {
        const res = await api.sendDirectMessage({
          recipientUid: newDmRecipientUid.trim(),
          recipientName: newDmRecipientName.trim() || newDmRecipientUid.trim(),
          text: newDmFirstText.trim(),
        });
        setDmThreads((prev) => [res.thread, ...prev.filter((t) => t.id !== res.thread.id)]);
        setSelectedDmId(res.thread.id);
        setActiveTab('dms');
        setNewDmRecipientUid('');
        setNewDmRecipientName('');
        setNewDmFirstText('');
        setStatusMsg('Direct message request sent.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to start direct message.');
      }
    });

  const handleRespondDm = (
    threadId: string,
    action: 'accept' | 'decline' | 'mute' | 'unmute' | 'archive' | 'unarchive'
  ) =>
    handleAuthAction(async () => {
      setError(null);
      try {
        const res = await api.respondToDmThread(threadId, action);
        setDmThreads((prev) => prev.map((t) => (t.id === threadId ? res.thread : t)));
        setPrivacy(res.privacySettings);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update DM thread.');
      }
    });

  const handleUpdatePrivacy = (patch: {
    whoCanMessageMe?: ChatPrivacySettings['whoCanMessageMe'];
    blockUid?: string;
    unblockUid?: string;
  }) =>
    handleAuthAction(async () => {
      setError(null);
      try {
        const res = await api.updateChatPrivacySettings(patch);
        setPrivacy(res.privacySettings);
        setStatusMsg('DM privacy settings updated.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update DM privacy.');
      }
    });

  const handleBotUpdate = (
    botId: ChatBotId,
    patch: { optedIn?: boolean; muted?: boolean; allowReadTaste?: boolean }
  ) =>
    handleAuthAction(async () => {
      setError(null);
      try {
        const res = await api.updateBotPreference(botId, patch);
        setBotPrefs(res.botPrefs);
        setStatusMsg('Bot preference saved.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update bot preference.');
      }
    });

  const handleAskBot = (botId: ChatBotId) =>
    handleAuthAction(async () => {
      const prompt = botPrompts[botId]?.trim() || 'Suggest what to read next';
      setError(null);
      try {
        const res = await api.askCommunityBot(botId, prompt);
        setBotReplies((prev) => ({ ...prev, [botId]: res.reply }));
        setNotifications(res.notifications);
        onUnreadCountChange?.(res.notifications.filter((n) => !n.read).length);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Bot request failed.');
      }
    });

  const handleUpdateNotifPrefs = (patch: Partial<ChatNotificationPrefs>) =>
    handleAuthAction(async () => {
      try {
        const res = await api.updateChatNotificationPrefs(patch);
        setNotifPrefs(res.notificationPrefs);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save notification prefs.');
      }
    });

  const handleMarkNotificationsRead = (id?: string) =>
    handleAuthAction(async () => {
      try {
        const res = await api.markNotificationsRead(id);
        setNotifications(res.notifications);
        onUnreadCountChange?.(res.notifications.filter((n) => !n.read).length);
      } catch {
        // ignore transient error
      }
    });

  const handleSubmitReport = async () => {
    if (!reportingTarget || !reportReason.trim()) return;
    setError(null);
    try {
      await api.submitAbuseReport({
        targetType: reportingTarget.targetType,
        targetId: reportingTarget.targetId,
        reason: reportReason.trim(),
        details: `Reported from Community Hub (${reportingTarget.label})`,
      });
      setReportingTarget(null);
      setReportReason('');
      setStatusMsg('Report submitted to the moderation review queue.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visibleDmThreads = dmThreads.filter((t) => {
    const isArchived = privacy?.archivedThreadIds.includes(t.id);
    return dmFilter === 'archived' ? isArchived : !isArchived;
  });
  const selectedDm = dmThreads.find((t) => t.id === selectedDmId) ?? null;

  const currentWorkspaceLabel = useMemo(() => {
    if (activeTab === 'live') {
      return 'Real-Time Live Chat';
    }
    if (activeTab === 'groups') {
      return selectedGroup ? `Forum · #${selectedGroup.name}` : 'Discussion Forums';
    }
    if (activeTab === 'dms') return 'Live Direct Messages';
    if (activeTab === 'guilds') return 'Reading Guilds';
    if (activeTab === 'bots') return 'Opt-in Assistants';
    return 'Community Alerts';
  }, [activeTab, selectedLiveChannel, selectedGroup]);

  const renderNavigationSidebar = () => (
    <div className="space-y-4">
      {/* 1. REAL-TIME LIVE CHAT (Discord-Style Channels) */}
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
          <Radio className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Live Chat (Real-Time)</span>
        </p>
        <div className="space-y-1">
          {liveChannels.map((ch) => {
            const active = activeTab === 'live' && selectedLiveChannelId === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setSelectedLiveChannelId(ch.id);
                  setActiveTab('live');
                  setMobileNavOpen(false);
                }}
                data-testid={`community-nav-live-${ch.id}`}
                className={`min-h-[38px] flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] text-white'
                    : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] hover:bg-[#FFFFFF] sepia:hover:bg-[#FAF4E4] dark:hover:bg-[#1A1E29]'
                }`}
              >
                <Hash className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                <span className="truncate">{ch.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. LIVE DIRECT MESSAGES (Telegram-Style) */}
      <div className="space-y-1.5 border-t border-[#E5DFD3]/80 sepia:border-[#DFD2B7]/80 dark:border-[#262A34] pt-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('dms');
            setMobileNavOpen(false);
          }}
          data-testid="community-nav-dms"
          className={`min-h-[38px] flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'dms'
              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] text-white'
              : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] hover:bg-[#FFFFFF] dark:hover:bg-[#1A1E29]'
          }`}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Direct Messages</span>
          </span>
          <span className="font-code text-[10px] opacity-80 tabular-nums">
            {dmThreads.length}
          </span>
        </button>
      </div>

      {/* 3. DISCUSSION FORUMS (Spoiler-Guarded Rooms) */}
      <div className="space-y-1.5 border-t border-[#E5DFD3]/80 sepia:border-[#DFD2B7]/80 dark:border-[#262A34] pt-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
            Forums ({groups.length})
          </span>
          <button
            type="button"
            onClick={() => (user ? setShowCreateGroup((prev) => !prev) : onOpenAuth?.())}
            data-testid="community-new-group-btn"
            aria-label="Create new discussion room"
            className="inline-flex items-center gap-1 rounded-md bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-2 py-0.5 text-[11px] font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>New</span>
          </button>
        </div>

        {showCreateGroup && (
          <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-2.5 space-y-2 text-xs">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Forum room name"
              className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
              placeholder="Short topic"
              className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={newGroupVisibility}
                onChange={(e) => setNewGroupVisibility(e.target.value as ChatGroupVisibility)}
                className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-1.5 py-1 text-[11px]"
              >
                <option value="public">Public</option>
                <option value="private">Private</option>
                <option value="invite-only">Invite-Only</option>
              </select>
              <select
                value={newGroupSlowMode}
                onChange={(e) => setNewGroupSlowMode(Number(e.target.value))}
                className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-1.5 py-1 text-[11px]"
              >
                <option value={0}>Slow: Off</option>
                <option value={5}>Slow: 5s</option>
                <option value={15}>Slow: 15s</option>
              </select>
            </div>
            <select
              value={newGroupBookId}
              onChange={(e) => setNewGroupBookId(e.target.value)}
              className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-[11px]"
            >
              <option value="">General Discussion</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  Spoiler Guard: {b.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!newGroupName.trim()}
              onClick={handleCreateGroup}
              className="min-h-[34px] w-full rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] py-1 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
            >
              Create Forum Room
            </button>
          </div>
        )}

        <div className="space-y-1 max-h-56 overflow-y-auto">
          {loading ? (
            <div className="h-16 animate-pulse rounded-lg bg-[#E5DFD3]/40 dark:bg-[#22252B]" />
          ) : (
            groups.map((group) => {
              const active = activeTab === 'groups' && selectedGroup?.id === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => {
                    setSelectedGroupId(group.id);
                    setActiveTab('groups');
                    setMobileNavOpen(false);
                  }}
                  data-testid={`group-item-${group.id}`}
                  className={`min-h-[38px] w-full rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] text-white'
                      : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] hover:bg-[#FFFFFF] dark:hover:bg-[#1A1E29]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium truncate">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                      <span className="truncate">{group.name}</span>
                    </span>
                    <span className="font-code text-[10px] opacity-75 shrink-0 tabular-nums">
                      {group.members.length}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* 4. HUB SECTIONS (Guilds, Opt-in Bots, Alerts) */}
      <div className="space-y-1 border-t border-[#E5DFD3]/80 sepia:border-[#DFD2B7]/80 dark:border-[#262A34] pt-3">
        <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
          Community Hub
        </p>

        <button
          type="button"
          onClick={() => {
            setActiveTab('guilds');
            setMobileNavOpen(false);
          }}
          data-testid="community-nav-guilds"
          className={`min-h-[38px] flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium cursor-pointer ${
            activeTab === 'guilds'
              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] text-white'
              : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] hover:bg-[#FFFFFF] dark:hover:bg-[#1A1E29]'
          }`}
        >
          <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Guilds &amp; Book Clubs</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('bots');
            setMobileNavOpen(false);
          }}
          data-testid="community-nav-bots"
          className={`min-h-[38px] flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium cursor-pointer ${
            activeTab === 'bots'
              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] text-white'
              : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] hover:bg-[#FFFFFF] dark:hover:bg-[#1A1E29]'
          }`}
        >
          <Bot className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Opt-in Bots</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('notifications');
            setMobileNavOpen(false);
          }}
          data-testid="community-nav-alerts"
          className={`min-h-[38px] flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium cursor-pointer ${
            activeTab === 'notifications'
              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] text-white'
              : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] hover:bg-[#FFFFFF] dark:hover:bg-[#1A1E29]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Alerts</span>
          </span>
          {unreadCount > 0 && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-code text-[10px] font-semibold tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );

  const renderParticipantsContent = () => {
    if (!selectedGroup) return null;
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
            Participants ({selectedGroup.members.length})
          </h3>
        </div>

        <div className="space-y-2">
          {selectedGroup.members.map((m) => {
            const isSelf = m.uid === myActorId;
            return (
              <div
                key={m.uid}
                className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-2.5 text-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1C1917] dark:text-[#ECEAE4] truncate">
                      {m.displayName} {isSelf ? '(You)' : ''}
                    </p>
                    <p className="font-code text-[10px] uppercase text-[#57534E] dark:text-[#A19E95]">
                      {m.role}
                    </p>
                  </div>
                </div>

                {!isSelf && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) {
                          onOpenAuth?.();
                          return;
                        }
                        setNewDmRecipientUid(m.uid);
                        setNewDmRecipientName(m.displayName);
                        setActiveTab('dms');
                      }}
                      className="rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-1 text-[10px] font-medium hover:border-[#1E3A8A] cursor-pointer"
                    >
                      DM
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGiftTarget({
                          recipientType: 'user',
                          recipientId: m.uid,
                          recipientName: m.displayName,
                          contextGroupId: selectedGroup.id,
                        })
                      }
                      data-testid={`gift-member-${m.uid}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-1 text-[10px] font-medium hover:border-[#1E3A8A] cursor-pointer"
                    >
                      <Gift className="h-3 w-3 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                      <span>Gift</span>
                    </button>
                  </div>
                )}

                {canModerateGroup && m.role !== 'owner' && (
                  <select
                    aria-label={`Role for ${m.displayName}`}
                    value={m.role}
                    onChange={(e) =>
                      handleMemberRoleChange(m.uid, e.target.value as ChatMemberRole | 'kick')
                    }
                    className="w-full rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-1 text-[11px]"
                  >
                    <option value="member">Member</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Admin</option>
                    <option value="kick">Remove</option>
                  </select>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const isCompactFixedShell = Boolean(keyboardLayout?.isCompactViewport);
  const compactBottomNavPx =
    isCompactFixedShell &&
    !keyboardLayout?.isKeyboardOpen &&
    typeof window !== 'undefined' &&
    window.innerWidth < 768
      ? 56
      : 0;
  const compactMainStyle = isCompactFixedShell && keyboardLayout
    ? {
        top: `${56 + Math.max(0, keyboardLayout.viewportOffsetTop)}px`,
        height: `${Math.max(260, keyboardLayout.viewportHeight - 56 - compactBottomNavPx)}px`,
      }
    : undefined;

  return (
    <main
      data-testid="community-view"
      style={compactMainStyle}
      className={
        isCompactFixedShell
          ? 'fixed inset-x-0 z-20 lg:static lg:z-auto flex flex-col overflow-hidden mx-auto max-w-7xl px-3 py-2.5 lg:px-6 lg:py-6 space-y-2.5 lg:space-y-4 bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#0D0F14]'
          : 'mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 space-y-4 overflow-x-clip'
      }
    >
      {/* Compact Header Bar (Sidebar Collapse Toggle + Current Channel/Workspace) */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] pb-2.5 lg:pb-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Desktop Sidebar Collapse Toggle */}
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            data-testid="toggle-community-sidebar"
            aria-expanded={sidebarOpen}
            aria-label={sidebarOpen ? 'Hide community sidebar' : 'Show community sidebar'}
            className="hidden lg:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#F1F3F5] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}</span>
          </button>

          {/* Mobile Sidebar Drawer Toggle */}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            data-testid="mobile-community-sidebar-btn"
            aria-label="Open community navigation"
            className="lg:hidden min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] px-3 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#F1F3F5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>Channels</span>
          </button>

          <div className="min-w-0">
            <h1 className="font-reading text-base sm:text-2xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] truncate">
              {currentWorkspaceLabel}
            </h1>
          </div>
        </div>

        {onToggleCensorProfanity && (
          <button
            type="button"
            onClick={() => onToggleCensorProfanity(!censorProfanity)}
            data-testid="community-profanity-censor-toggle"
            aria-pressed={censorProfanity}
            title="Toggle automatic profanity censoring for displayed messages"
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              censorProfanity
                ? 'border-[#1E3A8A]/40 sepia:border-[#78350F]/40 dark:border-[#60A5FA]/40 bg-[#1E3A8A]/10 sepia:bg-[#78350F]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]'
                : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">
              {censorProfanity ? 'Censor: On' : 'Censor: Off'}
            </span>
            <span className="sm:hidden">{censorProfanity ? 'Censor On' : 'Uncensored'}</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="shrink-0 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      )}
      {statusMsg && (
        <div
          role="status"
          className="shrink-0 rounded-lg border border-[#1E3A8A]/30 bg-[#1E3A8A]/8 dark:bg-[#2563EB]/15 px-3.5 py-2 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
        >
          {statusMsg}
        </div>
      )}

      {/* Main Workspace Grid: Collapsible Left Sidebar + Full-Width Active View */}
      <div
        data-testid="community-workspace-grid"
        className={`grid grid-cols-1 gap-4 items-stretch flex-1 min-h-0 ${
          sidebarOpen ? 'lg:grid-cols-[252px_minmax(0,1fr)]' : 'lg:grid-cols-1'
        }`}
      >
        {/* Collapsible Left Navigation Sidebar (Desktop) */}
        {sidebarOpen && (
          <aside
            aria-label="Community navigation sidebar"
            data-testid="community-left-sidebar"
            className="hidden lg:block rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#14161A] p-3 max-h-[calc(100vh-12rem)] overflow-y-auto sticky top-16"
          >
            {renderNavigationSidebar()}
          </aside>
        )}

        {/* Active Center Workspace (Expands 100% when sidebar collapsed) */}
        <div
          data-testid="community-main-workspace"
          className="min-w-0 w-full flex-1 min-h-0 flex flex-col"
        >
          {/* MODE 1: REAL-TIME LIVE CHAT (Discord-style Channel Stream) */}
          {activeTab === 'live' && selectedLiveChannel && (
            <LiveChatPane
              channelId={selectedLiveChannel.id}
              channelMeta={selectedLiveChannel}
              variant="discord"
              title={`#${selectedLiveChannel.name}`}
              subtitle={selectedLiveChannel.topic}
              myActorId={myActorId}
              isSignedIn={Boolean(user)}
              censorProfanity={censorProfanity}
              onOpenAuth={onOpenAuth}
            />
          )}

          {/* MODE 2: DISCUSSION FORUMS (Spoiler-Guarded Rooms) */}
          {activeTab === 'groups' && (
            <div
              data-testid="community-forum-shell"
              className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_240px] flex-1 min-h-0 h-full lg:h-[min(600px,calc(100vh-14.5rem))]"
            >
              <section className="rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] flex flex-col flex-1 min-h-0 overflow-hidden">
                {selectedGroup ? (
                  <>
                    <div className="flex items-center justify-between gap-2 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] px-4 py-3 shrink-0">
                      <div className="min-w-0 flex-1">
                        <h2 className="font-reading text-base sm:text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                          # {selectedGroup.name}
                        </h2>
                        <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
                          {selectedGroup.bookId
                            ? 'Forum Spoiler Boundary active: chapters ahead of your progress stay blurred.'
                            : selectedGroup.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMobileMembersOpen((v) => !v)}
                          className="xl:hidden min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2.5 py-1 text-xs whitespace-nowrap cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{selectedGroup.members.length}</span>
                        </button>

                        {!isMemberOfSelectedGroup ? (
                          <div className="flex items-center gap-1.5">
                            {selectedGroup.visibility === 'invite-only' && (
                              <input
                                type="text"
                                value={inviteCodeInput}
                                onChange={(e) => setInviteCodeInput(e.target.value)}
                                placeholder="Invite code"
                                className="w-20 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-2 py-1 text-xs"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => handleJoinGroup(selectedGroup)}
                              data-testid="group-join-btn"
                              className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] px-3 py-1 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                            >
                              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {selectedGroup.visibility === 'private' ? 'Request' : 'Join'}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleLeaveGroup(selectedGroup.id)}
                            className="min-h-[40px] sm:min-h-[34px] rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2.5 py-1 text-xs font-medium text-[#57534E] dark:text-[#A19E95] whitespace-nowrap cursor-pointer"
                          >
                            Leave
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setReportingTarget({
                              targetType: 'chat-group',
                              targetId: selectedGroup.id,
                              label: selectedGroup.name,
                            })
                          }
                          aria-label={`Report ${selectedGroup.name}`}
                          className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2.5 py-1 text-xs text-[#57534E] dark:text-[#A19E95] hover:text-red-700 whitespace-nowrap cursor-pointer"
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Report</span>
                        </button>
                      </div>
                    </div>

                    {mobileMembersOpen && (
                      <div className="xl:hidden border-b border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#14161A] p-3 max-h-60 overflow-y-auto">
                        {renderParticipantsContent()}
                      </div>
                    )}

                    {selectedGroup.pinnedMessageIds.length > 0 && (
                      <div className="mx-4 mt-2.5 rounded-lg border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#171A23] px-3 py-1.5 text-[11px] flex items-center gap-2 shrink-0">
                        <Pin className="h-3.5 w-3.5 shrink-0 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                        <span className="truncate">
                          Pinned:{' '}
                          {censorProfanityText(
                            groupMessages.find((m) => m.id === selectedGroup.pinnedMessageIds[0])
                              ?.text ?? 'Moderator announcement',
                            censorProfanity
                          )}
                        </span>
                      </div>
                    )}

                    {canModerateGroup && selectedGroup.joinRequests.some((r) => r.status === 'pending') && (
                      <div className="mx-4 mt-2.5 rounded-lg border border-[#CBD5E1] dark:border-[#3A3F4B] bg-[#F8FAFC] dark:bg-[#171A23] p-2.5 text-xs space-y-1.5 shrink-0">
                        <p className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                          Pending Join Requests
                        </p>
                        {selectedGroup.joinRequests
                          .filter((r) => r.status === 'pending')
                          .map((req) => (
                            <div key={req.id} className="flex items-center justify-between gap-2">
                              <span>{req.displayName}</span>
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleReviewJoinRequest(req.id, 'approved')}
                                  className="rounded bg-[#1E3A8A] px-2 py-1 text-[11px] text-white cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReviewJoinRequest(req.id, 'rejected')}
                                  className="rounded border border-[#E5DFD3] px-2 py-1 text-[11px] cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}

                    {/* Forum Threaded Discussion Stream */}
                    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
                      {groupMessages.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-[#D6CEBE] dark:border-[#3A3F4B] p-6 text-center text-xs text-[#57534E] dark:text-[#A19E95]">
                          {selectedGroup.visibility !== 'public' && !isMemberOfSelectedGroup
                            ? 'Private forum messages are restricted to approved members.'
                            : 'No forum posts in this room yet. Start a thread or share a passage below!'}
                        </p>
                      ) : (
                        groupMessages.map((msg) => {
                          const spoilerState = isMessageHiddenBySpoilerBoundary({
                            message: msg,
                            groupBookId: selectedGroup.bookId,
                            readerChapterByBookId,
                            revealedMessageIds: revealedSpoilerIds,
                            messageId: msg.id,
                          });
                          const isPinned = selectedGroup.pinnedMessageIds.includes(msg.id);
                          const isMine = msg.senderUid === myActorId;

                          return (
                            <article
                              key={msg.id}
                              data-testid={`group-message-${msg.id}`}
                              className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#171A23] p-3 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                                    {msg.senderName}
                                  </span>
                                  <span className="rounded border border-[#E5DFD3] dark:border-[#262A34] px-1.5 py-0.5 font-code text-[10px] uppercase text-[#57534E] dark:text-[#A19E95]">
                                    {msg.senderRole}
                                  </span>
                                  {msg.chapterNumber && (
                                    <span className="font-code text-[10px] text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                                      Ch. {msg.chapterNumber}
                                    </span>
                                  )}
                                  {isPinned && (
                                    <span className="rounded border border-[#D6CEBE] dark:border-[#3A3F4B] px-1.5 py-0.5 font-code text-[10px] text-[#1E3A8A] dark:text-[#93C5FD]">
                                      Pinned
                                    </span>
                                  )}
                                </div>
                                <span className="font-code text-[10px] tabular-nums text-[#78716C] dark:text-[#8E8A82]">
                                  {msg.createdAt.slice(11, 16)}
                                  {msg.editedAt ? ' (edited)' : ''}
                                </span>
                              </div>

                              {spoilerState.hidden ? (
                                <div
                                  data-testid={`spoiler-guard-${msg.id}`}
                                  className="rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#3A3F4B] bg-[#F8FAFC] dark:bg-[#12141A] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <div className="space-y-0.5">
                                    <p className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                                      {spoilerState.reason === 'chapter-ahead'
                                        ? `Spoiler Protection: Chapter ${msg.chapterNumber} Discussion`
                                        : 'Spoiler-Tagged Message Hidden'}
                                    </p>
                                    <p className="text-[11px] text-[#57534E] dark:text-[#A19E95] blur-[4px] select-none" aria-hidden="true">
                                      Hidden spoiler text protected until revealed by reader.
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedSpoilerIds((prev) => new Set([...prev, msg.id]))
                                    }
                                    data-testid={`reveal-spoiler-${msg.id}`}
                                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                                  >
                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Reveal Spoiler</span>
                                  </button>
                                </div>
                              ) : editingMsgId === msg.id ? (
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={editingMsgText}
                                    onChange={(e) => setEditingMsgText(e.target.value)}
                                    className="flex-1 rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2.5 py-1.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleMutateMessage(msg.id, {
                                        action: 'edit',
                                        text: editingMsgText,
                                      })
                                    }
                                    className="rounded bg-[#1E3A8A] px-3 py-1 text-xs text-white cursor-pointer"
                                  >
                                    Save
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <p
                                    className={`text-xs sm:text-sm leading-relaxed ${
                                      msg.deletedAt
                                        ? 'italic text-[#78716C] dark:text-[#8E8A82]'
                                        : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                                    }`}
                                  >
                                    {censorProfanityText(msg.text, censorProfanity)}
                                  </p>
                                  {msg.bookShare && (
                                    <BookShareCard
                                      bookShare={msg.bookShare}
                                      readerChapterByBookId={readerChapterByBookId}
                                      onOpenSharedBook={onOpenBook}
                                    />
                                  )}
                                </>
                              )}

                              {!msg.deletedAt && !spoilerState.hidden && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <div className="flex flex-wrap items-center gap-1">
                                    {QUICK_REACTIONS.map((emoji) => {
                                      const count = msg.reactions[emoji]?.length ?? 0;
                                      return (
                                        <button
                                          key={emoji}
                                          type="button"
                                          disabled={!isMemberOfSelectedGroup}
                                          onClick={() =>
                                            handleMutateMessage(msg.id, { action: 'react', emoji })
                                          }
                                          className="rounded-md border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2 py-0.5 text-[11px] disabled:opacity-50 cursor-pointer"
                                        >
                                          {emoji} {count > 0 ? count : ''}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#57534E] dark:text-[#A19E95]">
                                    {isMemberOfSelectedGroup && (
                                      <button
                                        type="button"
                                        onClick={() => setReplyToMsg(msg)}
                                        className="inline-flex items-center gap-1 hover:text-[#1E3A8A] cursor-pointer"
                                      >
                                        <Reply className="h-3 w-3" aria-hidden="true" />
                                        <span>Reply</span>
                                      </button>
                                    )}
                                    {isMine && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingMsgId(msg.id);
                                          setEditingMsgText(msg.text);
                                        }}
                                        className="inline-flex items-center gap-1 hover:text-[#1E3A8A] cursor-pointer"
                                      >
                                        <Pencil className="h-3 w-3" aria-hidden="true" />
                                        <span>Edit</span>
                                      </button>
                                    )}
                                    {(isMine || canModerateGroup) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleMutateMessage(msg.id, { action: 'delete' })
                                        }
                                        className="inline-flex items-center gap-1 hover:text-red-700 cursor-pointer"
                                      >
                                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                                        <span>Delete</span>
                                      </button>
                                    )}
                                    {canModerateGroup && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleMutateMessage(msg.id, {
                                            action: isPinned ? 'unpin' : 'pin',
                                          })
                                        }
                                        className="inline-flex items-center gap-1 hover:text-[#1E3A8A] cursor-pointer"
                                      >
                                        <Pin className="h-3 w-3" aria-hidden="true" />
                                        <span>{isPinned ? 'Unpin' : 'Pin'}</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReportingTarget({
                                          targetType: 'chat-message',
                                          targetId: msg.id,
                                          label: `message by ${msg.senderName}`,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 hover:text-red-700 cursor-pointer"
                                    >
                                      <Flag className="h-3 w-3" aria-hidden="true" />
                                      <span>Report</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </article>
                          );
                        })
                      )}
                    </div>

                    {/* Fixed Bottom Forum Composer */}
                    <div
                      data-testid="room-fixed-composer"
                      className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#171A23] p-3 space-y-2 shrink-0"
                    >
                      {replyToMsg && (
                        <div className="flex items-center justify-between rounded bg-[#FFFFFF] dark:bg-[#12141A] px-2.5 py-1 text-[11px]">
                          <span className="truncate">
                            Replying to <strong>{replyToMsg.senderName}</strong>:{' '}
                            {censorProfanityText(replyToMsg.text, censorProfanity)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReplyToMsg(null)}
                            className="text-xs underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {isMemberOfSelectedGroup ? (
                        <>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <div className="inline-flex items-center gap-1.5">
                              <BookOpen className="h-3.5 w-3.5 text-[#57534E]" aria-hidden="true" />
                              <select
                                aria-label="Share a book in room"
                                value={shareBookId}
                                onChange={(e) => setShareBookId(e.target.value)}
                                data-testid="room-share-book-select"
                                className="rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2 py-1 text-xs"
                              >
                                <option value="">Share Book (optional)</option>
                                {books.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.title}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {shareBookId && (
                              <input
                                type="number"
                                min={1}
                                value={shareChapterNumber}
                                onChange={(e) => setShareChapterNumber(e.target.value)}
                                placeholder="Share Ch. #"
                                className="w-24 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2 py-1 text-xs"
                              />
                            )}

                            {selectedGroup.bookId && (
                              <input
                                type="number"
                                min={1}
                                value={composeChapter}
                                onChange={(e) => setComposeChapter(e.target.value)}
                                placeholder="Ch. # spoiler"
                                className="w-28 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2 py-1 text-xs"
                              />
                            )}

                            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={composeSpoiler}
                                onChange={(e) => setComposeSpoiler(e.target.checked)}
                                className="h-3.5 w-3.5 rounded"
                              />
                              <span>Spoiler</span>
                            </label>
                          </div>

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={composeText}
                              onChange={(e) => setComposeText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  handleSendGroupMessage();
                                }
                              }}
                              placeholder={`Post in #${selectedGroup.name}...`}
                              data-testid="group-message-input"
                              className="min-h-[42px] flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-3 py-2 text-xs sm:text-sm"
                            />
                            <button
                              type="button"
                              disabled={!composeText.trim() && !shareBookId}
                              onClick={handleSendGroupMessage}
                              data-testid="group-send-btn"
                              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Post</span>
                            </button>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                          {user
                            ? 'Join this forum room to post, react, and share book excerpts.'
                            : 'Sign in and join this forum room to post messages.'}
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="p-6 text-xs text-[#57534E]">Select a forum room to view posts.</div>
                )}
              </section>

              <aside
                aria-label="Room participants"
                className="hidden xl:block overflow-y-auto rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#14161A] p-3"
              >
                {renderParticipantsContent()}
              </aside>
            </div>
          )}

          {/* MODE 3: GUILDS */}
          {activeTab === 'guilds' && (
            <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-visible">
              <GuildsPanel
                books={books}
                wallet={wallet}
                accessibility={accessibility}
                censorProfanity={censorProfanity}
                readerChapterByBookId={readerChapterByBookId}
                onWalletUpdated={onWalletUpdated}
                onOpenBook={onOpenBook}
                onOpenAuth={() => onOpenAuth?.()}
              />
            </div>
          )}

          {/* MODE 4: REAL-TIME TELEGRAM-STYLE DIRECT MESSAGES */}
          {activeTab === 'dms' && (
            <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-visible space-y-4">
              <div
                data-testid="dm-privacy-notice"
                className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-xs">
                  <Lock className="h-4 w-4 mt-0.5 shrink-0 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      Direct Message Privacy &amp; Storage Notice
                    </p>
                    <p className="mt-0.5 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      Direct messages stream in real time via WebSocket and are persisted on the server for safety moderation.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-xs">
                  <label htmlFor="dm-who-select" className="font-medium text-[#57534E] dark:text-[#A19E95] whitespace-nowrap">
                    Who can DM me:
                  </label>
                  <select
                    id="dm-who-select"
                    value={privacy?.whoCanMessageMe ?? 'everyone'}
                    onChange={(e) =>
                      handleUpdatePrivacy({
                        whoCanMessageMe: e.target.value as ChatPrivacySettings['whoCanMessageMe'],
                      })
                    }
                    data-testid="dm-privacy-who-select"
                    className="min-h-[38px] rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-2.5 py-1.5 text-xs"
                  >
                    <option value="everyone">Everyone (Requests first)</option>
                    <option value="mutuals">Shared Group Members Only</option>
                    <option value="nobody">Nobody (Disable DMs)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <aside className="lg:col-span-4 space-y-3">
                  <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-3.5 space-y-2 text-xs">
                    <p className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                      Send New DM Request
                    </p>
                    <input
                      type="text"
                      value={newDmRecipientUid}
                      onChange={(e) => setNewDmRecipientUid(e.target.value)}
                      placeholder="Recipient ID (e.g., reader-sample-1)"
                      className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newDmRecipientName}
                      onChange={(e) => setNewDmRecipientName(e.target.value)}
                      placeholder="Display name (optional)"
                      className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newDmFirstText}
                      onChange={(e) => setNewDmFirstText(e.target.value)}
                      placeholder="Message..."
                      className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!newDmRecipientUid.trim() || !newDmFirstText.trim()}
                      onClick={handleStartNewDm}
                      className="min-h-[40px] w-full rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
                    >
                      Send DM Request
                    </button>
                  </div>

                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setDmFilter('active')}
                      className={`min-h-[38px] flex-1 rounded-lg border py-1.5 font-medium cursor-pointer ${
                        dmFilter === 'active'
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'border-[#E5DFD3] dark:border-[#262A34]'
                      }`}
                    >
                      Inbox
                    </button>
                    <button
                      type="button"
                      onClick={() => setDmFilter('archived')}
                      className={`min-h-[38px] flex-1 rounded-lg border py-1.5 font-medium cursor-pointer ${
                        dmFilter === 'archived'
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'border-[#E5DFD3] dark:border-[#262A34]'
                      }`}
                    >
                      Archived
                    </button>
                  </div>

                  <div className="space-y-2">
                    {visibleDmThreads.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#D6CEBE] p-4 text-center text-xs text-[#57534E]">
                        No direct message threads yet.
                      </p>
                    ) : (
                      visibleDmThreads.map((t) => {
                        const otherUid =
                          t.participantUids.find((id) => id !== myActorId) ?? t.participantUids[1];
                        const otherName = t.participantNames[otherUid] ?? otherUid;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedDmId(t.id)}
                            className={`w-full rounded-xl border p-3 text-left text-xs cursor-pointer ${
                              selectedDmId === t.id
                                ? 'border-[#1E3A8A] bg-[#FFFFFF] dark:bg-[#171A23]'
                                : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF]/70 dark:bg-[#12141A]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">{otherName}</span>
                              <span className="font-code text-[10px] uppercase text-[#57534E]">
                                {t.status}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-[11px] text-[#57534E]">
                              {censorProfanityText(t.lastMessagePreview, censorProfanity)}
                            </p>
                          </button>
                        );
                      })
                    )}
                  </div>
                </aside>

                <div className="lg:col-span-8 space-y-3">
                  {selectedDm ? (
                    (() => {
                      const otherUid =
                        selectedDm.participantUids.find((id) => id !== myActorId) ??
                        selectedDm.participantUids[1];
                      const otherName = selectedDm.participantNames[otherUid] ?? otherUid;
                      const isMuted = privacy?.mutedThreadIds.includes(selectedDm.id);
                      const isArchived = privacy?.archivedThreadIds.includes(selectedDm.id);
                      const isBlocked = privacy?.blockedUserIds.includes(otherUid);

                      return (
                        <>
                          <LiveChatPane
                            channelId={`dm:${selectedDm.id}`}
                            variant="telegram"
                            title={otherName}
                            subtitle={`Direct Message · Status: ${selectedDm.status}`}
                            myActorId={myActorId}
                            requiresAuth
                            isSignedIn={Boolean(user)}
                            censorProfanity={censorProfanity}
                            onOpenAuth={onOpenAuth}
                            onMessageSent={(msg) => {
                              setDmThreads((prev) =>
                                prev.map((t) =>
                                  t.id === selectedDm.id
                                    ? {
                                        ...t,
                                        lastMessageAt: msg.createdAt,
                                        lastMessagePreview: msg.text.slice(0, 90),
                                      }
                                    : t
                                )
                              );
                            }}
                            headerActions={
                              <div className="flex flex-wrap items-center gap-1 text-xs">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGiftTarget({
                                      recipientType: 'user',
                                      recipientId: otherUid,
                                      recipientName: otherName,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2 py-1 text-[11px] cursor-pointer"
                                >
                                  <Gift className="h-3 w-3 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                                  <span>Gift</span>
                                </button>
                                {selectedDm.status === 'pending-request' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleRespondDm(selectedDm.id, 'accept')}
                                      className="rounded-lg bg-[#1E3A8A] px-2 py-1 text-[11px] text-white cursor-pointer"
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRespondDm(selectedDm.id, 'decline')}
                                      className="rounded-lg border border-red-300 px-2 py-1 text-[11px] text-red-700 cursor-pointer"
                                    >
                                      Decline
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRespondDm(selectedDm.id, isMuted ? 'unmute' : 'mute')
                                  }
                                  className="rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2 py-1 text-[11px] cursor-pointer"
                                >
                                  {isMuted ? 'Unmute' : 'Mute'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRespondDm(selectedDm.id, isArchived ? 'unarchive' : 'archive')
                                  }
                                  className="rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2 py-1 text-[11px] cursor-pointer"
                                >
                                  {isArchived ? 'Unarchive' : 'Archive'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdatePrivacy(
                                      isBlocked ? { unblockUid: otherUid } : { blockUid: otherUid }
                                    )
                                  }
                                  className="rounded-lg border border-red-300 dark:border-red-900 px-2 py-1 text-[11px] text-red-700 dark:text-red-300 cursor-pointer"
                                >
                                  {isBlocked ? 'Unblock' : 'Block'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportingTarget({
                                      targetType: 'user',
                                      targetId: otherUid,
                                      label: `DM with ${otherName}`,
                                    })
                                  }
                                  className="rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2 py-1 text-[11px] cursor-pointer"
                                >
                                  Report
                                </button>
                              </div>
                            }
                          />

                          {books.length > 0 && (
                            <div className="flex items-center gap-2 rounded-xl border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-2.5 text-xs">
                              <select
                                aria-label="Share a book to DM"
                                value={dmShareBookId}
                                onChange={(e) => setDmShareBookId(e.target.value)}
                                className="min-w-0 flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-2.5 py-1.5 text-xs"
                              >
                                <option value="">Attach &amp; share a book in this DM...</option>
                                {books.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.title}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!dmShareBookId}
                                onClick={handleShareBookToDm}
                                className="rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 shrink-0 cursor-pointer"
                              >
                                Share Book
                              </button>
                            </div>
                          )}
                        </>
                      );
                    })()
                  ) : (
                    <div className="rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-8 text-center text-xs text-[#57534E] dark:text-[#9CA3AF]">
                      Select a direct message thread or send a new DM request on the left to start chatting live.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* MODE 5: OPT-IN BOTS */}
          {activeTab === 'bots' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {(Object.keys(BOT_DESCRIPTIONS) as ChatBotId[]).map((botId) => {
                const pref = botPrefs.find((b) => b.botId === botId) ?? {
                  botId,
                  optedIn: false,
                  muted: false,
                  allowReadTaste: false,
                  updatedAt: '',
                };
                const meta = BOT_DESCRIPTIONS[botId];
                return (
                  <div
                    key={botId}
                    data-testid={`bot-card-${botId}`}
                    className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                          {meta.name}
                        </h2>
                        <span className="font-code text-[10px] uppercase text-[#57534E]">
                          {pref.optedIn ? (pref.muted ? 'Muted' : 'Active') : 'Opted Out'}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        {meta.summary}
                      </p>

                      <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-3 py-2 text-xs cursor-pointer">
                        <span>Opt In to {meta.name}</span>
                        <input
                          type="checkbox"
                          checked={pref.optedIn}
                          onChange={(e) => handleBotUpdate(botId, { optedIn: e.target.checked })}
                          data-testid={`bot-optin-${botId}`}
                          className="h-4 w-4 rounded"
                        />
                      </label>

                      {pref.optedIn && (
                        <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-3 py-2 text-xs cursor-pointer">
                          <span>Mute Bot Alerts</span>
                          <input
                            type="checkbox"
                            checked={pref.muted}
                            onChange={(e) => handleBotUpdate(botId, { muted: e.target.checked })}
                            className="h-4 w-4 rounded"
                          />
                        </label>
                      )}

                      {meta.requiresTasteConsent && (
                        <label className="flex items-center justify-between gap-2 rounded-lg border border-[#1E3A8A]/30 bg-[#1E3A8A]/5 dark:bg-[#2563EB]/10 px-3 py-2 text-xs cursor-pointer">
                          <span className="font-medium">Allow reading My Taste profile</span>
                          <input
                            type="checkbox"
                            checked={Boolean(pref.allowReadTaste)}
                            onChange={(e) =>
                              handleBotUpdate(botId, { allowReadTaste: e.target.checked })
                            }
                            data-testid="bot-allow-read-taste"
                            className="h-4 w-4 rounded"
                          />
                        </label>
                      )}
                    </div>

                    {pref.optedIn && (
                      <div className="space-y-2 border-t border-[#E5DFD3] dark:border-[#262A34] pt-3">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={botPrompts[botId] ?? ''}
                            onChange={(e) =>
                              setBotPrompts((prev) => ({ ...prev, [botId]: e.target.value }))
                            }
                            placeholder="Ask this bot..."
                            className="flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAskBot(botId)}
                            data-testid={`bot-ask-${botId}`}
                            className="rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                          >
                            Ask
                          </button>
                        </div>
                        {botReplies[botId] && (
                          <p
                            data-testid={`bot-reply-${botId}`}
                            className="rounded-lg bg-[#FAF8F5] dark:bg-[#171A23] p-2.5 text-[11px] leading-relaxed text-[#1C1917] dark:text-[#ECEAE4]"
                          >
                            {botReplies[botId]}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* MODE 6: ALERTS */}
          {activeTab === 'notifications' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-5 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 space-y-3 text-xs">
                <h2 className="font-reading text-base font-semibold">
                  Alert, Banner Privacy &amp; Quiet Hours
                </h2>
                {notifPrefs && (
                  <>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] p-2.5 cursor-pointer">
                      <span>Show unread badge counters</span>
                      <input
                        type="checkbox"
                        checked={notifPrefs.showUnreadBadge}
                        onChange={(e) =>
                          handleUpdateNotifPrefs({ showUnreadBadge: e.target.checked })
                        }
                        className="h-4 w-4 rounded"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] p-2.5 cursor-pointer">
                      <span>Notification sound alerts</span>
                      <input
                        type="checkbox"
                        checked={notifPrefs.soundEnabled}
                        onChange={(e) => handleUpdateNotifPrefs({ soundEnabled: e.target.checked })}
                        className="h-4 w-4 rounded"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] p-2.5 cursor-pointer">
                      <span>Show message text previews on banners</span>
                      <input
                        type="checkbox"
                        checked={notifPrefs.previewOnBanner}
                        onChange={(e) =>
                          handleUpdateNotifPrefs({ previewOnBanner: e.target.checked })
                        }
                        className="h-4 w-4 rounded"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] p-2.5 cursor-pointer">
                      <span>Enable Quiet Hours</span>
                      <input
                        type="checkbox"
                        checked={notifPrefs.quietHoursEnabled}
                        onChange={(e) =>
                          handleUpdateNotifPrefs({ quietHoursEnabled: e.target.checked })
                        }
                        className="h-4 w-4 rounded"
                      />
                    </label>
                    {notifPrefs.quietHoursEnabled && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-[#57534E]">Start</label>
                          <input
                            type="time"
                            value={notifPrefs.quietHoursStart}
                            onChange={(e) =>
                              handleUpdateNotifPrefs({ quietHoursStart: e.target.value })
                            }
                            className="mt-0.5 w-full rounded border border-[#E5DFD3] dark:border-[#262A34] px-2 py-1"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[#57534E]">End</label>
                          <input
                            type="time"
                            value={notifPrefs.quietHoursEnd}
                            onChange={(e) =>
                              handleUpdateNotifPrefs({ quietHoursEnd: e.target.value })
                            }
                            className="mt-0.5 w-full rounded border border-[#E5DFD3] dark:border-[#262A34] px-2 py-1"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="lg:col-span-7 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-reading text-base font-semibold">
                    Recent Community Notifications ({notifications.length})
                  </h2>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleMarkNotificationsRead()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2.5 py-1 text-xs font-medium cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mark All Read</span>
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                    No notifications yet. Opt into bots or join a discussion forum to receive updates.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-lg border p-3 text-xs flex items-start justify-between gap-2 ${
                          n.read
                            ? 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23]'
                            : 'border-[#1E3A8A]/40 bg-[#1E3A8A]/5 dark:bg-[#3B82F6]/10'
                        }`}
                      >
                        <div>
                          <p className="font-semibold">{n.title}</p>
                          <p className="mt-0.5 text-[#57534E] dark:text-[#A19E95]">
                            {notifPrefs?.previewOnBanner === false
                              ? 'Preview hidden for privacy.'
                              : n.body}
                          </p>
                        </div>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => handleMarkNotificationsRead(n.id)}
                            className="shrink-0 text-[11px] font-medium text-[#1E3A8A] dark:text-[#93C5FD] underline cursor-pointer"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Slide-Over Community Navigation Drawer */}
      {mobileNavOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Community navigation drawer"
          data-testid="mobile-community-drawer"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-50 flex bg-black/50 lg:hidden"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="h-full w-[82vw] max-w-80 overflow-y-auto bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#14161A] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between border-b border-[#E5DFD3] dark:border-[#262A34] pb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#9CA3AF]">
                Community Navigation
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close community drawer"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderNavigationSidebar()}
          </aside>
        </div>
      )}

      {/* Virtual Gift Modal */}
      {giftTarget && (
        <VirtualGiftModal
          isOpen
          recipientType={giftTarget.recipientType}
          recipientId={giftTarget.recipientId}
          recipientName={giftTarget.recipientName}
          contextGroupId={giftTarget.contextGroupId ?? null}
          wallet={wallet}
          onClose={() => setGiftTarget(null)}
          onOpenAuth={() => onOpenAuth?.()}
          onGiftSent={(_tx, nextWallet) => {
            onWalletUpdated?.(nextWallet);
            setStatusMsg(`Virtual gift sent to ${giftTarget.recipientName}!`);
          }}
        />
      )}

      {/* Inline Abuse Report Modal */}
      {reportingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-5 space-y-3">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-sm font-semibold">Report {reportingTarget.label}</h3>
            </div>
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason (e.g., harassment, unmarked major spoiler, spam)"
              className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingTarget(null)}
                className="rounded-lg border border-[#E5DFD3] px-3 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!reportReason.trim()}
                onClick={() => void handleSubmitReport()}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
