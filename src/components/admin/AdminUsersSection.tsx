import { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  RotateCcw,
  Search,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  isAccountStatusBlockingAccess,
} from '../../../shared/adminRbac';
import type {
  AccountStatus,
  AdminPermission,
  AdminRoleId,
  ModeratorActivityRecord,
  ModeratorApplication,
  PlatformUserRecord,
} from '../../../shared/types';
import { api } from '../../services/api';
import { ConfirmActionModal } from './ConfirmActionModal';

interface AdminUsersSectionProps {
  users: PlatformUserRecord[];
  applications: ModeratorApplication[];
  activity: ModeratorActivityRecord[];
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRoleId;
  actorPermissions: Array<AdminPermission | '*'>;
  isOwner: boolean;
  onUsersUpdated: (users: PlatformUserRecord[]) => void;
  onApplicationsUpdated: (apps: ModeratorApplication[], users: PlatformUserRecord[]) => void;
  onRefreshAll: () => Promise<void>;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

type UsersSubTab = 'directory' | 'applications' | 'activity';

interface PendingModerationModal {
  type: 'suspend' | 'ban' | 'soft-delete' | 'restore' | 'permanent-delete' | 'revoke-app';
  user?: PlatformUserRecord;
  application?: ModeratorApplication;
  suspensionHours?: number;
}

function StatusBadge({ user }: { user: PlatformUserRecord }) {
  const { effectiveStatus } = isAccountStatusBlockingAccess(user);
  const styles: Record<AccountStatus, string> = {
    active: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    suspended: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    banned: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
    'soft-deleted': 'bg-stone-100 text-stone-700 border-stone-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-code text-[10px] font-medium capitalize ${styles[effectiveStatus]}`}
    >
      {effectiveStatus}
    </span>
  );
}

export function AdminUsersSection({
  users,
  applications,
  activity,
  actorUid,
  actorEmail,
  actorRole,
  actorPermissions,
  isOwner,
  onUsersUpdated,
  onApplicationsUpdated,
  onRefreshAll,
  onFlash,
  onError,
}: AdminUsersSectionProps) {
  const [subTab, setSubTab] = useState<UsersSubTab>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<AdminRoleId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | 'all'>('all');
  const [suspendHours, setSuspendHours] = useState<number>(72);

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminRoleId>('moderator');
  const [inviting, setInviting] = useState(false);

  // Confirmation modal state
  const [modal, setModal] = useState<PendingModerationModal | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  const canPerm = (perm: AdminPermission) =>
    isOwner || actorPermissions.includes('*') || actorPermissions.includes(perm);

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    const eff = isAccountStatusBlockingAccess(u).effectiveStatus;
    if (statusFilter !== 'all' && eff !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q)
    );
  });

  const handleInviteStaff = async () => {
    if (!inviteEmail.trim()) return;
    setInviting(true);
    onError('');
    try {
      const res = await api.inviteAdminUser({
        email: inviteEmail.trim(),
        displayName: inviteName.trim() || undefined,
        role: inviteRole,
      });
      onUsersUpdated(res.users);
      setInviteEmail('');
      setInviteName('');
      onFlash(`Added ${res.user.email} as ${res.user.role}.`);
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add user/staff.');
    } finally {
      setInviting(false);
    }
  };

  const handleConfirmModal = async ({ reason }: { reason: string; phrase: string }) => {
    if (!modal) return;
    setModalBusy(true);
    onError('');
    try {
      if (modal.type === 'suspend' && modal.user) {
        const res = await api.moderateUserStatus(modal.user.uid, {
          status: 'suspended',
          reason,
          suspensionHours: modal.suspensionHours ?? suspendHours,
          confirmed: true,
        });
        onUsersUpdated(res.users);
        onFlash(`Temporarily suspended ${modal.user.email}.`);
      } else if (modal.type === 'ban' && modal.user) {
        const res = await api.moderateUserStatus(modal.user.uid, {
          status: 'banned',
          reason,
          confirmed: true,
        });
        onUsersUpdated(res.users);
        onFlash(`Permanently banned ${modal.user.email}.`);
      } else if (modal.type === 'soft-delete' && modal.user) {
        const res = await api.moderateUserStatus(modal.user.uid, {
          status: 'soft-deleted',
          reason,
          confirmed: true,
        });
        onUsersUpdated(res.users);
        onFlash(`Soft-deleted ${modal.user.email} (recoverable).`);
      } else if (modal.type === 'restore' && modal.user) {
        const res = await api.moderateUserStatus(modal.user.uid, {
          status: 'active',
          reason: reason || 'Account restored by administrator',
          confirmed: true,
        });
        onUsersUpdated(res.users);
        onFlash(`Restored ${modal.user.email} to active status.`);
      } else if (modal.type === 'permanent-delete' && modal.user) {
        const res = await api.permanentlyDeleteUser(modal.user.uid, {
          confirmed: true,
          reason,
        });
        onUsersUpdated(res.users);
        onFlash(`Permanently deleted ${modal.user.email}.`);
      } else if (modal.type === 'revoke-app' && modal.application) {
        const res = await api.reviewModeratorApplication(modal.application.id, {
          decision: 'revoked',
          reviewNotes: reason,
        });
        onApplicationsUpdated(res.applications, res.users);
        onFlash(`Revoked staff appointment for ${modal.application.applicantEmail}.`);
      }
      await onRefreshAll();
      setModal(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Moderation action failed.');
    } finally {
      setModalBusy(false);
    }
  };

  const handleQuickAppDecision = async (
    app: ModeratorApplication,
    decision: 'approved' | 'rejected'
  ) => {
    onError('');
    try {
      const res = await api.reviewModeratorApplication(app.id, {
        decision,
        reviewNotes:
          decision === 'approved'
            ? `Approved for ${app.requestedRole} role`
            : 'Application declined during review',
      });
      onApplicationsUpdated(res.applications, res.users);
      onFlash(`Application ${decision} for ${app.applicantEmail}.`);
      await onRefreshAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update application.');
    }
  };

  const pendingAppsCount = applications.filter((a) => a.status === 'pending').length;

  return (
    <div className="space-y-5" data-testid="admin-section-users">
      {/* Sub-navigation */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-2 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-3">
        <button
          type="button"
          onClick={() => setSubTab('directory')}
          className={`min-h-[44px] sm:min-h-[34px] shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
            subTab === 'directory'
              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:bg-[#2563EB]'
              : 'border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
          }`}
        >
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          <span>User Directory ({users.length})</span>
        </button>

        {canPerm('moderators.review') && (
          <button
            type="button"
            onClick={() => setSubTab('applications')}
            className={`min-h-[44px] sm:min-h-[34px] shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'applications'
                ? 'bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:bg-[#2563EB]'
                : 'border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Moderator Applications ({pendingAppsCount} pending)
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setSubTab('activity')}
          className={`min-h-[44px] sm:min-h-[34px] shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
            subTab === 'activity'
              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] text-white dark:bg-[#2563EB]'
              : 'border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
          }`}
        >
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Moderator Activity ({activity.length})</span>
        </button>
      </div>

      {subTab === 'directory' && (
        <div className="space-y-4">
          {/* Search & Filters + Invite Bar */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3">
              <div className="relative w-full sm:min-w-[180px] sm:flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-3.5 sm:top-2.5 h-3.5 w-3.5 text-[#78716C]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search users"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, email, or UID..."
                  data-testid="admin-users-search"
                  className="w-full min-h-[44px] sm:min-h-[34px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] pl-8 pr-3 py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex gap-2">
                <select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as AdminRoleId | 'all')}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[34px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All Roles</option>
                  <option value="owner">Owner</option>
                  <option value="admin">Administrator</option>
                  <option value="moderator">Moderator</option>
                  <option value="publisher">Publisher</option>
                  <option value="translator">Translator</option>
                  <option value="user">Regular User</option>
                </select>

                <select
                  aria-label="Filter by account status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as AccountStatus | 'all')}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[34px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="banned">Banned</option>
                  <option value="soft-deleted">Soft-Deleted</option>
                </select>
              </div>
            </div>

            {canPerm('roles.manage') && (
              <div className="lg:col-span-5 grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3">
                <input
                  type="email"
                  aria-label="Staff email to invite"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Add user/staff email..."
                  className="w-full sm:min-w-[140px] sm:flex-1 min-h-[44px] sm:min-h-[34px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                />
                <div className="grid grid-cols-2 sm:flex gap-2">
                  <input
                    type="text"
                    aria-label="Staff display name"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Name"
                    className="w-full sm:w-24 min-h-[44px] sm:min-h-[34px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                  />
                  <select
                    aria-label="Initial role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as AdminRoleId)}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[34px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2 py-1.5 text-xs"
                  >
                    {isOwner && <option value="admin">Administrator</option>}
                    <option value="moderator">Moderator</option>
                    <option value="publisher">Publisher</option>
                    <option value="translator">Translator</option>
                    <option value="user">Regular User</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!inviteEmail.trim() || inviting}
                  onClick={() => void handleInviteStaff()}
                  className="min-h-[44px] sm:min-h-[34px] w-full sm:w-auto inline-flex items-center justify-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>
            )}
          </div>

          {/* Suspension Duration Selector */}
          {canPerm('users.moderate') && (
            <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              <label htmlFor="admin-suspend-duration">Default suspension window:</label>
              <select
                id="admin-suspend-duration"
                value={suspendHours}
                onChange={(e) => setSuspendHours(Number(e.target.value))}
                className="min-h-[38px] sm:min-h-0 rounded border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 py-1 text-[11px]"
              >
                <option value={24}>24 hours</option>
                <option value={72}>3 days (72h)</option>
                <option value={168}>7 days</option>
                <option value={720}>30 days</option>
              </select>
            </div>
          )}

          {/* Mobile User Cards */}
          <div className="space-y-3 md:hidden">
            {filteredUsers.map((target) => {
              const isSelf =
                target.uid === actorUid ||
                target.email.toLowerCase() === actorEmail.toLowerCase();
              const { effectiveStatus } = isAccountStatusBlockingAccess(target);
              const canTouchTarget =
                target.role !== 'owner' &&
                !isSelf &&
                (isOwner ||
                  actorRole === 'admin' ||
                  target.role === 'user' ||
                  target.role === 'translator' ||
                  target.role === 'publisher');

              return (
                <div
                  key={`card-${target.uid}`}
                  className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                        {target.displayName} {isSelf ? '(You)' : ''}
                      </p>
                      <p className="font-code text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
                        {target.email}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="inline-flex rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-0.5 font-code text-[10px] capitalize">
                        {target.role}
                      </span>
                      <StatusBadge user={target} />
                      {(target.moderationStrikes ?? 0) > 0 && (
                        <span className="inline-flex rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 font-code text-[10px] font-medium text-red-700 dark:text-red-300 tabular-nums">
                          {target.moderationStrikes} strike{(target.moderationStrikes ?? 0) > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    {target.statusReason || 'Standard standing'}
                    {target.moderatedByEmail ? ` · By ${target.moderatedByEmail}` : ''}
                  </p>

                  {canTouchTarget && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E5DFD3]/70 dark:border-[#2D3139]">
                      {effectiveStatus === 'active' && canPerm('users.moderate') && (
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              type: 'suspend',
                              user: target,
                              suspensionHours: suspendHours,
                            })
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 cursor-pointer"
                        >
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Suspend</span>
                        </button>
                      )}
                      {effectiveStatus !== 'banned' && canPerm('users.ban') && (
                        <button
                          type="button"
                          onClick={() => setModal({ type: 'ban', user: target })}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-900 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ban</span>
                        </button>
                      )}
                      {effectiveStatus !== 'active' && canPerm('users.moderate') && (
                        <button
                          type="button"
                          onClick={() => setModal({ type: 'restore', user: target })}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Restore</span>
                        </button>
                      )}
                      {effectiveStatus !== 'soft-deleted' && canPerm('users.delete') && (
                        <button
                          type="button"
                          onClick={() => setModal({ type: 'soft-delete', user: target })}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs text-[#57534E] dark:text-[#A19E95] cursor-pointer"
                        >
                          <span>Soft Delete</span>
                        </button>
                      )}
                      {canPerm('users.delete') && (
                        <button
                          type="button"
                          onClick={() => setModal({ type: 'permanent-delete', user: target })}
                          aria-label={`Permanently delete ${target.email}`}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-red-700/10 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Purge</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {filteredUsers.length === 0 && (
              <p className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-8 text-center text-xs text-[#57534E] dark:text-[#A19E95]">
                No accounts match the selected search or filter criteria.
              </p>
            )}
          </div>

          {/* Desktop Users Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[11px] uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
                <tr>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Notes / History</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]/70 dark:divide-[#2D3139]">
                {filteredUsers.map((target) => {
                  const isSelf =
                    target.uid === actorUid ||
                    target.email.toLowerCase() === actorEmail.toLowerCase();
                  const { effectiveStatus } = isAccountStatusBlockingAccess(target);
                  const canTouchTarget = target.role !== 'owner' && !isSelf && (isOwner || actorRole === 'admin' || target.role === 'user' || target.role === 'translator' || target.role === 'publisher');

                  return (
                    <tr key={target.uid} className="hover:bg-[#FAF8F5]/60 dark:hover:bg-[#121316]/50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                          {target.displayName} {isSelf ? '(You)' : ''}
                        </p>
                        <p className="font-code text-[11px] text-[#57534E] dark:text-[#A19E95]">
                          {target.email}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-0.5 font-code text-[11px] capitalize">
                          {target.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge user={target} />
                          {(target.moderationStrikes ?? 0) > 0 && (
                            <span className="inline-flex rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 font-code text-[10px] font-medium text-red-700 dark:text-red-300 tabular-nums">
                              {target.moderationStrikes} strike{(target.moderationStrikes ?? 0) > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-[260px]">
                        <p className="truncate text-[11px] text-[#57534E] dark:text-[#A19E95]">
                          {target.statusReason || 'Standard standing'}
                        </p>
                        {target.moderatedByEmail && (
                          <p className="truncate font-code text-[10px] text-[#78716C]">
                            By {target.moderatedByEmail}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {canTouchTarget && effectiveStatus === 'active' && canPerm('users.moderate') && (
                            <button
                              type="button"
                              onClick={() =>
                                setModal({
                                  type: 'suspend',
                                  user: target,
                                  suspensionHours: suspendHours,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-amber-300 dark:border-amber-800 px-2 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                            >
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              <span>Suspend</span>
                            </button>
                          )}

                          {canTouchTarget && effectiveStatus !== 'banned' && canPerm('users.ban') && (
                            <button
                              type="button"
                              onClick={() => setModal({ type: 'ban', user: target })}
                              className="inline-flex items-center gap-1 rounded border border-red-300 dark:border-red-900 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                            >
                              <Ban className="h-3 w-3" aria-hidden="true" />
                              <span>Ban</span>
                            </button>
                          )}

                          {canTouchTarget && effectiveStatus !== 'active' && canPerm('users.moderate') && (
                            <button
                              type="button"
                              onClick={() => setModal({ type: 'restore', user: target })}
                              className="inline-flex items-center gap-1 rounded border border-emerald-300 dark:border-emerald-800 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>Restore</span>
                            </button>
                          )}

                          {canTouchTarget && effectiveStatus !== 'soft-deleted' && canPerm('users.delete') && (
                            <button
                              type="button"
                              onClick={() => setModal({ type: 'soft-delete', user: target })}
                              className="inline-flex items-center gap-1 rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2 py-1 text-[11px] text-[#57534E] dark:text-[#A19E95] hover:border-red-400 cursor-pointer"
                            >
                              <span>Soft Delete</span>
                            </button>
                          )}

                          {canTouchTarget && canPerm('users.delete') && (
                            <button
                              type="button"
                              onClick={() => setModal({ type: 'permanent-delete', user: target })}
                              aria-label={`Permanently delete ${target.email}`}
                              className="inline-flex items-center gap-1 rounded bg-red-700/10 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 hover:bg-red-700 hover:text-white cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              <span>Purge</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredUsers.length === 0 && (
              <p className="p-8 text-center text-xs text-[#57534E] dark:text-[#A19E95]">
                No accounts match the selected search or filter criteria.
              </p>
            )}
          </div>
        </div>
      )}

      {subTab === 'applications' && (
        <div className="space-y-3" data-testid="moderator-applications-list">
          {applications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CEBE] p-8 text-center text-xs text-[#57534E]">
              No moderator or translator applications submitted yet.
            </div>
          ) : (
            applications.map((app) => (
              <div
                key={app.id}
                className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-[#1C1917] dark:text-[#ECEAE4]">
                      {app.applicantName}
                    </span>
                    <span className="font-code text-xs text-[#57534E] break-all">{app.applicantEmail}</span>
                    <span className="rounded bg-[#1E3A8A]/10 px-2 py-0.5 font-code text-[10px] font-medium text-[#1E3A8A] dark:bg-[#2563EB]/20 dark:text-[#93C5FD] capitalize">
                      Applying for: {app.requestedRole}
                    </span>
                    <span className="rounded border border-[#E5DFD3] dark:border-[#2D3139] px-2 py-0.5 font-code text-[10px] capitalize">
                      {app.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#1C1917] dark:text-[#ECEAE4]">{app.statement}</p>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                    Languages: {app.languages.join(', ')} · Experience: {app.experience || 'N/A'}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {app.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleQuickAppDecision(app, 'approved')}
                        className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickAppDecision(app, 'rejected')}
                        className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-900 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                  {app.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'revoke-app', application: app })}
                      className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-900 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 cursor-pointer"
                    >
                      <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Revoke Appointment</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'activity' && (
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] divide-y divide-[#E5DFD3]/70 dark:divide-[#2D3139]">
          {activity.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#57534E]">
              No moderator activity recorded yet.
            </p>
          ) : (
            activity.map((rec) => (
              <div key={rec.id} className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5 sm:gap-4 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">{rec.summary}</p>
                  <p className="mt-0.5 text-[11px] text-[#57534E] dark:text-[#A19E95] break-all">
                    Actor: <span className="font-code">{rec.actorEmail}</span> ({rec.actorRole}) · Action:{' '}
                    <span className="font-code">{rec.action}</span>
                  </p>
                </div>
                <time className="shrink-0 font-code text-[10px] text-[#78716C] tabular-nums">
                  {rec.createdAt.slice(0, 19).replace('T', ' ')}
                </time>
              </div>
            ))
          )}
        </div>
      )}

      <ConfirmActionModal
        isOpen={modal !== null}
        busy={modalBusy}
        danger={modal?.type !== 'restore'}
        requireReason={modal?.type !== 'restore'}
        requiredPhrase={
          modal?.type === 'permanent-delete' && modal.user ? modal.user.email : undefined
        }
        title={
          modal?.type === 'suspend'
            ? `Suspend ${modal.user?.displayName}?`
            : modal?.type === 'ban'
              ? `Permanently ban ${modal.user?.email}?`
              : modal?.type === 'soft-delete'
                ? `Soft-delete ${modal.user?.email}?`
                : modal?.type === 'permanent-delete'
                  ? `Permanently purge ${modal.user?.email}?`
                  : modal?.type === 'revoke-app'
                    ? `Revoke staff role from ${modal.application?.applicantEmail}?`
                    : `Restore ${modal?.user?.email} to Active?`
        }
        description={
          modal?.type === 'suspend'
            ? `This temporarily blocks sign-in and staff access for ${modal.suspensionHours ?? suspendHours} hours.`
            : modal?.type === 'ban'
              ? 'Permanent ban blocks all account privileges immediately and requires explicit confirmation.'
              : modal?.type === 'soft-delete'
                ? 'Soft deletion deactivates the account while retaining audit history so an owner/admin can restore it later.'
                : modal?.type === 'permanent-delete'
                  ? 'Purges the user record, wallet, recrawl quota, and staff privileges from the backend repository and scrubs PII in audit logs. Note: on Firebase Starter Tier without Admin IAM credentials, their Firebase Authentication login must still be removed via user self-service deletion or the Firebase Console.'
                  : modal?.type === 'revoke-app'
                    ? 'Revokes appointed staff permissions and returns the account to Regular User.'
                    : 'Restores account access and clears active suspension/soft-deletion flags.'
        }
        confirmLabel={
          modal?.type === 'suspend'
            ? 'Confirm Suspension'
            : modal?.type === 'ban'
              ? 'Confirm Permanent Ban'
              : modal?.type === 'soft-delete'
                ? 'Confirm Soft Delete'
                : modal?.type === 'permanent-delete'
                  ? 'Permanently Delete'
                  : modal?.type === 'revoke-app'
                    ? 'Revoke Staff Access'
                    : 'Restore Account'
        }
        onCancel={() => !modalBusy && setModal(null)}
        onConfirm={handleConfirmModal}
      />
    </div>
  );
}
