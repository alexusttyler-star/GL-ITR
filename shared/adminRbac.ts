import type {
  AccountStatus,
  AdminPermission,
  AdminRoleId,
  AdminSectionId,
  PlatformUserRecord,
  RoleDefinition,
} from './types';

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  'admin.console.access',
  'admin.dashboard.view',
  'users.view',
  'users.moderate',
  'users.ban',
  'users.delete',
  'roles.manage',
  'moderators.review',
  'library.manage',
  'genres.manage',
  'approvals.review',
  'approvals.translate',
  'approvals.publish',
  'sources.manage',
  'rss.manage',
  'revenue.view',
  'revenue.manage',
  'copyright.manage',
  'analytics.view',
  'system.health',
  'system.settings',
  'audit.view',
  'bulk.manage',
] as const;

export const PERMISSION_DESCRIPTIONS: Record<
  AdminPermission,
  { label: string; category: string; description: string }
> = {
  'admin.console.access': {
    label: 'Access Administration Console',
    category: 'Foundation',
    description: 'Allows opening the Administration Console shell.',
  },
  'admin.dashboard.view': {
    label: 'View Dashboard',
    category: 'Foundation',
    description: 'View platform operational overview metrics.',
  },
  'users.view': {
    label: 'View Users',
    category: 'Users & Moderation',
    description: 'Search and inspect user accounts and moderation history.',
  },
  'users.moderate': {
    label: 'Suspend & Restore Users',
    category: 'Users & Moderation',
    description: 'Issue temporary suspensions and restore suspended or soft-deleted accounts.',
  },
  'users.ban': {
    label: 'Ban Users Permanently',
    category: 'Users & Moderation',
    description: 'Issue permanent account bans after explicit confirmation.',
  },
  'users.delete': {
    label: 'Soft & Permanently Delete Users',
    category: 'Users & Moderation',
    description: 'Soft-delete or permanently erase user records.',
  },
  'roles.manage': {
    label: 'Manage Roles & Granular Permissions',
    category: 'Roles & Governance',
    description: 'Assign staff roles and grant or revoke granular permissions.',
  },
  'moderators.review': {
    label: 'Review Moderator Applications',
    category: 'Users & Moderation',
    description: 'Approve, reject, or revoke moderator, publisher, and translator appointments.',
  },
  'library.manage': {
    label: 'Manage Library & Duplicates',
    category: 'Library',
    description: 'Edit book metadata, compare duplicates, merge books, and archive/restore titles.',
  },
  'genres.manage': {
    label: 'Manage Genres & Regional Categories',
    category: 'Library',
    description: 'Create, reorder, merge, translate, and remove genres and categories.',
  },
  'approvals.review': {
    label: 'Review Approval Queue',
    category: 'Approval Center',
    description: 'Review novel requests, request additional info, set priority, and assign staff.',
  },
  'approvals.translate': {
    label: 'AI Translate Queued Novels',
    category: 'Approval Center',
    description: 'Run AI translation drafts inside the Approval Center workbench.',
  },
  'approvals.publish': {
    label: 'Publish Queued Novels',
    category: 'Approval Center',
    description: 'Approve and publish translated novels into the main library catalog.',
  },
  'sources.manage': {
    label: 'Manage Global Source Directory',
    category: 'Sources & RSS',
    description: 'Configure authorized source records, regions, rights modes, and licensing notes.',
  },
  'rss.manage': {
    label: 'Manage RSS Monitoring',
    category: 'Sources & RSS',
    description: 'Configure feed polling intervals, inspect logs, and review detected chapters.',
  },
  'revenue.view': {
    label: 'View Revenue & Subscriptions',
    category: 'Finance',
    description: 'Inspect membership plans, transactions, refunds, and payout readiness.',
  },
  'revenue.manage': {
    label: 'Configure Payment Providers & Tiers',
    category: 'Finance',
    description: 'Configure Stripe, PayPal, and Patreon onboarding status and subscription plans.',
  },
  'copyright.manage': {
    label: 'Copyright, Takedowns & Safety',
    category: 'Compliance & Safety',
    description: 'Manage DMCA notices, rights-holder claims, takedowns, and designated agent settings.',
  },
  'analytics.view': {
    label: 'View Platform Analytics',
    category: 'Insights',
    description: 'Inspect catalog engagement, translation throughput, and moderation volume.',
  },
  'system.health': {
    label: 'System Health & Backups',
    category: 'Operations',
    description: 'Inspect translation jobs, system health checks, and database backup/recovery.',
  },
  'system.settings': {
    label: 'Platform Settings & Feature Flags',
    category: 'Operations',
    description: 'Manage maintenance mode, scheduled announcements, and feature flags.',
  },
  'audit.view': {
    label: 'View Audit Log',
    category: 'Governance',
    description: 'Inspect immutable administrative and moderation audit trails.',
  },
  'bulk.manage': {
    label: 'Bulk Book & Metadata Operations',
    category: 'Library',
    description: 'Perform batch updates across multiple library titles.',
  },
};

export interface AdminSectionDescriptor {
  id: AdminSectionId;
  number: number;
  label: string;
  shortDescription: string;
  requiredPermission: AdminPermission;
}

export const ADMIN_CONSOLE_SECTIONS: readonly AdminSectionDescriptor[] = [
  {
    id: 'dashboard',
    number: 1,
    label: 'Dashboard',
    shortDescription: 'Operational KPIs, queues & recent activity',
    requiredPermission: 'admin.dashboard.view',
  },
  {
    id: 'users',
    number: 2,
    label: 'Users',
    shortDescription: 'Accounts, suspensions, bans & moderator intake',
    requiredPermission: 'users.view',
  },
  {
    id: 'roles',
    number: 3,
    label: 'Roles and Permissions',
    shortDescription: 'Role hierarchy, granular grants & staff matrix',
    requiredPermission: 'roles.manage',
  },
  {
    id: 'library',
    number: 4,
    label: 'Library Management',
    shortDescription: 'Book metadata, duplicate comparison & merges',
    requiredPermission: 'library.manage',
  },
  {
    id: 'genres',
    number: 5,
    label: 'Genres and Categories',
    shortDescription: 'Genres, regional tags & localized names',
    requiredPermission: 'genres.manage',
  },
  {
    id: 'approvals',
    number: 6,
    label: 'Approval Center',
    shortDescription: 'Novel requests, AI translation & publishing',
    requiredPermission: 'approvals.review',
  },
  {
    id: 'sources',
    number: 7,
    label: 'Global Source Directory',
    shortDescription: 'Licensed sources, RSS feeds & permission modes',
    requiredPermission: 'sources.manage',
  },
  {
    id: 'revenue',
    number: 8,
    label: 'Revenue and Payments',
    shortDescription: 'Stripe, PayPal, Patreon, tiers & refunds',
    requiredPermission: 'revenue.view',
  },
  {
    id: 'copyright',
    number: 9,
    label: 'Copyright and Safety',
    shortDescription: 'Claims, takedowns, repeat infringers & agent',
    requiredPermission: 'copyright.manage',
  },
  {
    id: 'analytics',
    number: 10,
    label: 'Analytics',
    shortDescription: 'Catalog trends, queues & moderator volume',
    requiredPermission: 'analytics.view',
  },
  {
    id: 'system-health',
    number: 11,
    label: 'System Health',
    shortDescription: 'Translation jobs, diagnostics & DB backups',
    requiredPermission: 'system.health',
  },
  {
    id: 'platform-settings',
    number: 12,
    label: 'Platform Settings',
    shortDescription: 'Maintenance mode, announcements & flags',
    requiredPermission: 'system.settings',
  },
  {
    id: 'audit-log',
    number: 13,
    label: 'Audit Log',
    shortDescription: 'Security, moderation & configuration trail',
    requiredPermission: 'audit.view',
  },
] as const;

export const ROLE_HIERARCHY_RANK: Record<AdminRoleId, number> = {
  owner: 100,
  admin: 80,
  moderator: 60,
  publisher: 50,
  translator: 40,
  user: 10,
};

export function createDefaultRoleDefinitions(nowIso = '2026-11-15T10:00:00.000Z'): RoleDefinition[] {
  return [
    {
      id: 'owner',
      label: 'Owner',
      description: 'Site owner with ultimate authority over platform security, billing, roles, and irreversible operations.',
      hierarchyRank: 100,
      defaultPermissions: [...ALL_ADMIN_PERMISSIONS],
      immutable: true,
      updatedAt: nowIso,
    },
    {
      id: 'admin',
      label: 'Administrator',
      description: 'Senior operator authorized to manage users, library governance, sources, copyright, and settings.',
      hierarchyRank: 80,
      defaultPermissions: ALL_ADMIN_PERMISSIONS.filter((p) => p !== 'roles.manage' && p !== 'users.delete'),
      immutable: false,
      updatedAt: nowIso,
    },
    {
      id: 'moderator',
      label: 'Moderator',
      description: 'Community and catalog moderator authorized to suspend abusive accounts, review approvals, and handle safety queues.',
      hierarchyRank: 60,
      defaultPermissions: [
        'admin.console.access',
        'admin.dashboard.view',
        'users.view',
        'users.moderate',
        'approvals.review',
        'copyright.manage',
        'analytics.view',
        'audit.view',
      ],
      immutable: false,
      updatedAt: nowIso,
    },
    {
      id: 'publisher',
      label: 'Publisher',
      description: 'Catalog curator authorized to translate, edit metadata, and publish approved novels into the library.',
      hierarchyRank: 50,
      defaultPermissions: [
        'admin.console.access',
        'admin.dashboard.view',
        'library.manage',
        'genres.manage',
        'approvals.review',
        'approvals.translate',
        'approvals.publish',
        'sources.manage',
        'rss.manage',
      ],
      immutable: false,
      updatedAt: nowIso,
    },
    {
      id: 'translator',
      label: 'Translator',
      description: 'Editorial translator authorized to prepare and refine AI-assisted chapter translations for review.',
      hierarchyRank: 40,
      defaultPermissions: [
        'admin.console.access',
        'admin.dashboard.view',
        'approvals.review',
        'approvals.translate',
      ],
      immutable: false,
      updatedAt: nowIso,
    },
    {
      id: 'user',
      label: 'Regular User',
      description: 'Standard reader account with personal bookmarks, milestones, library access, and coin requests.',
      hierarchyRank: 10,
      defaultPermissions: [],
      immutable: false,
      updatedAt: nowIso,
    },
  ];
}

export function isStaffRole(role: AdminRoleId): boolean {
  return role !== 'user';
}

export function isAccountStatusBlockingAccess(
  user: Pick<PlatformUserRecord, 'accountStatus' | 'suspensionUntil'>,
  nowMs = Date.now()
): { blocked: boolean; effectiveStatus: AccountStatus; reason?: string } {
  if (user.accountStatus === 'banned') {
    return { blocked: true, effectiveStatus: 'banned', reason: 'Account permanently banned.' };
  }
  if (user.accountStatus === 'soft-deleted') {
    return { blocked: true, effectiveStatus: 'soft-deleted', reason: 'Account is deactivated (soft-deleted).' };
  }
  if (user.accountStatus === 'suspended') {
    if (!user.suspensionUntil) {
      return { blocked: true, effectiveStatus: 'suspended', reason: 'Account is currently suspended.' };
    }
    const untilMs = Date.parse(user.suspensionUntil);
    if (Number.isFinite(untilMs) && untilMs > nowMs) {
      return {
        blocked: true,
        effectiveStatus: 'suspended',
        reason: `Account suspended until ${user.suspensionUntil}.`,
      };
    }
    // Expired temporary suspension automatically lifts back to active
    return { blocked: false, effectiveStatus: 'active' };
  }
  return { blocked: false, effectiveStatus: 'active' };
}

export function resolveEffectivePermissions(
  user: Pick<PlatformUserRecord, 'role' | 'customPermissions' | 'revokedPermissions' | 'accountStatus' | 'suspensionUntil'>,
  roleDefinitions: RoleDefinition[] = createDefaultRoleDefinitions(),
  nowMs = Date.now()
): AdminPermission[] {
  if (user.role === 'owner') {
    return [...ALL_ADMIN_PERMISSIONS];
  }
  const statusCheck = isAccountStatusBlockingAccess(user, nowMs);
  if (statusCheck.blocked) {
    return [];
  }

  const def = roleDefinitions.find((r) => r.id === user.role);
  const base = new Set<AdminPermission>(def?.defaultPermissions ?? []);
  for (const perm of user.customPermissions ?? []) {
    base.add(perm);
  }
  for (const perm of user.revokedPermissions ?? []) {
    base.delete(perm);
  }

  // Any non-user staff member who holds at least one console capability gets console access unless revoked
  if (user.role !== 'user' && base.size > 0 && !(user.revokedPermissions ?? []).includes('admin.console.access')) {
    base.add('admin.console.access');
  }

  return Array.from(base);
}

export function hasAdminPermission(
  actor: Pick<PlatformUserRecord, 'role' | 'customPermissions' | 'revokedPermissions' | 'accountStatus' | 'suspensionUntil'>,
  permission: AdminPermission,
  roleDefinitions?: RoleDefinition[],
  nowMs = Date.now()
): boolean {
  if (actor.role === 'owner') return true;
  const effective = resolveEffectivePermissions(actor, roleDefinitions, nowMs);
  return effective.includes(permission);
}

export function getAccessibleAdminSections(
  actor: Pick<PlatformUserRecord, 'role' | 'customPermissions' | 'revokedPermissions' | 'accountStatus' | 'suspensionUntil'>,
  roleDefinitions?: RoleDefinition[]
): AdminSectionDescriptor[] {
  const effective = new Set(resolveEffectivePermissions(actor, roleDefinitions));
  if (actor.role === 'owner') return [...ADMIN_CONSOLE_SECTIONS];
  if (!effective.has('admin.console.access')) return [];
  return ADMIN_CONSOLE_SECTIONS.filter((section) => effective.has(section.requiredPermission));
}

export function assertNoSelfPrivilegeEscalation(params: {
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRoleId;
  actorPermissions: AdminPermission[];
  targetUser: PlatformUserRecord;
  nextRole?: AdminRoleId;
  nextCustomPermissions?: AdminPermission[];
  nextRevokedPermissions?: AdminPermission[];
}): { allowed: true } | { allowed: false; reason: string } {
  const {
    actorUid,
    actorEmail,
    actorRole,
    actorPermissions,
    targetUser,
    nextRole,
    nextCustomPermissions,
    nextRevokedPermissions,
  } = params;

  const isTargetSelf =
    targetUser.uid === actorUid ||
    targetUser.email.toLowerCase() === actorEmail.toLowerCase();

  // Bootstrapped owner / owner role protections
  if (targetUser.role === 'owner' && actorRole !== 'owner') {
    return { allowed: false, reason: 'Only the site owner can manage the owner account.' };
  }
  if (targetUser.role === 'owner' && nextRole && nextRole !== 'owner') {
    return { allowed: false, reason: 'The site owner role cannot be downgraded.' };
  }

  // Non-owners cannot self-modify roles or permissions (explicitly prevents moderators/staff from self-elevating)
  if (actorRole !== 'owner' && isTargetSelf) {
    if (nextRole !== undefined && nextRole !== targetUser.role) {
      return { allowed: false, reason: 'You cannot change your own role or elevate your own privileges.' };
    }
    if (nextCustomPermissions !== undefined || nextRevokedPermissions !== undefined) {
      return { allowed: false, reason: 'You cannot modify your own permissions.' };
    }
  }

  if (actorRole !== 'owner' && !actorPermissions.includes('roles.manage')) {
    return { allowed: false, reason: 'Missing roles.manage permission.' };
  }

  const actorRank = ROLE_HIERARCHY_RANK[actorRole];
  const targetCurrentRank = ROLE_HIERARCHY_RANK[targetUser.role];

  if (actorRole !== 'owner' && targetCurrentRank >= actorRank) {
    return {
      allowed: false,
      reason: 'You cannot modify a user with an equal or higher role rank.',
    };
  }

  if (nextRole) {
    const nextRank = ROLE_HIERARCHY_RANK[nextRole];
    if (actorRole !== 'owner' && (nextRole === 'owner' || nextRole === 'admin' || nextRank >= actorRank)) {
      return {
        allowed: false,
        reason: 'Only the site owner can assign Owner or Administrator roles, or roles at/above your own rank.',
      };
    }
  }

  // Prevent granting permissions the actor themselves does not hold (unless actor is owner)
  if (actorRole !== 'owner' && nextCustomPermissions) {
    const actorPermSet = new Set(actorPermissions);
    const disallowed = nextCustomPermissions.filter((perm) => !actorPermSet.has(perm));
    if (disallowed.length > 0) {
      return {
        allowed: false,
        reason: `Cannot grant permissions you do not hold: ${disallowed.join(', ')}.`,
      };
    }
  }

  return { allowed: true };
}

export function validateAccountStatusTransition(params: {
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRoleId;
  actorPermissions: AdminPermission[];
  targetUser: PlatformUserRecord;
  nextStatus: AccountStatus;
  reason?: string;
  confirmed?: boolean;
}): { allowed: true } | { allowed: false; reason: string } {
  const {
    actorUid,
    actorEmail,
    actorRole,
    actorPermissions,
    targetUser,
    nextStatus,
    reason,
    confirmed,
  } = params;

  const isSelf =
    targetUser.uid === actorUid ||
    targetUser.email.toLowerCase() === actorEmail.toLowerCase();

  if (targetUser.role === 'owner') {
    return { allowed: false, reason: 'The site owner account cannot be suspended, banned, or deleted.' };
  }
  if (isSelf && nextStatus !== 'active') {
    return { allowed: false, reason: 'You cannot suspend, ban, or delete your own active account.' };
  }

  if (actorRole !== 'owner' && ROLE_HIERARCHY_RANK[targetUser.role] >= ROLE_HIERARCHY_RANK[actorRole]) {
    return {
      allowed: false,
      reason: 'Cannot moderate an account with an equal or higher role.',
    };
  }

  if (nextStatus === 'suspended' || nextStatus === 'active') {
    if (actorRole !== 'owner' && !actorPermissions.includes('users.moderate')) {
      return { allowed: false, reason: 'Requires users.moderate permission.' };
    }
  } else if (nextStatus === 'banned') {
    if (actorRole !== 'owner' && !actorPermissions.includes('users.ban')) {
      return { allowed: false, reason: 'Requires users.ban permission.' };
    }
  } else if (nextStatus === 'soft-deleted') {
    if (actorRole !== 'owner' && !actorPermissions.includes('users.delete')) {
      return { allowed: false, reason: 'Requires users.delete permission.' };
    }
  }

  const destructiveStatuses: AccountStatus[] = ['banned', 'soft-deleted'];
  if (destructiveStatuses.includes(nextStatus) && !confirmed) {
    return {
      allowed: false,
      reason: `Explicit confirmation is required before setting account status to "${nextStatus}".`,
    };
  }

  if (nextStatus !== 'active' && (!reason || reason.trim().length < 3)) {
    return {
      allowed: false,
      reason: 'Please provide a clear moderation reason (at least 3 characters).',
    };
  }

  return { allowed: true };
}

export function filterPlatformUsers(
  users: PlatformUserRecord[],
  filters: {
    query?: string;
    role?: AdminRoleId | 'all';
    status?: AccountStatus | 'all';
    staffOnly?: boolean;
  }
): PlatformUserRecord[] {
  const q = filters.query?.trim().toLowerCase() ?? '';
  return users
    .filter((u) => {
      if (filters.staffOnly && u.role === 'user') return false;
      if (filters.role && filters.role !== 'all' && u.role !== filters.role) return false;
      if (filters.status && filters.status !== 'all') {
        const effective = isAccountStatusBlockingAccess(u).effectiveStatus;
        if (effective !== filters.status) return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const rankDiff = ROLE_HIERARCHY_RANK[b.role] - ROLE_HIERARCHY_RANK[a.role];
      if (rankDiff !== 0) return rankDiff;
      return b.lastActiveAt.localeCompare(a.lastActiveAt);
    });
}
