import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Calendar,
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  Lock,
  LogIn,
  MessageSquare,
  Palette,
  Plus,
  Send,
  Shield,
  Users,
  Vote,
} from 'lucide-react';
import {
  evaluateGuildProposal,
  GUILD_COSMETIC_PRESETS,
  isGuildOfficer,
  tallyGuildElection,
} from '../../../shared/guildGovernance';
import { censorProfanityText } from '../../../shared/contentModeration';
import type {
  AccessibilitySettings,
  BookSummary,
  CoinWallet,
  GuildElection,
  GuildProposalKind,
  GuildRecord,
} from '../../../shared/types';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { BookShareCard } from './BookShareCard';
import { VirtualGiftModal } from './VirtualGiftModal';

interface GuildsPanelProps {
  books: BookSummary[];
  wallet?: CoinWallet | null;
  accessibility: AccessibilitySettings;
  censorProfanity?: boolean;
  readerChapterByBookId: Record<string, number>;
  onWalletUpdated?: (wallet: CoinWallet) => void;
  onOpenBook?: (bookId: string, chapterNumber?: number | null) => void;
  onOpenAuth: () => void;
}

type GuildSubTab = 'channels' | 'shelf-meetings' | 'governance' | 'treasury';

export function GuildsPanel({
  books,
  wallet = null,
  accessibility,
  censorProfanity = true,
  readerChapterByBookId,
  onWalletUpdated,
  onOpenBook,
  onOpenAuth,
}: GuildsPanelProps) {
  const { user } = useAuth();
  const [guilds, setGuilds] = useState<GuildRecord[]>([]);
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string>('hall');
  const [subTab, setSubTab] = useState<GuildSubTab>('channels');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Create Guild drawer
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCrest, setNewCrest] = useState('🏮');
  const [newMotto, setNewMotto] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newVisibility, setNewVisibility] = useState<'open' | 'application' | 'invite-only'>('open');

  // Join invite code / application note
  const [joinInput, setJoinInput] = useState('');

  // Channel chat + book share composer
  const [chatText, setChatText] = useState('');
  const [shareBookId, setShareBookId] = useState('');
  const [shareChapterNumber, setShareChapterNumber] = useState('');
  const [shareSpoiler, setShareSpoiler] = useState(false);

  // Gift modal
  const [giftModalOpen, setGiftModalOpen] = useState(false);

  // Election create form
  const [electionTitle, setElectionTitle] = useState('');
  const [electionRole, setElectionRole] = useState<GuildElection['targetRole']>('council');
  const [electionKind, setElectionKind] = useState<GuildElection['kind']>('election');

  // Treasury donation & proposal forms
  const [donateCoin, setDonateCoin] = useState<'silver' | 'gold'>('silver');
  const [donateAmount, setDonateAmount] = useState('25');
  const [proposalTitle, setProposalTitle] = useState('');
  const [proposalDesc, setProposalDesc] = useState('');
  const [proposalKind, setProposalKind] = useState<GuildProposalKind>('cosmetic-unlock');
  const [proposalCosmeticId, setProposalCosmeticId] = useState(GUILD_COSMETIC_PRESETS[1]?.id ?? '');

  // Shared shelf & meetings
  const [pinBookId, setPinBookId] = useState('');
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingAgenda, setMeetingAgenda] = useState('');

  const loadGuilds = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listGuilds();
      setGuilds(res.guilds);
      setSelectedGuildId((prev) => {
        if (prev && res.guilds.some((g) => g.id === prev)) return prev;
        return res.guilds[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load guilds.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGuilds();
  }, [loadGuilds]);

  const activeGuild = useMemo(
    () => guilds.find((g) => g.id === selectedGuildId) ?? null,
    [guilds, selectedGuildId]
  );

  useEffect(() => {
    if (activeGuild && !activeGuild.channels.some((c) => c.id === activeChannelId)) {
      setActiveChannelId(activeGuild.channels[0]?.id ?? 'hall');
    }
  }, [activeGuild, activeChannelId]);

  const myMembership = useMemo(
    () => (user && activeGuild ? activeGuild.members.find((m) => m.uid === user.uid) : undefined),
    [activeGuild, user]
  );
  const isMember = Boolean(myMembership);
  const isOfficer = isGuildOfficer(myMembership);

  // Accessibility settings always override guild decorative cosmetics
  const decorationsAllowed =
    accessibility.contrastMode === 'standard' &&
    !accessibility.simplifiedInterface &&
    !accessibility.reducedMotion;

  const activeCosmetic = useMemo(
    () =>
      activeGuild?.activeCosmeticId
        ? GUILD_COSMETIC_PRESETS.find((c) => c.id === activeGuild.activeCosmeticId) ?? null
        : null,
    [activeGuild]
  );

  const replaceGuild = (updated: GuildRecord) => {
    setGuilds((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
  };

  const requireSignInOr = (fn: () => Promise<void>) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    void fn();
  };

  const handleCreateGuild = () =>
    requireSignInOr(async () => {
      if (!newName.trim()) return;
      setError(null);
      try {
        const res = await api.createGuild({
          name: newName.trim(),
          crest: newCrest.trim() || '🏮',
          motto: newMotto.trim(),
          description: newDesc.trim() || 'A collaborative global reading guild.',
          visibility: newVisibility,
        });
        setGuilds((prev) => [res.guild, ...prev]);
        setSelectedGuildId(res.guild.id);
        setShowCreate(false);
        setNewName('');
        setNewMotto('');
        setNewDesc('');
        setStatusMsg(`Founded guild "${res.guild.name}".`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create guild.');
      }
    });

  const handleJoinGuild = (guild: GuildRecord) =>
    requireSignInOr(async () => {
      setError(null);
      try {
        const res = await api.joinGuild(guild.id, {
          inviteCode: guild.visibility === 'invite-only' ? joinInput.trim() : undefined,
          note: guild.visibility === 'application' ? joinInput.trim() : undefined,
        });
        replaceGuild(res.guild);
        setJoinInput('');
        setStatusMsg(
          res.joined
            ? `Joined ${guild.name}!`
            : `Application submitted to ${guild.name} stewards.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to join guild.');
      }
    });

  const handlePostMessage = () =>
    requireSignInOr(async () => {
      if (!activeGuild || (!chatText.trim() && !shareBookId)) return;
      setError(null);
      try {
        const parsedChapter = shareChapterNumber.trim() ? Number(shareChapterNumber) : null;
        const res = await api.postGuildChannelMessage(activeGuild.id, activeChannelId, {
          text: chatText.trim() || 'Shared a reading recommendation.',
          shareBookId: shareBookId || null,
          shareChapterNumber:
            parsedChapter && Number.isFinite(parsedChapter) && parsedChapter > 0
              ? parsedChapter
              : null,
          shareIsSpoiler: shareSpoiler,
        });
        replaceGuild(res.guild);
        setChatText('');
        setShareBookId('');
        setShareChapterNumber('');
        setShareSpoiler(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to post guild message.');
      }
    });

  const activeChannelMessages = useMemo(() => {
    if (!activeGuild) return [];
    const targetGroupId = `${activeGuild.id}:${activeChannelId}`;
    return activeGuild.messages.filter(
      (m) => m.groupId === targetGroupId || (!m.groupId.includes(':') && activeChannelId === 'hall')
    );
  }, [activeGuild, activeChannelId]);

  const sharedBooks = useMemo(
    () =>
      activeGuild
        ? activeGuild.sharedBookIds
            .map((id) => books.find((b) => b.id === id))
            .filter((b): b is BookSummary => Boolean(b))
        : [],
    [activeGuild, books]
  );

  return (
    <div data-testid="guilds-panel" className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
        >
          {error}
        </div>
      )}
      {statusMsg && (
        <div
          role="status"
          className="rounded-xl border border-[#1E3A8A]/30 bg-[#1E3A8A]/8 dark:bg-[#2563EB]/15 px-3.5 py-2 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
        >
          {statusMsg}
        </div>
      )}

      {!user && (
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>
              Browse public guilds freely. Sign in to join guilds, cast secret 1-member/1-vote ballots, or gift the treasury.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3 py-1.5 font-medium text-white cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign In</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Left Guild Directory Sidebar */}
        <aside className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              Private Guilds ({guilds.length})
            </h2>
            <button
              type="button"
              onClick={() => (user ? setShowCreate((v) => !v) : onOpenAuth())}
              data-testid="guild-create-toggle"
              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Found Guild</span>
            </button>
          </div>

          {showCreate && (
            <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-3 space-y-2 text-xs">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCrest}
                  onChange={(e) => setNewCrest(e.target.value)}
                  maxLength={4}
                  aria-label="Guild crest emoji"
                  className="w-12 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5 text-center"
                />
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Guild name"
                  className="flex-1 min-w-0 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
                />
              </div>
              <input
                type="text"
                value={newMotto}
                onChange={(e) => setNewMotto(e.target.value)}
                placeholder="Guild motto (optional)"
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
              />
              <textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                rows={2}
                placeholder="Charter & reading focus"
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
              />
              <select
                value={newVisibility}
                onChange={(e) =>
                  setNewVisibility(e.target.value as 'open' | 'application' | 'invite-only')
                }
                aria-label="Guild membership visibility"
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
              >
                <option value="open">Open Enrollment</option>
                <option value="application">Application Review</option>
                <option value="invite-only">Private (Invite-Only)</option>
              </select>
              <button
                type="button"
                disabled={!newName.trim()}
                onClick={handleCreateGuild}
                className="min-h-[38px] w-full rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] py-1.5 font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                Create Guild
              </button>
            </div>
          )}

          <div className="space-y-2">
            {loading ? (
              <div className="h-24 animate-pulse rounded-xl bg-[#E5DFD3]/40 dark:bg-[#22252B]" />
            ) : (
              guilds.map((guild) => {
                const active = activeGuild?.id === guild.id;
                return (
                  <button
                    key={guild.id}
                    type="button"
                    onClick={() => setSelectedGuildId(guild.id)}
                    data-testid={`guild-card-${guild.id}`}
                    className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1E3A8A] sepia:border-[#78350F] dark:border-[#60A5FA] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20]'
                        : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF]/70 dark:bg-[#1A1C20]/70 hover:border-[#1E3A8A]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs sm:text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                        <span aria-hidden="true">{guild.crest} </span>
                        {guild.name}
                      </span>
                      <span className="shrink-0 rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-1.5 py-0.5 font-code text-[10px] uppercase text-[#57534E] dark:text-[#A19E95]">
                        {guild.visibility}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#57534E] dark:text-[#A19E95] line-clamp-2">
                      {guild.motto || guild.description}
                    </p>
                    <p className="mt-1.5 font-code text-[10px] text-[#78716C] dark:text-[#8E8A82]">
                      {guild.members.length} members · Treasury {guild.treasuryGold}G/{guild.treasurySilver}S
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Guild Space */}
        <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-4 min-w-0">
          {!activeGuild ? (
            <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
              Select a guild to view its hall, elected council, and shared library shelf.
            </p>
          ) : (
            <>
              {/* Guild Header (respects accessibility override over cosmetics) */}
              <div
                data-testid="guild-header"
                style={
                  decorationsAllowed && activeCosmetic
                    ? { borderLeftWidth: '4px', borderLeftColor: activeCosmetic.accentColorHex }
                    : undefined
                }
                className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xl" aria-hidden="true">
                        {activeGuild.crest}
                      </span>
                      <h3 className="font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                        {activeGuild.name}
                      </h3>
                      {decorationsAllowed && activeCosmetic && (
                        <span className="rounded-md border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-0.5 text-[10px] font-medium text-[#1E3A8A] dark:text-[#93C5FD]">
                          {activeCosmetic.badgeLabel}
                        </span>
                      )}
                      {!decorationsAllowed && activeCosmetic && (
                        <span
                          data-testid="guild-a11y-override-note"
                          className="rounded-md border border-[#D6CEBE] dark:border-[#3A3F4B] px-2 py-0.5 text-[10px] text-[#57534E] dark:text-[#A19E95]"
                        >
                          Accessibility mode active (cosmetic styling simplified)
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      {activeGuild.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setGiftModalOpen(true)}
                      data-testid="guild-gift-btn"
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-3 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#ECEAE4] hover:border-[#1E3A8A] cursor-pointer"
                    >
                      <Gift className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                      <span>Gift Guild</span>
                    </button>

                    {!isMember && (
                      <div className="flex items-center gap-1.5">
                        {activeGuild.visibility !== 'open' && (
                          <input
                            type="text"
                            value={joinInput}
                            onChange={(e) => setJoinInput(e.target.value)}
                            placeholder={
                              activeGuild.visibility === 'invite-only'
                                ? 'Invite code'
                                : 'Application note'
                            }
                            className="w-32 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => handleJoinGuild(activeGuild)}
                          data-testid="guild-join-btn"
                          className="min-h-[38px] rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                        >
                          {activeGuild.visibility === 'application' ? 'Apply to Join' : 'Join Guild'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Member Roster Summary */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#57534E] dark:text-[#A19E95]">
                  <span className="inline-flex items-center gap-1 font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Stewards &amp; Members:
                  </span>
                  {activeGuild.members.slice(0, 6).map((m) => (
                    <span
                      key={m.uid}
                      className="rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-0.5"
                    >
                      {m.displayName} ({m.role})
                    </span>
                  ))}
                </div>

                {/* Guild Sub-Navigation */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(
                    [
                      { id: 'channels', label: 'Channels & Chat', Icon: MessageSquare },
                      { id: 'shelf-meetings', label: 'Shared Shelf & Meetings', Icon: BookMarked },
                      { id: 'governance', label: 'Elections & Council', Icon: Vote },
                      { id: 'treasury', label: 'Treasury & Cosmetics', Icon: Coins },
                    ] as const
                  ).map((t) => {
                    const Icon = t.Icon;
                    const active = subTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSubTab(t.id)}
                        data-testid={`guild-subtab-${t.id}`}
                        className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                          active
                            ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                            : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] text-[#57534E] dark:text-[#A19E95]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SUBTAB 1: CHANNELS & CHAT */}
              {subTab === 'channels' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {activeGuild.channels.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setActiveChannelId(ch.id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          activeChannelId === ch.id
                            ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 text-[#1E3A8A] dark:border-[#60A5FA] dark:text-[#93C5FD]'
                            : 'border-[#E5DFD3] dark:border-[#2D3139] text-[#57534E] dark:text-[#A19E95]'
                        }`}
                      >
                        # {ch.name}
                      </button>
                    ))}
                  </div>

                  <div className="max-h-[340px] overflow-y-auto space-y-2.5 pr-1">
                    {activeChannelMessages.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#D6CEBE] dark:border-[#3A3F4B] p-4 text-center text-xs text-[#57534E] dark:text-[#A19E95]">
                        No messages in this channel yet. Start the discussion or share a chapter excerpt below.
                      </p>
                    ) : (
                      activeChannelMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                              {msg.senderName}
                            </span>
                            <span className="font-code text-[10px] text-[#78716C] dark:text-[#8E8A82]">
                              {msg.createdAt.slice(11, 16)}
                            </span>
                          </div>
                          <p className="leading-relaxed text-[#1C1917] dark:text-[#ECEAE4]">
                            {censorProfanityText(msg.text, censorProfanity)}
                          </p>
                          {msg.bookShare && (
                            <BookShareCard
                              bookShare={msg.bookShare}
                              readerChapterByBookId={readerChapterByBookId}
                              compact
                              onOpenSharedBook={onOpenBook}
                            />
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {isMember ? (
                    <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-3 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <select
                          aria-label="Share a book in guild channel"
                          value={shareBookId}
                          onChange={(e) => setShareBookId(e.target.value)}
                          className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Attach Book Share (optional)</option>
                          {books.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title}
                            </option>
                          ))}
                        </select>
                        {shareBookId && (
                          <>
                            <input
                              type="number"
                              min={1}
                              value={shareChapterNumber}
                              onChange={(e) => setShareChapterNumber(e.target.value)}
                              placeholder="Ch. #"
                              className="w-20 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5 text-xs"
                            />
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={shareSpoiler}
                                onChange={(e) => setShareSpoiler(e.target.checked)}
                              />
                              <span>Spoiler Guard</span>
                            </label>
                          </>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={chatText}
                          onChange={(e) => setChatText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handlePostMessage();
                            }
                          }}
                          placeholder={`Message #${activeChannelId}...`}
                          className="min-h-[42px] flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          disabled={!chatText.trim() && !shareBookId}
                          onClick={handlePostMessage}
                          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Send</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                      Join this guild to participate in guild channels and share book excerpts.
                    </p>
                  )}
                </div>
              )}

              {/* SUBTAB 2: SHARED SHELF & MEETINGS */}
              {subTab === 'shelf-meetings' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-3 rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
                        Guild Reading Shelf ({sharedBooks.length})
                      </h4>
                    </div>
                    {isOfficer && (
                      <div className="flex gap-1.5">
                        <select
                          aria-label="Select book to pin to guild shelf"
                          value={pinBookId}
                          onChange={(e) => setPinBookId(e.target.value)}
                          className="flex-1 min-w-0 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5 text-xs"
                        >
                          <option value="">Choose a book to pin...</option>
                          {books.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!pinBookId}
                          onClick={() =>
                            requireSignInOr(async () => {
                              const res = await api.pinGuildSharedBook(activeGuild.id, pinBookId);
                              replaceGuild(res.guild);
                              setPinBookId('');
                            })
                          }
                          className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
                        >
                          Pin
                        </button>
                      </div>
                    )}
                    <div className="space-y-2">
                      {sharedBooks.length === 0 ? (
                        <p className="text-xs text-[#57534E]">No books pinned yet.</p>
                      ) : (
                        sharedBooks.map((b) => (
                          <div
                            key={b.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate">{b.title}</p>
                              <p className="text-[11px] text-[#57534E] truncate">{b.author}</p>
                            </div>
                            {onOpenBook && (
                              <button
                                type="button"
                                onClick={() => onOpenBook(b.id)}
                                className="rounded-md bg-[#1E3A8A] px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                              >
                                Read
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] p-3.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Scheduled Reading Salons ({activeGuild.meetings.length})</span>
                    </h4>
                    {isOfficer && (
                      <div className="space-y-1.5 text-xs">
                        <input
                          type="text"
                          value={meetingTitle}
                          onChange={(e) => setMeetingTitle(e.target.value)}
                          placeholder="Salon title"
                          className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
                        />
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={meetingAgenda}
                            onChange={(e) => setMeetingAgenda(e.target.value)}
                            placeholder="Agenda"
                            className="flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
                          />
                          <button
                            type="button"
                            disabled={!meetingTitle.trim()}
                            onClick={() =>
                              requireSignInOr(async () => {
                                const res = await api.createGuildMeeting(activeGuild.id, {
                                  title: meetingTitle.trim(),
                                  agenda: meetingAgenda.trim() || 'Open group discussion.',
                                  scheduledFor: new Date(Date.now() + 86_400_000 * 3).toISOString(),
                                });
                                replaceGuild(res.guild);
                                setMeetingTitle('');
                                setMeetingAgenda('');
                              })
                            }
                            className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 font-medium text-white disabled:opacity-45 cursor-pointer"
                          >
                            Schedule
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="space-y-2">
                      {activeGuild.meetings.map((m) => {
                        const attending = user ? m.attendeeUids.includes(user.uid) : false;
                        return (
                          <div
                            key={m.id}
                            className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-2.5 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">{m.title}</span>
                              <button
                                type="button"
                                disabled={!isMember}
                                onClick={() =>
                                  requireSignInOr(async () => {
                                    const res = await api.rsvpGuildMeeting(activeGuild.id, m.id);
                                    replaceGuild(res.guild);
                                  })
                                }
                                className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-45 ${
                                  attending
                                    ? 'bg-emerald-700 text-white'
                                    : 'border border-[#E5DFD3] dark:border-[#2D3139]'
                                }`}
                              >
                                {attending ? 'Going ✓' : 'RSVP'}
                              </button>
                            </div>
                            <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                              {m.agenda} · {m.attendeeUids.length} attending
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* SUBTAB 3: DEMOCRATIC GOVERNANCE & ELECTIONS */}
              {subTab === 'governance' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 text-xs flex items-start gap-2">
                    <Shield className="h-4 w-4 shrink-0 text-[#1E3A8A] dark:text-[#93C5FD] mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                        1 Member = 1 Vote · Secret-Ballot Leadership &amp; Recalls
                      </p>
                      <p className="mt-0.5 text-[#57534E] dark:text-[#A19E95]">
                        Coin balances and donations never buy extra voting weight. Ballots strip voter identity before recording candidate choices.
                      </p>
                    </div>
                  </div>

                  {isOfficer && activeGuild.joinRequests.some((r) => r.status === 'pending') && (
                    <div className="rounded-xl border border-[#D6CEBE] dark:border-[#3A3F4B] p-3 text-xs space-y-2">
                      <p className="font-semibold">Pending Membership Applications</p>
                      {activeGuild.joinRequests
                        .filter((r) => r.status === 'pending')
                        .map((req) => (
                          <div key={req.id} className="flex items-center justify-between gap-2">
                            <span>
                              {req.displayName} {req.note ? `— "${req.note}"` : ''}
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  requireSignInOr(async () => {
                                    const res = await api.reviewGuildJoinRequest(
                                      activeGuild.id,
                                      req.id,
                                      'approved'
                                    );
                                    replaceGuild(res.guild);
                                  })
                                }
                                className="rounded bg-[#1E3A8A] px-2.5 py-1 text-white cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  requireSignInOr(async () => {
                                    const res = await api.reviewGuildJoinRequest(
                                      activeGuild.id,
                                      req.id,
                                      'rejected'
                                    );
                                    replaceGuild(res.guild);
                                  })
                                }
                                className="rounded border border-[#E5DFD3] px-2.5 py-1 cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}

                  {isOfficer && (
                    <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] p-3 text-xs space-y-2">
                      <p className="font-semibold inline-flex items-center gap-1.5">
                        <Crown className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
                        <span>Call New Election or Officer Recall</span>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={electionTitle}
                          onChange={(e) => setElectionTitle(e.target.value)}
                          placeholder="Election title"
                          className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
                        />
                        <select
                          value={electionRole}
                          onChange={(e) =>
                            setElectionRole(e.target.value as GuildElection['targetRole'])
                          }
                          className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5"
                        >
                          <option value="council">Council</option>
                          <option value="administrator">Administrator</option>
                          <option value="treasurer">Treasurer</option>
                          <option value="guildmaster">Guildmaster</option>
                        </select>
                        <select
                          value={electionKind}
                          onChange={(e) =>
                            setElectionKind(e.target.value as GuildElection['kind'])
                          }
                          className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5"
                        >
                          <option value="election">Election</option>
                          <option value="recall">Recall Vote</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={!electionTitle.trim()}
                        onClick={() =>
                          requireSignInOr(async () => {
                            const candidates = activeGuild.members.slice(0, 3).map((m) => m.uid);
                            const res = await api.startGuildElection(activeGuild.id, {
                              title: electionTitle.trim(),
                              targetRole: electionRole,
                              kind: electionKind,
                              quorumPercent: 40,
                              candidateUids: candidates,
                            });
                            replaceGuild(res.guild);
                            setElectionTitle('');
                          })
                        }
                        className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 font-medium text-white disabled:opacity-45 cursor-pointer"
                      >
                        Open Ballot
                      </button>
                    </div>
                  )}

                  <div className="space-y-3">
                    {activeGuild.elections.map((el) => {
                      const hasVoted = user ? el.voterUids.includes(user.uid) : false;
                      const tally = tallyGuildElection({
                        election: el,
                        eligibleMemberCount: activeGuild.members.length,
                      });
                      return (
                        <div
                          key={el.id}
                          data-testid={`guild-election-${el.id}`}
                          className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold text-sm text-[#1C1917] dark:text-[#ECEAE4]">
                                {el.title}
                              </span>
                              <p className="text-[11px] text-[#57534E]">
                                Role: {el.targetRole} · {tally.totalBallots}/{tally.quorumNeeded} ballots for quorum ({el.status})
                              </p>
                            </div>
                            {isOfficer && el.status === 'open' && (
                              <button
                                type="button"
                                onClick={() =>
                                  requireSignInOr(async () => {
                                    const res = await api.closeGuildElection(activeGuild.id, el.id);
                                    replaceGuild(res.guild);
                                    setStatusMsg(`Election tallied: ${res.tally.outcome}.`);
                                  })
                                }
                                className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1 font-medium cursor-pointer"
                              >
                                Close &amp; Tally
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {el.candidates.map((cand) => {
                              const votes =
                                tally.countsByCandidate.find((c) => c.candidateUid === cand.uid)
                                  ?.votes ?? 0;
                              return (
                                <div
                                  key={cand.uid}
                                  className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-2.5 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="font-semibold truncate">{cand.displayName}</p>
                                    <p className="text-[11px] text-[#57534E] truncate">
                                      {cand.manifesto || `${votes} ballot(s)`}
                                    </p>
                                  </div>
                                  {el.status === 'open' ? (
                                    <button
                                      type="button"
                                      disabled={!isMember || hasVoted}
                                      onClick={() =>
                                        requireSignInOr(async () => {
                                          const res = await api.castGuildSecretBallot(
                                            activeGuild.id,
                                            el.id,
                                            cand.uid
                                          );
                                          replaceGuild(res.guild);
                                          setStatusMsg('Secret ballot cast (1 member = 1 vote).');
                                        })
                                      }
                                      data-testid={`cast-ballot-${el.id}-${cand.uid}`}
                                      className="shrink-0 rounded-lg bg-[#1E3A8A] px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-45 cursor-pointer"
                                    >
                                      {hasVoted ? 'Voted ✓' : 'Vote'}
                                    </button>
                                  ) : (
                                    <span className="font-code text-[11px] font-semibold">
                                      {votes} votes
                                      {el.winnerUid === cand.uid ? ' ★' : ''}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SUBTAB 4: SHARED TREASURY, PROPOSALS & COSMETICS */}
              {subTab === 'treasury' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-sm text-[#1C1917] dark:text-[#ECEAE4]">
                        Guild Treasury: {activeGuild.treasuryGold} Gold · {activeGuild.treasurySilver} Silver
                      </p>
                      <p
                        data-testid="guild-treasury-safeguard"
                        className="mt-0.5 text-[11px] text-[#57534E] dark:text-[#A19E95]"
                      >
                        No Personal Withdrawals Allowed: Treasury funds can only be spent by quorum proposal to unlock shared guild cosmetics &amp; community spaces.
                      </p>
                      {wallet?.unlimitedTokens && (
                        <p className="mt-1 font-code text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          Your Wallet: ∞ Unlimited ({wallet.unlimitedReason === 'owner' ? 'Server Owner' : 'Admin'})
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label="Donation coin type"
                        value={donateCoin}
                        onChange={(e) => setDonateCoin(e.target.value as 'silver' | 'gold')}
                        className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-1.5"
                      >
                        <option value="silver">Silver</option>
                        <option value="gold">Gold</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={donateAmount}
                        onChange={(e) => setDonateAmount(e.target.value)}
                        className="w-16 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          requireSignInOr(async () => {
                            const res = await api.donateToGuildTreasury(
                              activeGuild.id,
                              donateCoin,
                              Math.max(1, Number(donateAmount) || 1)
                            );
                            replaceGuild(res.guild);
                            onWalletUpdated?.(res.wallet);
                            setStatusMsg('Donated to Guild Treasury.');
                          })
                        }
                        className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 font-medium text-white cursor-pointer"
                      >
                        Donate
                      </button>
                    </div>
                  </div>

                  {/* Cosmetics Catalog */}
                  <div className="space-y-2">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
                      <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Community Hall Cosmetics</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      {GUILD_COSMETIC_PRESETS.map((preset) => {
                        const unlocked = activeGuild.unlockedCosmeticIds.includes(preset.id);
                        const equipped = activeGuild.activeCosmeticId === preset.id;
                        return (
                          <div
                            key={preset.id}
                            className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate">{preset.name}</p>
                              <p className="text-[11px] text-[#57534E] truncate">
                                {preset.costGold > 0
                                  ? `${preset.costGold} Gold`
                                  : `${preset.costSilver} Silver`}{' '}
                                · {unlocked ? 'Unlocked' : 'Locked (Treasury Proposal)'}
                              </p>
                            </div>
                            {unlocked && isOfficer && (
                              <button
                                type="button"
                                onClick={() =>
                                  requireSignInOr(async () => {
                                    const res = await api.equipGuildCosmetic(
                                      activeGuild.id,
                                      equipped ? null : preset.id
                                    );
                                    replaceGuild(res.guild);
                                  })
                                }
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                                  equipped
                                    ? 'bg-[#1E3A8A] text-white'
                                    : 'border border-[#E5DFD3] dark:border-[#2D3139]'
                                }`}
                              >
                                {equipped ? 'Equipped' : 'Equip'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Treasury Proposals */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
                      Treasury Proposals ({activeGuild.proposals.length})
                    </h4>

                    {isMember && (
                      <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] p-3 space-y-2 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={proposalTitle}
                            onChange={(e) => setProposalTitle(e.target.value)}
                            placeholder="Proposal title"
                            className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
                          />
                          <select
                            value={proposalKind}
                            onChange={(e) => setProposalKind(e.target.value as GuildProposalKind)}
                            className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5"
                          >
                            <option value="cosmetic-unlock">Unlock Hall Cosmetic</option>
                            <option value="shelf-feature">Community Event / Shelf</option>
                            <option value="policy">Guild Charter Policy</option>
                          </select>
                          {proposalKind === 'cosmetic-unlock' ? (
                            <select
                              value={proposalCosmeticId}
                              onChange={(e) => setProposalCosmeticId(e.target.value)}
                              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5"
                            >
                              {GUILD_COSMETIC_PRESETS.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.costGold > 0 ? `${c.costGold}G` : `${c.costSilver}S`})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={proposalDesc}
                              onChange={(e) => setProposalDesc(e.target.value)}
                              placeholder="Short rationale"
                              className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5"
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!proposalTitle.trim()}
                          onClick={() =>
                            requireSignInOr(async () => {
                              const preset = GUILD_COSMETIC_PRESETS.find(
                                (p) => p.id === proposalCosmeticId
                              );
                              const res = await api.createGuildProposal(activeGuild.id, {
                                kind: proposalKind,
                                title: proposalTitle.trim(),
                                description:
                                  proposalDesc.trim() ||
                                  (preset ? `Unlock ${preset.name} for the guild hall.` : 'Guild initiative.'),
                                amountGold: proposalKind === 'cosmetic-unlock' ? preset?.costGold : 0,
                                amountSilver:
                                  proposalKind === 'cosmetic-unlock' ? preset?.costSilver : 0,
                                cosmeticPresetId:
                                  proposalKind === 'cosmetic-unlock' ? proposalCosmeticId : null,
                                quorumPercent: 40,
                              });
                              replaceGuild(res.guild);
                              setProposalTitle('');
                              setProposalDesc('');
                            })
                          }
                          className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 font-medium text-white disabled:opacity-45 cursor-pointer"
                        >
                          Submit Proposal
                        </button>
                      </div>
                    )}

                    {activeGuild.proposals.map((prop) => {
                      const stats = evaluateGuildProposal({
                        proposal: prop,
                        eligibleMemberCount: activeGuild.members.length,
                      });
                      const votedYes = user ? prop.yesVoterUids.includes(user.uid) : false;
                      const votedNo = user ? prop.noVoterUids.includes(user.uid) : false;
                      return (
                        <div
                          key={prop.id}
                          className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 text-xs space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                                {prop.title}
                              </p>
                              <p className="text-[11px] text-[#57534E]">{prop.description}</p>
                            </div>
                            <span className="rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2 py-0.5 font-code text-[10px] uppercase">
                              {prop.status}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span>
                              Yes {stats.yesVotes} · No {stats.noVotes} (Quorum {stats.totalVotes}/{stats.quorumNeeded})
                            </span>
                            <div className="flex items-center gap-1.5">
                              {prop.status === 'open' && isMember && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      requireSignInOr(async () => {
                                        const res = await api.voteGuildProposal(
                                          activeGuild.id,
                                          prop.id,
                                          'yes'
                                        );
                                        replaceGuild(res.guild);
                                      })
                                    }
                                    className={`rounded px-2.5 py-1 cursor-pointer ${
                                      votedYes
                                        ? 'bg-[#1E3A8A] text-white'
                                        : 'border border-[#E5DFD3] dark:border-[#2D3139]'
                                    }`}
                                  >
                                    Vote Yes
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      requireSignInOr(async () => {
                                        const res = await api.voteGuildProposal(
                                          activeGuild.id,
                                          prop.id,
                                          'no'
                                        );
                                        replaceGuild(res.guild);
                                      })
                                    }
                                    className={`rounded px-2.5 py-1 cursor-pointer ${
                                      votedNo
                                        ? 'bg-red-700 text-white'
                                        : 'border border-[#E5DFD3] dark:border-[#2D3139]'
                                    }`}
                                  >
                                    Vote No
                                  </button>
                                </>
                              )}
                              {isOfficer && stats.approved && prop.status !== 'executed' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    requireSignInOr(async () => {
                                      const res = await api.executeGuildProposal(
                                        activeGuild.id,
                                        prop.id
                                      );
                                      replaceGuild(res.guild);
                                      setStatusMsg('Proposal executed from guild treasury.');
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 font-medium text-white cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Execute</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {activeGuild && (
        <VirtualGiftModal
          isOpen={giftModalOpen}
          recipientType="guild"
          recipientId={activeGuild.id}
          recipientName={activeGuild.name}
          contextGuildId={activeGuild.id}
          wallet={wallet}
          onClose={() => setGiftModalOpen(false)}
          onOpenAuth={onOpenAuth}
          onGiftSent={(_tx, nextWallet) => {
            onWalletUpdated?.(nextWallet);
            void loadGuilds();
          }}
        />
      )}
    </div>
  );
}
