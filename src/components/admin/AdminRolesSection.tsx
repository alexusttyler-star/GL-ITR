import { useState } from 'react';
import { Lock, Save, Shield, UserCog } from 'lucide-react';
import {
  ALL_ADMIN_PERMISSIONS,
  PERMISSION_DESCRIPTIONS,
  ROLE_HIERARCHY_RANK,
  resolveEffectivePermissions,
} from '../../../shared/adminRbac';
import type {
  AdminPermission,
  AdminRoleId,
  PlatformUserRecord,
  RoleDefinition,
} from '../../../shared/types';
import { api } from '../../services/api';

interface AdminRolesSectionProps {
  roles: RoleDefinition[];
  users: PlatformUserRecord[];
  actorUid: string;
  actorRole: AdminRoleId;
  isOwner: boolean;
  onRolesUpdated: (roles: RoleDefinition[]) => void;
  onUsersUpdated: (users: PlatformUserRecord[]) => void;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminRolesSection({
  roles,
  users,
  actorUid,
  actorRole,
  isOwner,
  onRolesUpdated,
  onUsersUpdated,
  onFlash,
  onError,
}: AdminRolesSectionProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<AdminRoleId>('moderator');
  const [selectedUserUid, setSelectedUserUid] = useState<string>(
    () => users.find((u) => u.uid !== actorUid && u.role !== 'owner')?.uid ?? users[0]?.uid ?? ''
  );
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [savingUserRole, setSavingUserRole] = useState(false);

  const selectedRoleDef = roles.find((r) => r.id === selectedRoleId) ?? roles[0];
  const [draftRolePerms, setDraftRolePerms] = useState<AdminPermission[]>(
    selectedRoleDef?.defaultPermissions ?? []
  );

  const targetUser = users.find((u) => u.uid === selectedUserUid) ?? users[0] ?? null;
  const [draftUserRole, setDraftUserRole] = useState<AdminRoleId>(targetUser?.role ?? 'user');
  const [draftCustom, setDraftCustom] = useState<AdminPermission[]>(targetUser?.customPermissions ?? []);
  const [draftRevoked, setDraftRevoked] = useState<AdminPermission[]>(targetUser?.revokedPermissions ?? []);

  const handleSelectRoleTemplate = (roleId: AdminRoleId) => {
    setSelectedRoleId(roleId);
    const def = roles.find((r) => r.id === roleId);
    setDraftRolePerms(def ? [...def.defaultPermissions] : []);
  };

  const handleSelectUser = (uid: string) => {
    setSelectedUserUid(uid);
    const found = users.find((u) => u.uid === uid);
    if (found) {
      setDraftUserRole(found.role);
      setDraftCustom([...found.customPermissions]);
      setDraftRevoked([...found.revokedPermissions]);
    }
  };

  const handleToggleRoleTemplatePerm = (perm: AdminPermission) => {
    if (!isOwner || selectedRoleDef?.immutable) return;
    setDraftRolePerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSaveRoleTemplate = async () => {
    if (!selectedRoleDef || selectedRoleDef.immutable || !isOwner) return;
    setSavingTemplate(true);
    onError('');
    try {
      const res = await api.updateRoleTemplate(selectedRoleDef.id, draftRolePerms);
      onRolesUpdated(res.roles);
      onFlash(`Saved default permissions for ${selectedRoleDef.label}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update role template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleSaveUserAssignments = async () => {
    if (!targetUser) return;
    setSavingUserRole(true);
    onError('');
    try {
      const res = await api.assignUserRoleAndPermissions(targetUser.uid, {
        role: draftUserRole,
        customPermissions: draftCustom,
        revokedPermissions: draftRevoked,
      });
      onUsersUpdated(res.users);
      onFlash(`Updated role and granular permissions for ${targetUser.email}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Permission assignment denied.');
    } finally {
      setSavingUserRole(false);
    }
  };

  const toggleUserGranularOverride = (perm: AdminPermission) => {
    if (!targetUser || targetUser.role === 'owner') return;
    const roleDefaults = new Set(
      roles.find((r) => r.id === draftUserRole)?.defaultPermissions ?? []
    );
    const currentlyGranted =
      (roleDefaults.has(perm) && !draftRevoked.includes(perm)) || draftCustom.includes(perm);

    if (currentlyGranted) {
      // Turn OFF
      setDraftCustom((prev) => prev.filter((p) => p !== perm));
      if (roleDefaults.has(perm)) {
        setDraftRevoked((prev) => (prev.includes(perm) ? prev : [...prev, perm]));
      }
    } else {
      // Turn ON
      setDraftRevoked((prev) => prev.filter((p) => p !== perm));
      if (!roleDefaults.has(perm)) {
        setDraftCustom((prev) => (prev.includes(perm) ? prev : [...prev, perm]));
      }
    }
  };

  const targetIsSelfOrOwner =
    !targetUser || targetUser.uid === actorUid || targetUser.role === 'owner';
  const assignableRoles: AdminRoleId[] = (
    ['owner', 'admin', 'moderator', 'publisher', 'translator', 'user'] as AdminRoleId[]
  ).filter((r) => isOwner || (r !== 'owner' && r !== 'admin' && ROLE_HIERARCHY_RANK[r] < ROLE_HIERARCHY_RANK[actorRole]));

  const previewEffective = targetUser
    ? resolveEffectivePermissions(
        {
          role: draftUserRole,
          customPermissions: draftCustom,
          revokedPermissions: draftRevoked,
          accountStatus: targetUser.accountStatus,
          suspensionUntil: targetUser.suspensionUntil,
        },
        roles
      )
    : [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" data-testid="admin-section-roles">
      {/* Left: Role Templates Matrix */}
      <section className="lg:col-span-6 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 border-b border-[#E5DFD3] dark:border-[#2D3139] pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              <Shield className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>6-Tier Role Templates</span>
            </h2>
            <p className="mt-1 text-[11px] text-[#57534E] dark:text-[#A19E95]">
              {isOwner
                ? 'Select a role to customize its default permission set.'
                : 'View role templates. Only the site owner can modify global role defaults.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => handleSelectRoleTemplate(r.id)}
              className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                selectedRoleDef?.id === r.id
                  ? 'border-[#1E3A8A] bg-[#1E3A8A]/8 dark:border-[#60A5FA] dark:bg-[#2563EB]/15'
                  : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                <span>{r.label}</span>
                {r.immutable && <Lock className="h-3 w-3 text-emerald-600" aria-hidden="true" />}
              </div>
              <p className="mt-0.5 font-code text-[10px] text-[#57534E] dark:text-[#A19E95]">
                Rank {r.hierarchyRank} · {r.defaultPermissions.length} perms
              </p>
            </button>
          ))}
        </div>

        {selectedRoleDef && (
          <div className="space-y-3 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                  {selectedRoleDef.label} Defaults
                </h3>
                <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                  {selectedRoleDef.description}
                </p>
              </div>
              {isOwner && !selectedRoleDef.immutable && (
                <button
                  type="button"
                  disabled={savingTemplate}
                  onClick={() => void handleSaveRoleTemplate()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{savingTemplate ? 'Saving...' : 'Save Role'}</span>
                </button>
              )}
            </div>

            <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
              {ALL_ADMIN_PERMISSIONS.map((perm) => {
                const checked = selectedRoleDef.immutable
                  ? true
                  : draftRolePerms.includes(perm);
                const info = PERMISSION_DESCRIPTIONS[perm];
                return (
                  <label
                    key={perm}
                    className={`flex items-start gap-2.5 rounded-lg border border-[#E5DFD3]/70 dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs ${
                      !isOwner || selectedRoleDef.immutable ? 'opacity-75' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!isOwner || Boolean(selectedRoleDef.immutable)}
                      onChange={() => handleToggleRoleTemplatePerm(perm)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                        {info.label}
                      </p>
                      <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                        {info.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Right: Per-User Role & Granular Permission Assignment */}
      <section className="lg:col-span-6 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
        <div className="border-b border-[#E5DFD3] dark:border-[#2D3139] pb-3">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
            <UserCog className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>Assign User Role &amp; Granular Overrides</span>
          </h2>
          <p className="mt-1 text-[11px] text-[#57534E] dark:text-[#A19E95]">
            Self-privilege elevation and granting equal or higher roles are blocked on both client and server.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rbac-user-select" className="block text-[11px] font-medium text-[#57534E]">
              Target Account
            </label>
            <select
              id="rbac-user-select"
              value={targetUser?.uid ?? ''}
              onChange={(e) => handleSelectUser(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
            >
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.displayName} ({u.role}) — {u.email}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rbac-role-select" className="block text-[11px] font-medium text-[#57534E]">
              Assigned Role
            </label>
            <select
              id="rbac-role-select"
              disabled={targetIsSelfOrOwner}
              value={draftUserRole}
              onChange={(e) => {
                setDraftUserRole(e.target.value as AdminRoleId);
                setDraftCustom([]);
                setDraftRevoked([]);
              }}
              className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs disabled:opacity-60"
            >
              {assignableRoles.map((r) => (
                <option key={r} value={r}>
                  {roles.find((def) => def.id === r)?.label ?? r}
                </option>
              ))}
              {!assignableRoles.includes(draftUserRole) && (
                <option value={draftUserRole}>{draftUserRole}</option>
              )}
            </select>
          </div>
        </div>

        {targetUser && (
          <>
            {targetIsSelfOrOwner && (
              <p className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                {targetUser.role === 'owner'
                  ? 'The bootstrapped site owner holds immutable full authority.'
                  : 'You cannot modify your own role or grant yourself additional permissions.'}
              </p>
            )}

            <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
              {ALL_ADMIN_PERMISSIONS.map((perm) => {
                const enabled = previewEffective.includes(perm);
                const info = PERMISSION_DESCRIPTIONS[perm];
                return (
                  <label
                    key={perm}
                    className={`flex items-start gap-2.5 rounded-lg border border-[#E5DFD3]/70 dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs ${
                      targetIsSelfOrOwner ? 'opacity-70' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={targetIsSelfOrOwner}
                      onChange={() => toggleUserGranularOverride(perm)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                          {info.label}
                        </span>
                        <span className="font-code text-[10px] text-[#78716C]">{perm}</span>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-[#E5DFD3] dark:border-[#2D3139] pt-3">
              <span className="font-code text-[11px] text-[#57534E] dark:text-[#A19E95]">
                Effective permissions: {previewEffective.length}
              </span>
              <button
                type="button"
                disabled={targetIsSelfOrOwner || savingUserRole}
                onClick={() => void handleSaveUserAssignments()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingUserRole ? 'Saving...' : 'Apply Role & Permissions'}</span>
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
