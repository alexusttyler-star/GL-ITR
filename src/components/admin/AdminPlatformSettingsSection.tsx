import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Flag,
  Plus,
  Settings2,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { mergeModerationPolicy } from '../../../shared/contentModeration';
import type {
  AbuseReport,
  ContentModerationPolicy,
  ModerationIncidentRecord,
  PlatformAnnouncement,
  PlatformFeatureFlags,
  PlatformSettingsConfig,
  PlatformUserRecord,
  ProfanityFilterMode,
  SlurEnforcementAction,
} from '../../../shared/types';
import { api } from '../../services/api';

interface ModerationWorkspaceData {
  policy: ContentModerationPolicy;
  incidents: ModerationIncidentRecord[];
  bannedUsers: PlatformUserRecord[];
  bannedActorIds: string[];
}

interface AdminPlatformSettingsSectionProps {
  platformSettings: PlatformSettingsConfig | null;
  abuseReports: AbuseReport[];
  moderationWorkspace?: ModerationWorkspaceData | null;
  canManageSettings: boolean;
  canModerateAbuse: boolean;
  canBanUsers?: boolean;
  onSettingsUpdated: (next: PlatformSettingsConfig) => void;
  onAbuseUpdated: (reports: AbuseReport[]) => void;
  onModerationUpdated?: (next: {
    workspace: ModerationWorkspaceData;
    users?: PlatformUserRecord[];
  }) => void;
  onFlash: (message: string) => void;
  onError: (message: string) => void;
}

const FLAG_LABELS: Array<{ key: keyof PlatformFeatureFlags; label: string; desc: string }> = [
  {
    key: 'novelRequestsEnabled',
    label: 'Novel Request Queue Submissions',
    desc: 'Allow readers to submit new novel translation requests.',
  },
  {
    key: 'coinVotingEnabled',
    label: 'Gold & Silver Coin Voting',
    desc: 'Enable coin priority voting and Silver-to-Gold conversion.',
  },
  {
    key: 'autoScrollEnabled',
    label: 'Reader Auto-Scroll',
    desc: 'Expose automatic scrolling controls in the Reader toolbar.',
  },
  {
    key: 'rssAutoPollingEnabled',
    label: 'RSS Background Monitoring',
    desc: 'Permit scheduled polling of authorized source feeds.',
  },
  {
    key: 'publicCopyrightIntakeEnabled',
    label: 'Public Copyright Notice Intake Form',
    desc: 'Allow public submission of DMCA / rights notices alongside email contact.',
  },
  {
    key: 'moderatorApplicationsEnabled',
    label: 'Verified Reader Staff Applications',
    desc: 'Allow verified readers to submit moderator/translator applications.',
  },
];

export function AdminPlatformSettingsSection({
  platformSettings,
  abuseReports,
  moderationWorkspace = null,
  canManageSettings,
  canModerateAbuse,
  canBanUsers = false,
  onSettingsUpdated,
  onAbuseUpdated,
  onModerationUpdated,
  onFlash,
  onError,
}: AdminPlatformSettingsSectionProps) {
  const [maintenanceMode, setMaintenanceMode] = useState(
    platformSettings?.maintenanceMode ?? false
  );
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    platformSettings?.maintenanceMessage ?? ''
  );
  const [flags, setFlags] = useState<PlatformFeatureFlags>(
    platformSettings?.featureFlags ?? {
      novelRequestsEnabled: true,
      coinVotingEnabled: true,
      autoScrollEnabled: true,
      rssAutoPollingEnabled: true,
      publicCopyrightIntakeEnabled: true,
      moderatorApplicationsEnabled: true,
    }
  );
  const [moderationPolicy, setModerationPolicy] = useState<ContentModerationPolicy>(() =>
    mergeModerationPolicy(platformSettings?.moderation ?? moderationWorkspace?.policy)
  );
  const [customTermsInput, setCustomTermsInput] = useState(() =>
    mergeModerationPolicy(
      platformSettings?.moderation ?? moderationWorkspace?.policy
    ).customBlockedTerms.join(', ')
  );
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>(
    platformSettings?.announcements ?? []
  );

  const [newTitle, setNewTitle] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [newSeverity, setNewSeverity] = useState<PlatformAnnouncement['severity']>('info');
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    const merged = mergeModerationPolicy(
      platformSettings?.moderation ?? moderationWorkspace?.policy
    );
    setModerationPolicy(merged);
    setCustomTermsInput(merged.customBlockedTerms.join(', '));
  }, [platformSettings?.moderation, moderationWorkspace?.policy]);

  const handleSaveSettings = async (overrideAnnouncements?: PlatformAnnouncement[]) => {
    setBusyKey('save-settings');
    onError('');
    try {
      const nextModeration = mergeModerationPolicy({
        ...moderationPolicy,
        customBlockedTerms: customTermsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      const res = await api.updateAdminPlatformSettings({
        maintenanceMode,
        maintenanceMessage: maintenanceMessage.trim(),
        featureFlags: flags,
        moderation: nextModeration,
        announcements: overrideAnnouncements ?? announcements,
      });
      onSettingsUpdated(res.platformSettings);
      setAnnouncements(res.platformSettings.announcements);
      if (moderationWorkspace && onModerationUpdated) {
        onModerationUpdated({
          workspace: {
            ...moderationWorkspace,
            policy: res.platformSettings.moderation ?? nextModeration,
          },
        });
      }
      onFlash('Saved platform settings and moderation policy.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update platform settings.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnbanActor = async (actorId: string) => {
    setBusyKey(`unban-${actorId}`);
    onError('');
    try {
      const res = await api.unbanModerationActor(
        actorId,
        'Unbanned via Administration Moderation Console'
      );
      if (moderationWorkspace && onModerationUpdated) {
        onModerationUpdated({
          workspace: res.workspace,
          users: res.users,
        });
      }
      onFlash(`Restored posting & live chat access for ${actorId}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to unban actor.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddAnnouncement = async () => {
    if (!newTitle.trim() || !newMessage.trim()) {
      onError('Announcement title and message are required.');
      return;
    }
    const created: PlatformAnnouncement = {
      id: `ann-${Date.now().toString(36)}`,
      title: newTitle.trim(),
      message: newMessage.trim(),
      severity: newSeverity,
      startsAt: new Date().toISOString(),
      endsAt: '',
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...announcements];
    setAnnouncements(next);
    setNewTitle('');
    setNewMessage('');
    await handleSaveSettings(next);
  };

  const handleToggleAnnouncement = async (id: string) => {
    const next = announcements.map((a) => (a.id === id ? { ...a, isActive: !a.isActive } : a));
    setAnnouncements(next);
    await handleSaveSettings(next);
  };

  const handleDeleteAnnouncement = async (id: string) => {
    const next = announcements.filter((a) => a.id !== id);
    setAnnouncements(next);
    await handleSaveSettings(next);
  };

  const handleResolveAbuse = async (
    reportId: string,
    status: 'reviewing' | 'resolved' | 'dismissed'
  ) => {
    setBusyKey(`abuse-${reportId}`);
    onError('');
    try {
      const res = await api.resolveAbuseReport(reportId, {
        status,
        resolutionNote: resolutionNotes[reportId],
      });
      onAbuseUpdated(res.abuseReports);
      onFlash(`Updated abuse report ${reportId} to "${status}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update abuse report.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-section-platform-settings">
      {canManageSettings && (
        <>
          {/* Maintenance Mode & Feature Flags */}
          <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              <Settings2 className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>Maintenance Controls &amp; Feature Flags</span>
            </h2>

            <div className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-4 space-y-3">
              <label className="flex items-center justify-between gap-3 text-xs font-semibold cursor-pointer">
                <span>Enable Maintenance Mode Notice Banner</span>
                <input
                  type="checkbox"
                  checked={maintenanceMode}
                  onChange={(e) => setMaintenanceMode(e.target.checked)}
                />
              </label>
              <div>
                <label htmlFor="maint-msg" className="block text-[11px] text-[#57534E]">
                  Public Maintenance Message
                </label>
                <input
                  id="maint-msg"
                  type="text"
                  value={maintenanceMessage}
                  onChange={(e) => setMaintenanceMessage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {FLAG_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 text-xs cursor-pointer"
                >
                  <div>
                    <span className="font-semibold block">{item.label}</span>
                    <span className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                      {item.desc}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={flags[item.key]}
                    onChange={(e) =>
                      setFlags((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="mt-0.5 shrink-0"
                  />
                </label>
              ))}
            </div>

            {/* Automated Content Moderation & Anti-Slur Enforcement */}
            <div
              data-testid="admin-moderation-controls"
              className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                  <ShieldBan className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                  <span>Automated Content Moderation &amp; Anti-Slur Enforcement</span>
                </h3>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={moderationPolicy.enabled}
                    onChange={(e) =>
                      setModerationPolicy((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    data-testid="admin-moderation-enabled-checkbox"
                  />
                  <span>Filter Active</span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="admin-profanity-mode" className="block text-[11px] font-medium text-[#57534E]">
                    Profanity Handling
                  </label>
                  <select
                    id="admin-profanity-mode"
                    value={moderationPolicy.profanityMode}
                    onChange={(e) =>
                      setModerationPolicy((prev) => ({
                        ...prev,
                        profanityMode: e.target.value as ProfanityFilterMode,
                      }))
                    }
                    data-testid="admin-moderation-profanity-mode"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-2 text-xs"
                  >
                    <option value="censor">Censor (User Toggleable)</option>
                    <option value="block">Reject Messages</option>
                    <option value="allow">Allow Profanity</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-slur-action" className="block text-[11px] font-medium text-[#57534E]">
                    Slur Violation Action
                  </label>
                  <select
                    id="admin-slur-action"
                    value={moderationPolicy.slurAction}
                    onChange={(e) =>
                      setModerationPolicy((prev) => ({
                        ...prev,
                        slurAction: e.target.value as SlurEnforcementAction,
                      }))
                    }
                    data-testid="admin-moderation-slur-action"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-2 text-xs"
                  >
                    <option value="auto-ban">Auto-Ban Account / Session</option>
                    <option value="auto-suspend">Temporary Auto-Suspend</option>
                    <option value="block-only">Block Message Only</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-strike-threshold" className="block text-[11px] font-medium text-[#57534E]">
                    Strikes Before Ban
                  </label>
                  <input
                    id="admin-strike-threshold"
                    type="number"
                    min={1}
                    max={10}
                    value={moderationPolicy.strikeThresholdBeforeBan}
                    onChange={(e) =>
                      setModerationPolicy((prev) => ({
                        ...prev,
                        strikeThresholdBeforeBan: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    data-testid="admin-moderation-strike-threshold"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="admin-suspend-hours" className="block text-[11px] font-medium text-[#57534E]">
                    Auto-Suspend Hours
                  </label>
                  <input
                    id="admin-suspend-hours"
                    type="number"
                    min={1}
                    max={720}
                    value={moderationPolicy.suspendHoursOnSlur}
                    onChange={(e) =>
                      setModerationPolicy((prev) => ({
                        ...prev,
                        suspendHoursOnSlur: Math.max(1, Number(e.target.value) || 24),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-custom-blocked-terms" className="block text-[11px] font-medium text-[#57534E]">
                  Additional Blocked Terms (comma-separated, triggers severe policy ban)
                </label>
                <input
                  id="admin-custom-blocked-terms"
                  type="text"
                  value={customTermsInput}
                  onChange={(e) => setCustomTermsInput(e.target.value)}
                  placeholder="e.g., severe-term-1, severe-term-2"
                  data-testid="admin-moderation-custom-terms"
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={busyKey === 'save-settings'}
              onClick={() => void handleSaveSettings()}
              data-testid="admin-save-platform-settings-btn"
              className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              {busyKey === 'save-settings' ? 'Saving...' : 'Save Platform Configuration'}
            </button>
          </section>

          {/* Announcements Manager */}
          <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              <Bell className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>Site-Wide Announcements ({announcements.length})</span>
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input
                type="text"
                aria-label="Announcement title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Announcement title..."
                className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
              />
              <input
                type="text"
                aria-label="Announcement message"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Concise message for readers..."
                className="sm:col-span-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
              />
              <div className="flex gap-2">
                <select
                  aria-label="Announcement severity"
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as PlatformAnnouncement['severity'])}
                  className="flex-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-2 text-xs"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="maintenance">Maintenance</option>
                </select>
                <button
                  type="button"
                  disabled={busyKey === 'save-settings'}
                  onClick={() => void handleAddAnnouncement()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Post</span>
                </button>
              </div>
            </div>

            {announcements.length > 0 && (
              <div className="divide-y divide-[#E5DFD3]/60 dark:divide-[#2D3139] text-xs">
                {announcements.map((ann) => (
                  <div key={ann.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold">{ann.title}</span> ({ann.severity}) —{' '}
                      <span className="text-[#57534E]">{ann.message}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleAnnouncement(ann.id)}
                        className="rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1 text-[11px] cursor-pointer"
                      >
                        {ann.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAnnouncement(ann.id)}
                        aria-label={`Delete announcement ${ann.title}`}
                        className="rounded border border-red-200 px-2 py-1 text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Automated Moderation Incidents & Auto-Banned Actors */}
      {canModerateAbuse && moderationWorkspace && (
        <section
          data-testid="admin-moderation-incidents"
          className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
              <span>
                Moderation Incidents ({moderationWorkspace.incidents.length}) &amp; Auto-Banned Actors (
                {moderationWorkspace.bannedUsers.length + moderationWorkspace.bannedActorIds.length})
              </span>
            </h2>
          </div>

          {(moderationWorkspace.bannedUsers.length > 0 ||
            moderationWorkspace.bannedActorIds.length > 0) && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Currently Auto-Banned / Banned Actors
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {moderationWorkspace.bannedUsers.map((bu) => (
                  <div
                    key={bu.uid}
                    data-testid={`banned-actor-${bu.uid}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1C1917] dark:text-[#ECEAE4] truncate">
                        {bu.displayName} ({bu.email})
                      </p>
                      <p className="font-code text-[10px] text-red-700 dark:text-red-300 truncate">
                        {bu.accountStatus} · Strikes: {bu.moderationStrikes ?? 0}
                        {bu.statusReason ? ` · ${bu.statusReason}` : ''}
                      </p>
                    </div>
                    {canBanUsers && (
                      <button
                        type="button"
                        disabled={busyKey === `unban-${bu.uid}`}
                        onClick={() => void handleUnbanActor(bu.uid)}
                        data-testid={`unban-actor-${bu.uid}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-white dark:bg-[#1A1C20] px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Unban</span>
                      </button>
                    )}
                  </div>
                ))}

                {moderationWorkspace.bannedActorIds.map((sessionId) => (
                  <div
                    key={sessionId}
                    data-testid={`banned-actor-${sessionId}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1C1917] dark:text-[#ECEAE4] truncate">
                        Guest Session
                      </p>
                      <p className="font-code text-[10px] text-red-700 dark:text-red-300 truncate">
                        {sessionId}
                      </p>
                    </div>
                    {canBanUsers && (
                      <button
                        type="button"
                        disabled={busyKey === `unban-${sessionId}`}
                        onClick={() => void handleUnbanActor(sessionId)}
                        data-testid={`unban-actor-${sessionId}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-white dark:bg-[#1A1C20] px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Unban</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {moderationWorkspace.incidents.length === 0 ? (
            <p className="py-3 text-xs text-[#78716C]">
              No automated slur or severe moderation incidents recorded.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {moderationWorkspace.incidents.slice(0, 25).map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                      {inc.actorName} ({inc.actorUid}) ·{' '}
                      <span className="font-code uppercase text-red-700 dark:text-red-300">
                        {inc.actionTaken}
                      </span>
                    </span>
                    <span className="font-code text-[10px] text-[#78716C] tabular-nums">
                      {inc.surface} · {inc.createdAt.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A19E95] truncate">
                    Matched category: {inc.severity} ({inc.matchedCategory}) · Excerpt:{' '}
                    {inc.excerpt}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* User Abuse Reports Queue */}
      {canModerateAbuse && (
        <section className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
            <Flag className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Community Abuse Reports ({abuseReports.length})</span>
          </h2>

          {abuseReports.length === 0 ? (
            <p className="py-4 text-xs text-[#78716C]">No community abuse reports submitted.</p>
          ) : (
            <div className="space-y-2.5">
              {abuseReports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{rep.reason}</strong> · {rep.targetType} ({rep.targetId}) ·{' '}
                      <span className="font-code uppercase">{rep.status}</span>
                    </span>
                    <span className="text-[11px] text-[#78716C]">
                      Reported by {rep.reporterEmail}
                    </span>
                  </div>
                  {rep.details && <p className="text-[#57534E]">{rep.details}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      aria-label={`Resolution note for ${rep.id}`}
                      value={resolutionNotes[rep.id] ?? rep.resolutionNote ?? ''}
                      onChange={(e) =>
                        setResolutionNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      placeholder="Moderation note..."
                      className="min-h-[38px] w-full sm:flex-1 rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyKey === `abuse-${rep.id}`}
                      onClick={() => void handleResolveAbuse(rep.id, 'resolved')}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded bg-emerald-700 px-3 py-1 text-[11px] font-medium text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>Resolve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `abuse-${rep.id}`}
                      onClick={() => void handleResolveAbuse(rep.id, 'dismissed')}
                      className="min-h-[38px] rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-3 py-1 text-[11px] cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
