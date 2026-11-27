import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  Hash,
  Reply,
  Send,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  dedupeLiveChatMessages,
  shouldGroupLiveMessageWithPrevious,
  validateLiveChatText,
} from '../../../shared/liveChat';
import { censorProfanityText } from '../../../shared/contentModeration';
import type {
  LiveChatChannel,
  LiveChatMessage,
  LiveChatOnlineUser,
  LiveChatWsServerEvent,
} from '../../../shared/types';
import { api, getApiAuthToken, getClientSessionId } from '../../services/api';

interface LiveChatPaneProps {
  channelId: string;
  channelMeta?: LiveChatChannel | null;
  variant: 'discord' | 'telegram';
  title: string;
  subtitle: string;
  myActorId: string;
  requiresAuth?: boolean;
  isSignedIn: boolean;
  censorProfanity?: boolean;
  onOpenAuth?: () => void;
  onMessageSent?: (message: LiveChatMessage) => void;
  headerActions?: React.ReactNode;
}

const LIVE_REACTIONS = ['👍', '❤️', '✨', '🔥'];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function LiveChatPane({
  channelId,
  channelMeta = null,
  variant,
  title,
  subtitle,
  myActorId,
  requiresAuth = false,
  isSignedIn,
  censorProfanity = true,
  onOpenAuth,
  onMessageSent,
  headerActions,
}: LiveChatPaneProps) {
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<LiveChatOnlineUser[]>([]);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [composerText, setComposerText] = useState('');
  const [replyingTo, setReplyingTo] = useState<LiveChatMessage | null>(null);
  const [connectionState, setConnectionState] = useState<'connecting' | 'open' | 'reconnecting'>(
    'connecting'
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentAtRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const activeChannelRef = useRef(channelId);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const onMessageSentRef = useRef(onMessageSent);
  onMessageSentRef.current = onMessageSent;
  activeChannelRef.current = channelId;

  // Scroll to bottom smoothly when message count grows or mobile visualViewport shrinks
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, channelId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const keepPinnedToBottom = () => {
      if (window.innerWidth < 1024 && window.scrollY !== 0) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
      window.requestAnimationFrame(() => {
        const el = scrollContainerRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
    };
    const vv = window.visualViewport;
    vv?.addEventListener('resize', keepPinnedToBottom);
    window.addEventListener('resize', keepPinnedToBottom);
    return () => {
      vv?.removeEventListener('resize', keepPinnedToBottom);
      window.removeEventListener('resize', keepPinnedToBottom);
    };
  }, []);

  useEffect(() => {
    setReplyingTo(null);
  }, [channelId]);

  // Hydrate initial messages via HTTP so channel switch feels instantaneous
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setTypingUsers({});

    void (async () => {
      if (requiresAuth && !isSignedIn) {
        if (!cancelled) {
          setMessages([]);
          setLoading(false);
        }
        return;
      }
      try {
        const res = await api.getLiveChatMessages(channelId);
        if (!cancelled) {
          setMessages(res.messages);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load live messages.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [channelId, requiresAuth, isSignedIn]);

  // Persistent WebSocket lifecycle with exponential backoff & channel join
  useEffect(() => {
    let disposed = false;

    const connectSocket = async () => {
      if (disposed) return;
      setConnectionState(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');

      const token = isSignedIn ? await getApiAuthToken() : null;
      if (disposed) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = new URL(`${protocol}//${window.location.host}/ws/live-chat`);
      url.searchParams.set('clientId', getClientSessionId());
      if (token) {
        url.searchParams.set('token', token);
      }

      const ws = new WebSocket(url.toString());
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setConnectionState('open');
        setError(null);
        ws.send(JSON.stringify({ type: 'join', channelId: activeChannelRef.current }));
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        let payload: LiveChatWsServerEvent;
        try {
          payload = JSON.parse(String(event.data)) as LiveChatWsServerEvent;
        } catch {
          return;
        }

        if (payload.type === 'error') {
          setError(payload.message);
          return;
        }

        if (payload.channelId !== activeChannelRef.current) return;

        if (payload.type === 'joined') {
          setMessages((prev) => dedupeLiveChatMessages(prev, payload.messages));
          setOnlineUsers(payload.onlineUsers);
          setLoading(false);
          return;
        }

        if (payload.type === 'presence') {
          setOnlineUsers(payload.onlineUsers);
          return;
        }

        if (payload.type === 'typing') {
          if (payload.uid === myActorId) return;
          setTypingUsers((prev) => {
            const next = { ...prev };
            if (payload.isTyping) {
              next[payload.uid] = payload.displayName;
            } else {
              delete next[payload.uid];
            }
            return next;
          });
          return;
        }

        if (payload.type === 'message:new') {
          setMessages((prev) => dedupeLiveChatMessages(prev, payload.message));
          setTypingUsers((prev) => {
            if (!prev[payload.message.senderUid]) return prev;
            const next = { ...prev };
            delete next[payload.message.senderUid];
            return next;
          });
          if (payload.message.senderUid === myActorId) {
            onMessageSentRef.current?.(payload.message);
          }
          return;
        }

        if (payload.type === 'message:updated') {
          setMessages((prev) => dedupeLiveChatMessages(prev, payload.message));
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        wsRef.current = null;
        setConnectionState('reconnecting');
        const delayMs = Math.min(12000, 1000 * Math.pow(2, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(() => {
          void connectSocket();
        }, delayMs);
      };
    };

    void connectSocket();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (typingTimeoutRef.current !== null) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      const ws = wsRef.current;
      if (ws) {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'leave', channelId }));
          }
          ws.close();
        } catch {
          // ignore close errors
        }
      }
      wsRef.current = null;
    };
  }, [channelId, isSignedIn, myActorId]);

  const sendTypingSignal = useCallback(
    (isTyping: boolean) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(
        JSON.stringify({
          type: 'typing',
          channelId,
          isTyping,
        })
      );
    },
    [channelId]
  );

  const handleComposerChange = (value: string) => {
    setComposerText(value);
    const now = Date.now();
    if (value.trim() && now - lastTypingSentAtRef.current > 1200) {
      lastTypingSentAtRef.current = now;
      sendTypingSignal(true);
    }
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      sendTypingSignal(false);
    }, 2200);
  };

  const handleSend = async () => {
    if (requiresAuth && !isSignedIn) {
      onOpenAuth?.();
      return;
    }
    const check = validateLiveChatText(composerText);
    if (!check.ok) return;

    const replyTargetId = replyingTo?.id ?? null;
    setError(null);
    setComposerText('');
    setReplyingTo(null);
    sendTypingSignal(false);

    const clientMsgId = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const ws = wsRef.current;

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'message:send',
          channelId,
          clientMsgId,
          text: check.text,
          replyToMessageId: replyTargetId,
        })
      );
      return;
    }

    // Fallback over REST if WebSocket is still mid-reconnect
    try {
      const res = await api.postLiveChatMessage(channelId, check.text, replyTargetId);
      setMessages((prev) => dedupeLiveChatMessages(prev, res.message));
      onMessageSentRef.current?.(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'message:react',
          channelId,
          messageId,
          emoji,
        })
      );
      return;
    }
    try {
      const res = await api.toggleLiveChatReaction(channelId, messageId, emoji);
      setMessages((prev) => dedupeLiveChatMessages(prev, res.message));
    } catch {
      // ignore transient error
    }
  };

  const typingNames = useMemo(() => Object.values(typingUsers), [typingUsers]);

  return (
    <section
      data-testid={variant === 'discord' ? 'live-chat-discord-pane' : 'live-chat-telegram-pane'}
      className="flex flex-col flex-1 min-h-0 h-full lg:h-[min(600px,calc(100vh-14.5rem))] rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] overflow-hidden"
    >
      {/* Live Stream Header */}
      <div className="border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#171A23] px-3.5 sm:px-4 py-2.5 sm:py-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg shrink-0 ${
                variant === 'telegram'
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : 'bg-[#1E3A8A]/10 sepia:bg-[#78350F]/15 dark:bg-[#3B82F6]/20 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]'
              }`}
            >
              {variant === 'discord' ? (
                <Hash className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
            <h2 className="font-reading text-sm sm:text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] truncate">
              {title}
            </h2>
            <span
              data-testid="live-chat-status-badge"
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-code text-[10px] font-medium shrink-0 ${
                connectionState === 'open'
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {connectionState === 'open' ? (
                <>
                  <Wifi className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Live</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Syncing</span>
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              data-testid="live-chat-online-count"
              title={
                onlineUsers.length > 0
                  ? `Active right now: ${onlineUsers.map((u) => u.displayName).join(', ')}`
                  : 'No other active readers right now'
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2 py-0.5 sm:px-2.5 sm:py-1 font-code text-[10px] sm:text-[11px] tabular-nums text-[#57534E] dark:text-[#9CA3AF] whitespace-nowrap"
            >
              <Users className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>{Math.max(1, onlineUsers.length)} online</span>
            </span>
            {headerActions}
          </div>
        </div>

        {(channelMeta?.topic || subtitle) && (
          <p className="mt-1 pl-9 sm:pl-10 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] truncate">
            {channelMeta?.topic || subtitle}
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mx-4 mt-2.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 shrink-0"
        >
          {error}
        </div>
      )}

      {/* Message Feed: Discord Compact Stream OR Telegram Bubble Stream */}
      <div
        ref={scrollContainerRef}
        data-testid="live-chat-messages-feed"
        className={`flex-1 overflow-y-auto px-4 py-3 ${
          variant === 'telegram'
            ? 'space-y-2.5 bg-[#EFECE4]/55 sepia:bg-[#EFE4CC]/55 dark:bg-[#0D1117]'
            : 'space-y-0.5'
        }`}
      >
        {loading ? (
          <div className="space-y-3 py-4" aria-busy="true">
            <div className="h-10 w-3/4 animate-pulse rounded-lg bg-[#E5DFD3]/45 dark:bg-[#1C202B]" />
            <div className="h-10 w-1/2 animate-pulse rounded-lg bg-[#E5DFD3]/45 dark:bg-[#1C202B]" />
          </div>
        ) : requiresAuth && !isSignedIn ? (
          <div className="flex flex-col items-center justify-center py-12 text-center space-y-3">
            <p className="text-xs sm:text-sm text-[#57534E] dark:text-[#9CA3AF] max-w-sm">
              Sign in to view and send real-time direct messages.
            </p>
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[40px] rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                Sign In to Chat
              </button>
            )}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <p className="text-xs text-[#57534E] dark:text-[#9CA3AF]">
              No messages here yet. Start the live conversation below!
            </p>
          </div>
        ) : variant === 'telegram' ? (
          /* Telegram-Style Live Bubbles with Reply Quotes, Reactions & Double-Checkmarks */
          messages.map((msg) => {
            const isMine = msg.senderUid === myActorId;
            const reactionEntries = Object.entries(msg.reactions || {}).filter(
              ([, uids]) => uids.length > 0
            );
            return (
              <div
                key={msg.id}
                data-testid={`live-telegram-msg-${msg.id}`}
                className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
              >
                {!isMine && (
                  <span
                    aria-hidden="true"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-600/15 dark:bg-sky-500/20 text-[10px] font-semibold text-sky-800 dark:text-sky-300"
                  >
                    {getInitials(msg.senderName)}
                  </span>
                )}

                <div
                  className={`flex flex-col ${
                    isMine ? 'items-end' : 'items-start'
                  } max-w-[82%] sm:max-w-[70%]`}
                >
                  <div
                    className={`rounded-2xl px-3.5 py-2 text-xs sm:text-sm leading-relaxed shadow-xs ${
                      isMine
                        ? 'rounded-br-sm bg-[#2563EB] sepia:bg-[#78350F] dark:bg-[#2B5278] text-white'
                        : 'rounded-bl-sm border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#243042] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#182533] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]'
                    }`}
                  >
                    {!isMine && (
                      <span className="mb-0.5 block text-[11px] font-semibold text-sky-700 sepia:text-[#78350F] dark:text-sky-300">
                        {msg.senderName}
                      </span>
                    )}

                    {msg.replyToText && (
                      <div
                        className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-[11px] ${
                          isMine
                            ? 'border-white/70 bg-white/15 text-white/95'
                            : 'border-sky-600 bg-sky-500/8 dark:bg-sky-400/10 text-[#57534E] dark:text-[#CBD5E1]'
                        }`}
                      >
                        <p className="font-semibold truncate">{msg.replyToSenderName || 'Reply'}</p>
                        <p className="truncate opacity-85">
                          {censorProfanityText(msg.replyToText, censorProfanity)}
                        </p>
                      </div>
                    )}

                    <p className="whitespace-pre-wrap break-words">
                      {censorProfanityText(msg.text, censorProfanity)}
                    </p>

                    <div
                      className={`mt-1 flex items-center justify-end gap-1 font-code text-[10px] tabular-nums ${
                        isMine ? 'text-white/80' : 'text-[#78716C] dark:text-[#9CA3AF]'
                      }`}
                    >
                      <span>{msg.createdAt.slice(11, 16)}</span>
                      {isMine && (
                        <CheckCheck
                          className="h-3 w-3 text-sky-200 dark:text-sky-300"
                          aria-label="Delivered"
                        />
                      )}
                    </div>
                  </div>

                  {reactionEntries.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {reactionEntries.map(([emoji, uids]) => {
                        const reacted = uids.includes(myActorId);
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleToggleReaction(msg.id, emoji)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] cursor-pointer ${
                              reacted
                                ? 'border-sky-600 bg-sky-500/15 dark:border-sky-400 dark:bg-sky-500/25 text-sky-800 dark:text-sky-200'
                                : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#171A23] text-[#57534E] dark:text-[#9CA3AF]'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span className="font-code text-[10px] tabular-nums">{uids.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick Hover Actions (Telegram Reply & Reactions) */}
                  <div className="mt-1 hidden group-hover:flex items-center gap-0.5 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-0.5 shadow-sm">
                    <button
                      type="button"
                      onClick={() => setReplyingTo(msg)}
                      aria-label={`Reply to ${msg.senderName}`}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#57534E] dark:text-[#9CA3AF] hover:bg-[#F3EFE8] dark:hover:bg-[#1C202B] cursor-pointer"
                    >
                      <Reply className="h-3 w-3" aria-hidden="true" />
                      <span>Reply</span>
                    </button>
                    {LIVE_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void handleToggleReaction(msg.id, emoji)}
                        aria-label={`React ${emoji}`}
                        className="rounded px-1.5 py-0.5 text-xs hover:bg-[#F3EFE8] dark:hover:bg-[#1C202B] cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          /* Discord-Style Compact Continuous Chat Stream */
          messages.map((msg, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : null;
            const grouped = shouldGroupLiveMessageWithPrevious(prev, msg);
            const reactionEntries = Object.entries(msg.reactions || {}).filter(
              ([, uids]) => uids.length > 0
            );

            return (
              <div
                key={msg.id}
                data-testid={`live-discord-msg-${msg.id}`}
                className={`group relative flex items-start gap-3 rounded-lg px-2 py-1 hover:bg-[#FAF8F5] sepia:hover:bg-[#F4ECD8] dark:hover:bg-[#171A23] transition-colors ${
                  grouped && !msg.replyToText ? 'mt-0' : 'mt-2.5 pt-1.5'
                }`}
              >
                {grouped && !msg.replyToText ? (
                  <span className="w-8 shrink-0 pt-0.5 text-right font-code text-[9px] tabular-nums text-transparent group-hover:text-[#78716C] dark:group-hover:text-[#9CA3AF] select-none">
                    {msg.createdAt.slice(11, 16)}
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1E3A8A]/12 sepia:bg-[#78350F]/15 dark:bg-[#3B82F6]/20 text-[11px] font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
                  >
                    {getInitials(msg.senderName)}
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  {msg.replyToText && (
                    <div className="mb-1 flex items-center gap-1.5 border-l-2 border-[#1E3A8A]/50 dark:border-[#60A5FA]/60 pl-2 text-[11px] text-[#57534E] dark:text-[#9CA3AF] truncate">
                      <Reply className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="font-semibold">{msg.replyToSenderName || 'Reader'}:</span>
                      <span className="truncate">
                        {censorProfanityText(msg.replyToText, censorProfanity)}
                      </span>
                    </div>
                  )}

                  {(!grouped || Boolean(msg.replyToText)) && (
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
                        {msg.senderName}
                      </span>
                      {msg.senderRole && msg.senderRole !== 'member' && (
                        <span className="rounded bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-1.5 py-0.2 font-code text-[10px] uppercase text-[#1E3A8A] dark:text-[#93C5FD]">
                          {msg.senderRole}
                        </span>
                      )}
                      <span className="font-code text-[10px] tabular-nums text-[#78716C] dark:text-[#9CA3AF]">
                        {msg.createdAt.slice(11, 16)}
                      </span>
                    </div>
                  )}

                  <p className="text-xs sm:text-sm leading-relaxed text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] whitespace-pre-wrap break-words">
                    {censorProfanityText(msg.text, censorProfanity)}
                  </p>

                  {reactionEntries.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {reactionEntries.map(([emoji, uids]) => {
                        const reacted = uids.includes(myActorId);
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleToggleReaction(msg.id, emoji)}
                            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] cursor-pointer ${
                              reacted
                                ? 'border-[#1E3A8A] bg-[#1E3A8A]/12 dark:border-[#60A5FA] dark:bg-[#3B82F6]/20 text-[#1E3A8A] dark:text-[#93C5FD]'
                                : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#171A23] text-[#57534E] dark:text-[#9CA3AF]'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span className="font-code text-[10px] tabular-nums">{uids.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Quick Hover Reply & Reactions (Discord-style) */}
                <div className="hidden group-hover:flex items-center gap-0.5 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-0.5 shadow-sm shrink-0">
                  <button
                    type="button"
                    onClick={() => setReplyingTo(msg)}
                    aria-label={`Reply to ${msg.senderName}`}
                    className="rounded px-1.5 py-0.5 text-xs text-[#57534E] dark:text-[#9CA3AF] hover:bg-[#F3EFE8] dark:hover:bg-[#1C202B] cursor-pointer"
                  >
                    <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  {LIVE_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => void handleToggleReaction(msg.id, emoji)}
                      aria-label={`React ${emoji}`}
                      className="rounded px-1.5 py-0.5 text-xs hover:bg-[#F3EFE8] dark:hover:bg-[#1C202B] cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Real-time Typing Indicator, Active Reply Bar + Bottom Composer */}
      <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#171A23] px-3 py-2.5 shrink-0">
        {replyingTo && (
          <div
            data-testid="live-chat-reply-preview"
            className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-2 border-[#1E3A8A] dark:border-[#60A5FA] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] px-2.5 py-1.5 text-xs"
          >
            <div className="min-w-0">
              <p className="font-semibold text-[#1E3A8A] dark:text-[#93C5FD] truncate">
                Replying to {replyingTo.senderName}
              </p>
              <p className="truncate text-[11px] text-[#57534E] dark:text-[#9CA3AF]">
                {censorProfanityText(replyingTo.text, censorProfanity)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              aria-label="Cancel reply"
              className="rounded p-1 text-[#57534E] hover:text-[#1C1917] dark:hover:text-[#F1F3F5] cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {typingNames.length > 0 && (
          <p
            data-testid="live-chat-typing-indicator"
            className="mb-1.5 px-1 text-[11px] font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]"
          >
            {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
          </p>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={composerText}
            onChange={(e) => handleComposerChange(e.target.value)}
            onFocus={() => {
              if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                window.setTimeout(() => {
                  if (window.scrollY !== 0) window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
                  const el = scrollContainerRef.current;
                  if (el) el.scrollTop = el.scrollHeight;
                }, 40);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            disabled={requiresAuth && !isSignedIn}
            placeholder={
              variant === 'telegram'
                ? 'Write a Telegram message...'
                : `Message #${channelMeta?.name || channelId}...`
            }
            data-testid="live-chat-composer-input"
            className="min-h-[44px] sm:min-h-[40px] min-w-0 flex-1 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] px-3.5 py-2 text-xs sm:text-sm text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none disabled:opacity-50"
          />
          <button
            type="button"
            disabled={!composerText.trim() || (requiresAuth && !isSignedIn)}
            onClick={() => void handleSend()}
            data-testid="live-chat-send-btn"
            aria-label="Send live message"
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-45 shrink-0 cursor-pointer"
          >
            <Send className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </div>
    </section>
  );
}
