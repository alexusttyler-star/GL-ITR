import express, { type Request, type Response } from 'express';
import { getAccessibleAdminSections, isAccountStatusBlockingAccess } from '../../shared/adminRbac';
import { generateAnonymousHandle } from '../../shared/userIdentity';
import type {
  AccountStatus,
  AdminPermission,
  AdminRoleId,
  AdminSectionId,
  AuditLogEntry,
  BookCategory,
  BookRegion,
  BookCompletionStatus,
  CatalogBookStatus,
  DatabaseSchema,
  DesignatedAgentConfig,
  GlobalSourceRecord,
  LanguageCode,
  MembershipPlanRecord,
  NovelRequestPriority,
  PaymentProviderConfig,
  PaymentProviderId,
  PlatformSettingsConfig,
  SourcePermissionMode,
  SourcePermissionStatus,
  TagFamily,
  TagModerationStatus,
  TropeTagRecord,
} from '../../shared/types';
import type { DataRepository } from '../db/repository';
import {
  isVerifiedBootstrappedOwner,
  requireAdminPermission,
  requireFirebaseAuth,
  type ResolvedAdminActor,
  type VerifiedFirebaseUser,
} from '../middleware/firebaseAuth';
import { pollGlobalSourceFeed } from '../sources/rssMonitor';

function buildFallbackOwnerActor(user: VerifiedFirebaseUser): ResolvedAdminActor {
  return {
    uid: user.uid,
    email: user.email || 'Alexus.T.Tyler@gmail.com',
    displayName: 'Owner',
    role: 'owner',
    permissions: [],
    accountStatus: 'active',
    suspensionUntil: null,
  };
}

export function createAdminRouter(repo: DataRepository) {
  const router = express.Router();

  const resolveActor = async (user: VerifiedFirebaseUser): Promise<ResolvedAdminActor | null> => {
    const resolved = await repo.resolveAdminActor(user);
    if (!resolved && isVerifiedBootstrappedOwner(user)) {
      return buildFallbackOwnerActor(user);
    }
    return resolved;
  };

  const logDenied = async (params: {
    user: VerifiedFirebaseUser;
    actor: ResolvedAdminActor | null;
    permission: AdminPermission;
    reason: string;
    path: string;
  }) => {
    await repo.recordAuditLog({
      actorUid: params.user.uid,
      actorEmail: params.user.email || params.user.uid,
      actorRole: params.actor?.role ?? 'user',
      action: 'admin.access_denied',
      section: 'auth',
      targetType: 'endpoint',
      targetId: params.path,
      outcome: 'denied',
      details: `${params.reason} (needed ${params.permission})`,
    });
  };

  const requirePerm = (permission: AdminPermission) =>
    requireAdminPermission(resolveActor, permission, logDenied);

  // Extended status endpoint (also callable unauthenticated)
  router.get('/status', async (req: Request, res: Response) => {
    try {
      const user = req.firebaseUser;
      if (!user) {
        res.json({
          authenticated: false,
          emailVerified: false,
          isAdmin: false,
          isOwner: false,
          email: null,
          role: 'user' as AdminRoleId,
          permissions: [] as AdminPermission[],
          accessibleSections: [] as AdminSectionId[],
          accountStatus: 'active' as AccountStatus,
        });
        return;
      }

      const record = await repo.upsertSignedInUser(user);
      const actor = await resolveActor(user);
      const isOwner = isVerifiedBootstrappedOwner(user) || actor?.role === 'owner';
      const statusCheck = isAccountStatusBlockingAccess(record);
      const permissions = actor?.permissions ?? [];
      const accessibleSections = actor
        ? getAccessibleAdminSections({
            role: actor.role,
            customPermissions: record.customPermissions,
            revokedPermissions: record.revokedPermissions,
            accountStatus: record.accountStatus,
            suspensionUntil: record.suspensionUntil,
          }).map((s) => s.id)
        : [];
      const isAdmin =
        user.emailVerified &&
        !statusCheck.blocked &&
        (isOwner || permissions.includes('admin.console.access'));

      res.json({
        authenticated: true,
        emailVerified: user.emailVerified,
        isAdmin,
        isOwner,
        email: user.email,
        role: record.role,
        permissions: isOwner ? ['*'] : permissions,
        accessibleSections,
        accountStatus: statusCheck.effectiveStatus,
        suspensionUntil: record.suspensionUntil,
        statusReason: record.statusReason,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to verify admin status',
      });
    }
  });

  // Phase 1: Overview Dashboard
  router.get('/overview', requirePerm('admin.dashboard.view'), async (_req: Request, res: Response) => {
    try {
      const overview = await repo.getAdminOverview();
      const recentActivity = await repo.listModeratorActivity(12);
      res.json({ overview, recentActivity });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load dashboard overview',
      });
    }
  });

  // Phase 2: User & Moderator Management
  router.get('/users', requirePerm('users.view'), async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const role = typeof req.query.role === 'string' ? (req.query.role as AdminRoleId | 'all') : 'all';
      const status = typeof req.query.status === 'string' ? (req.query.status as AccountStatus | 'all') : 'all';
      const staffOnly = req.query.staffOnly === 'true';

      const users = await repo.listPlatformUsers({ query: q, role, status, staffOnly });
      res.json({ users });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load users directory',
      });
    }
  });

  // Create or invite user/staff record manually by email (Owner or roles.manage)
  router.post('/users/invite', requirePerm('roles.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { email, displayName, role } = (req.body ?? {}) as {
        email?: string;
        displayName?: string;
        role?: AdminRoleId;
      };
      if (!email?.trim() || !email.includes('@')) {
        res.status(400).json({ error: 'Valid email address is required.' });
        return;
      }

      const cleanEmail = email.trim().toLowerCase();
      const syntheticRecord = await repo.upsertSignedInUser({
        uid: `invited-${Buffer.from(cleanEmail).toString('hex').slice(0, 16)}`,
        email: cleanEmail,
        emailVerified: true,
        name: displayName?.trim() || generateAnonymousHandle(cleanEmail),
        picture: null,
        signInProvider: 'password',
      });

      const targetRole: AdminRoleId = role && role !== 'owner' ? role : 'publisher';
      const updated = await repo.assignUserRoleAndPermissions({
        actor,
        targetUid: syntheticRecord.uid,
        role: targetRole,
      });

      const users = await repo.listPlatformUsers({});
      res.status(201).json({ user: updated, users });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to invite user';
      res.status(msg.includes('Only the site owner') || msg.includes('cannot') ? 403 : 400).json({ error: msg });
    }
  });

  // Account Status Transitions (Suspend, Ban, Soft-Delete, Restore)
  router.patch('/users/:uid/status', requirePerm('users.moderate'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { status, reason, suspensionHours, confirmed } = (req.body ?? {}) as {
        status?: AccountStatus;
        reason?: string;
        suspensionHours?: number;
        confirmed?: boolean;
      };

      if (!status) {
        res.status(400).json({ error: 'Target account status is required.' });
        return;
      }

      const updated = await repo.moderateUserStatus({
        actor,
        targetUid: req.params.uid,
        nextStatus: status,
        reason: reason || '',
        suspensionHours,
        confirmed,
      });

      const users = await repo.listPlatformUsers({});
      res.json({ user: updated, users });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update account status';
      const statusCode =
        msg.includes('Requires') || msg.includes('cannot') || msg.includes('Only')
          ? 403
          : msg.includes('not found')
            ? 404
            : 400;
      res.status(statusCode).json({ error: msg });
    }
  });

  // Permanent Deletion (strict confirmation required)
  router.delete('/users/:uid', requirePerm('users.delete'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const confirmed =
        req.query.confirmed === 'true' ||
        (req.body as { confirmed?: boolean } | undefined)?.confirmed === true;
      const reason = (req.body as { reason?: string } | undefined)?.reason;

      const result = await repo.permanentlyDeleteUser({
        actor,
        targetUid: req.params.uid,
        confirmed,
        reason,
      });
      const users = await repo.listPlatformUsers({});
      res.json({ ...result, users });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to permanently delete user';
      const statusCode =
        msg.includes('cannot be deleted') || msg.includes('Requires')
          ? 403
          : msg.includes('not found')
            ? 404
            : 400;
      res.status(statusCode).json({ error: msg });
    }
  });

  // Assign Role & Granular Permissions
  router.patch('/users/:uid/role', requirePerm('roles.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { role, customPermissions, revokedPermissions } = (req.body ?? {}) as {
        role?: AdminRoleId;
        customPermissions?: AdminPermission[];
        revokedPermissions?: AdminPermission[];
      };

      const updated = await repo.assignUserRoleAndPermissions({
        actor,
        targetUid: req.params.uid,
        role,
        customPermissions,
        revokedPermissions,
      });
      const users = await repo.listPlatformUsers({});
      res.json({ user: updated, users });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update role and permissions';
      const statusCode =
        msg.includes('cannot') || msg.includes('Only') || msg.includes('Cannot') || msg.includes('Missing')
          ? 403
          : msg.includes('not found')
            ? 404
            : 400;
      res.status(statusCode).json({ error: msg });
    }
  });

  // Roles & Permission Templates
  router.get('/roles', requirePerm('roles.manage'), async (_req: Request, res: Response) => {
    try {
      const roles = await repo.getRoleDefinitions();
      res.json({ roles });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load roles' });
    }
  });

  router.patch('/roles/:roleId', requirePerm('roles.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { defaultPermissions } = (req.body ?? {}) as {
        defaultPermissions?: AdminPermission[];
      };
      if (!Array.isArray(defaultPermissions)) {
        res.status(400).json({ error: 'defaultPermissions array is required.' });
        return;
      }

      const roles = await repo.updateRoleDefinition({
        actor,
        roleId: req.params.roleId as AdminRoleId,
        defaultPermissions,
      });
      res.json({ roles });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update role template';
      res.status(msg.includes('Only the site owner') || msg.includes('immutable') ? 403 : 400).json({
        error: msg,
      });
    }
  });

  // Moderator Applications: Signed-in user can apply; authorized admins/owner review
  router.get('/moderators/applications', requirePerm('moderators.review'), async (req: Request, res: Response) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : 'all';
      const applications = await repo.listModeratorApplications(status as never);
      res.json({ applications });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load moderator applications',
      });
    }
  });

  router.post(
    '/moderators/applications/:applicationId/review',
    requirePerm('moderators.review'),
    async (req: Request, res: Response) => {
      try {
        const actor = req.adminActor!;
        const { decision, reviewNotes } = (req.body ?? {}) as {
          decision?: 'approved' | 'rejected' | 'revoked';
          reviewNotes?: string;
        };
        if (!decision || !['approved', 'rejected', 'revoked'].includes(decision)) {
          res.status(400).json({ error: 'Decision must be approved, rejected, or revoked.' });
          return;
        }
        const application = await repo.reviewModeratorApplication({
          actor,
          applicationId: req.params.applicationId,
          decision,
          reviewNotes,
        });
        const [applications, users] = await Promise.all([
          repo.listModeratorApplications('all'),
          repo.listPlatformUsers({}),
        ]);
        res.json({ application, applications, users });
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Failed to review application';
        res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
      }
    }
  );

  // Moderator Activity Records
  router.get('/moderators/activity', requirePerm('users.view'), async (req: Request, res: Response) => {
    try {
      const limit = Number(req.query.limit) || 100;
      const activity = await repo.listModeratorActivity(Math.min(250, Math.max(1, limit)));
      res.json({ activity });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load moderator activity',
      });
    }
  });

  // Audit Log
  router.get('/audit-logs', requirePerm('audit.view'), async (req: Request, res: Response) => {
    try {
      const section = typeof req.query.section === 'string' ? (req.query.section as AdminSectionId | 'auth' | 'public' | 'all') : 'all';
      const outcome = typeof req.query.outcome === 'string' ? (req.query.outcome as AuditLogEntry['outcome'] | 'all') : 'all';
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const logs = await repo.listAuditLogs({ section, outcome, query: q });
      res.json({ logs });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load audit logs' });
    }
  });

  // --- Phase 3: Library Management & Duplicate Resolution ---
  router.get('/books', requirePerm('library.manage'), async (req: Request, res: Response) => {
    try {
      const includeArchived = req.query.includeArchived !== 'false';
      const books = await repo.listAdminBooks(includeArchived);
      res.json({ books });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load admin catalog' });
    }
  });

  router.get('/books/duplicates', requirePerm('library.manage'), async (_req: Request, res: Response) => {
    try {
      const duplicates = await repo.detectDuplicateBookPairs();
      res.json({ duplicates });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to scan duplicates' });
    }
  });

  router.post('/books/merge-duplicates', requirePerm('library.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { primaryBookId, duplicateBookId, confirmed } = (req.body ?? {}) as {
        primaryBookId?: string;
        duplicateBookId?: string;
        confirmed?: boolean;
      };
      if (!primaryBookId || !duplicateBookId) {
        res.status(400).json({ error: 'primaryBookId and duplicateBookId are required.' });
        return;
      }
      const result = await repo.mergeDuplicateBooks({
        actor,
        primaryBookId,
        duplicateBookId,
        confirmed: Boolean(confirmed),
      });
      const [books, duplicates] = await Promise.all([
        repo.listAdminBooks(true),
        repo.detectDuplicateBookPairs(),
      ]);
      res.json({ ...result, books, duplicates });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to merge duplicate books';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.patch('/books/:bookId', requirePerm('library.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const patch = (req.body ?? {}) as Partial<{
        title: string;
        author: string;
        synopsis: string;
        sourceLanguage: LanguageCode;
        category: BookCategory;
        region: BookRegion;
        genreIds: string[];
        universalGenreIds: string[];
        culturalSubgenreIds: string[];
        tropeIds: string[];
        countryOfOriginCode: string;
        completionStatus: BookCompletionStatus;
        popularityScore: number;
        isNewRelease: boolean;
        isFeatured: boolean;
        isRecommended: boolean;
        authorizationNote: string;
        catalogStatus: CatalogBookStatus;
      }>;
      const book = await repo.updateBookMetadata({
        actor,
        bookId: req.params.bookId,
        patch,
      });
      const books = await repo.listAdminBooks(true);
      res.json({ book, books });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update book metadata';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/books/:bookId/remove', requirePerm('library.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { reason, confirmed } = (req.body ?? {}) as { reason?: string; confirmed?: boolean };
      if (!confirmed) {
        res.status(400).json({ error: 'Explicit confirmation is required before removing a book.' });
        return;
      }
      const book = await repo.softRemoveBook({
        actor,
        bookId: req.params.bookId,
        reason: reason || 'Removed from public catalog by administrator',
      });
      const books = await repo.listAdminBooks(true);
      res.json({ book, books });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to remove book';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/books/:bookId/restore', requirePerm('library.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const book = await repo.restoreAdminBook({
        actor,
        bookId: req.params.bookId,
      });
      const books = await repo.listAdminBooks(true);
      res.json({ book, books });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to restore book';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  // --- Phase 3: Genres & Regional Categories ---
  router.get('/genres', requirePerm('genres.manage'), async (_req: Request, res: Response) => {
    try {
      const genres = await repo.listGenres();
      res.json({ genres });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load genres' });
    }
  });

  router.post('/genres', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { name, description, localizedNames } = (req.body ?? {}) as {
        name?: string;
        description?: string;
        localizedNames?: Partial<Record<LanguageCode, string>>;
      };
      const genres = await repo.createGenre({
        actor,
        name: name || '',
        description,
        localizedNames,
      });
      res.status(201).json({ genres });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create genre' });
    }
  });

  router.post('/genres/reorder', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { orderedIds } = (req.body ?? {}) as { orderedIds?: string[] };
      if (!Array.isArray(orderedIds)) {
        res.status(400).json({ error: 'orderedIds array is required.' });
        return;
      }
      const genres = await repo.reorderGenres(actor, orderedIds);
      res.json({ genres });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to reorder genres' });
    }
  });

  router.post('/genres/merge', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { sourceGenreId, targetGenreId } = (req.body ?? {}) as {
        sourceGenreId?: string;
        targetGenreId?: string;
      };
      if (!sourceGenreId || !targetGenreId) {
        res.status(400).json({ error: 'sourceGenreId and targetGenreId are required.' });
        return;
      }
      const genres = await repo.mergeGenres({ actor, sourceGenreId, targetGenreId });
      res.json({ genres });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to merge genres';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.patch('/genres/:genreId', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const patch = (req.body ?? {}) as Partial<{
        name: string;
        description: string;
        localizedNames: Partial<Record<LanguageCode, string>>;
        isArchived: boolean;
      }>;
      const genres = await repo.updateGenre({
        actor,
        genreId: req.params.genreId,
        patch,
      });
      res.json({ genres });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update genre';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.delete('/genres/:genreId', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const genres = await repo.removeGenre(actor, req.params.genreId);
      res.json({ genres });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to remove genre';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.get('/regional-categories', requirePerm('genres.manage'), async (_req: Request, res: Response) => {
    try {
      const categories = await repo.listRegionalCategories();
      res.json({ categories });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load regional categories' });
    }
  });

  router.post('/regional-categories', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { name, type, code, localizedNames } = (req.body ?? {}) as {
        name?: string;
        type?: 'region' | 'language';
        code?: string;
        localizedNames?: Partial<Record<LanguageCode, string>>;
      };
      const categories = await repo.createRegionalCategory({
        actor,
        name: name || '',
        type: type === 'language' ? 'language' : 'region',
        code,
        localizedNames,
      });
      res.status(201).json({ categories });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create regional category' });
    }
  });

  router.delete('/regional-categories/:categoryId', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const categories = await repo.deleteRegionalCategory(actor, req.params.categoryId);
      res.json({ categories });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to remove regional category';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  // --- V6: 4-Layer Genre Taxonomy Admin Routes ---
  router.post('/taxonomy/universal', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { name, description } = (req.body ?? {}) as { name?: string; description?: string };
      const universalGenres = await repo.createUniversalGenre({
        actor,
        name: name || '',
        description: description || '',
      });
      res.status(201).json({ universalGenres });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create universal genre' });
    }
  });

  router.post('/taxonomy/subgenres', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const body = (req.body ?? {}) as {
        name?: string;
        traditionRegion?: string;
        countryCodes?: string[];
        description?: string;
        universalGenreIds?: string[];
      };
      const culturalSubgenres = await repo.createCulturalSubgenre({
        actor,
        name: body.name || '',
        traditionRegion: body.traditionRegion || 'Global',
        countryCodes: Array.isArray(body.countryCodes) ? body.countryCodes : [],
        description: body.description || '',
        universalGenreIds: Array.isArray(body.universalGenreIds) ? body.universalGenreIds : [],
      });
      res.status(201).json({ culturalSubgenres });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create cultural subgenre' });
    }
  });

  router.post('/taxonomy/subgenres/:subgenreId/promote', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const culturalSubgenres = await repo.promoteCulturalSubgenre({
        actor,
        subgenreId: req.params.subgenreId,
      });
      res.json({ culturalSubgenres });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to promote subgenre';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/taxonomy/tropes', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const body = (req.body ?? {}) as {
        label?: string;
        family?: TropeTagRecord['family'];
        description?: string;
      };
      const tropeTags = await repo.createTropeTag({
        actor,
        label: body.label || '',
        family: body.family || 'trope',
        description: body.description || '',
      });
      res.status(201).json({ tropeTags });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create trope tag' });
    }
  });

  // --- Prompt 4: Admin Community Tags Moderation, Editing, Merging & Reports ---
  router.get('/tags', requirePerm('genres.manage'), async (_req: Request, res: Response) => {
    try {
      const data = await repo.listAdminTagData();
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load community tags' });
    }
  });

  router.post('/tags/merge', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { sourceTagId, targetTagId } = (req.body ?? {}) as {
        sourceTagId?: string;
        targetTagId?: string;
      };
      if (!sourceTagId || !targetTagId) {
        res.status(400).json({ error: 'sourceTagId and targetTagId are required.' });
        return;
      }
      const tags = await repo.mergeCommunityTags({ actor, sourceTagId, targetTagId });
      res.json({ tags });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to merge community tags';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/tags/:tagId/moderate', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { status } = (req.body ?? {}) as { status?: TagModerationStatus };
      if (!status || !['pending', 'approved', 'rejected', 'retired'].includes(status)) {
        res.status(400).json({ error: 'Valid moderation status is required.' });
        return;
      }
      const tags = await repo.moderateCommunityTag({
        actor,
        tagId: req.params.tagId,
        status,
      });
      res.json({ tags });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to moderate tag';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.patch('/tags/:tagId', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const patch = (req.body ?? {}) as Partial<{
        label: string;
        family: TagFamily;
        description: string;
        aliases: string[];
        localizedNames: Partial<Record<LanguageCode, string>>;
        isContentWarning: boolean;
        isSensitive: boolean;
        isAdultExplicit: boolean;
      }>;
      const tags = await repo.updateAdminCommunityTag({
        actor,
        tagId: req.params.tagId,
        patch,
      });
      res.json({ tags });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update community tag';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/tags/reports/:reportId/resolve', requirePerm('genres.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { decision, removeAssignment } = (req.body ?? {}) as {
        decision?: 'resolved' | 'dismissed';
        removeAssignment?: boolean;
      };
      if (decision !== 'resolved' && decision !== 'dismissed') {
        res.status(400).json({ error: 'decision must be "resolved" or "dismissed".' });
        return;
      }
      const result = await repo.resolveTagReport({
        actor,
        reportId: req.params.reportId,
        decision,
        removeAssignment: Boolean(removeAssignment),
      });
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to resolve tag report';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  // --- Phase 4: Unified Approval Center Review Actions ---
  router.post('/requests/:requestId/review', requirePerm('approvals.review'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { action, note, priorityLevel, assignedModeratorUid } = (req.body ?? {}) as {
        action?: 'approve' | 'reject' | 'request-info' | 'assign-moderator' | 'set-priority' | 'save-notes';
        note?: string;
        priorityLevel?: NovelRequestPriority;
        assignedModeratorUid?: string | null;
      };
      if (!action) {
        res.status(400).json({ error: 'Review action is required.' });
        return;
      }
      const updated = await repo.reviewNovelRequestAction({
        actor,
        requestId: req.params.requestId,
        action,
        note,
        priorityLevel,
        assignedModeratorUid,
      });
      const requests = await repo.getNovelRequests();
      res.json({ request: updated, requests });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to process approval review action';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  // --- Phase 5 & 6: Global Source Directory & RSS Monitoring ---
  router.get('/sources', requirePerm('sources.manage'), async (_req: Request, res: Response) => {
    try {
      const sources = await repo.listGlobalSources();
      res.json({ sources });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load sources' });
    }
  });

  router.post('/sources', requirePerm('sources.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const body = (req.body ?? {}) as Partial<{
        id: string;
        name: string;
        canonicalUrl: string;
        continentRegion: string;
        country: string;
        language: LanguageCode;
        writingSystem: string;
        category: BookCategory;
        feedOrApiUrl: string;
        sourceType: GlobalSourceRecord['sourceType'];
        rightsHolder: string;
        licenseReference: string;
        permissionStatus: SourcePermissionStatus;
        permissionMode: SourcePermissionMode;
        permittedOperations: string[];
        updateFrequencyMinutes: number;
        pollIntervalMinutes: number;
        isEnabled: boolean;
        description: string;
        notes: string;
      }>;
      const sources = await repo.upsertGlobalSource({
        actor,
        id: body.id,
        name: body.name || '',
        canonicalUrl: body.canonicalUrl || '',
        continentRegion: body.continentRegion || 'Global',
        country: body.country || 'International',
        language: body.language || 'en',
        writingSystem: body.writingSystem || 'Latin',
        category: body.category || 'Historical & Philosophy',
        feedOrApiUrl: body.feedOrApiUrl || '',
        sourceType: body.sourceType || 'rss',
        rightsHolder: body.rightsHolder || '',
        licenseReference: body.licenseReference || '',
        permissionStatus: body.permissionStatus || 'pending-review',
        permissionMode: body.permissionMode || 'catalog-only',
        permittedOperations: body.permittedOperations ?? ['metadata'],
        updateFrequencyMinutes: body.updateFrequencyMinutes ?? 720,
        pollIntervalMinutes: body.pollIntervalMinutes ?? 240,
        isEnabled: body.isEnabled ?? true,
        description: body.description || '',
        notes: body.notes || '',
      });
      res.json({ sources });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save global source' });
    }
  });

  router.delete('/sources/:sourceId', requirePerm('sources.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const sources = await repo.deleteGlobalSource(actor, req.params.sourceId);
      res.json({ sources });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to remove source';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.get('/rss', requirePerm('rss.manage'), async (_req: Request, res: Response) => {
    try {
      const state = await repo.listRssMonitorState();
      res.json(state);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load RSS monitor state' });
    }
  });

  router.post('/rss/poll/:sourceId', requirePerm('rss.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const result = await pollGlobalSourceFeed(repo, req.params.sourceId, actor);
      const state = await repo.listRssMonitorState();
      res.json({ ...result, ...state });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to poll feed';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/rss/review/:itemId', requirePerm('rss.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { decision } = (req.body ?? {}) as { decision?: 'dismiss' | 'queue-for-translation' };
      if (decision !== 'dismiss' && decision !== 'queue-for-translation') {
        res.status(400).json({ error: 'decision must be "dismiss" or "queue-for-translation".' });
        return;
      }
      const outcome = await repo.reviewRssQueueItem({
        actor,
        itemId: req.params.itemId,
        decision,
      });
      const state = await repo.listRssMonitorState();
      res.json({ ...outcome, ...state });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to process RSS queue item';
      const code = msg.includes('not found')
        ? 404
        : msg.includes('mode') || msg.includes('status') || msg.includes('license')
          ? 403
          : 400;
      res.status(code).json({ error: msg });
    }
  });

  // --- Phase 8: Revenue & Payments ---
  router.get('/revenue', requirePerm('revenue.view'), async (_req: Request, res: Response) => {
    try {
      const data = await repo.getRevenueOverview();
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load revenue workspace' });
    }
  });

  router.patch('/revenue/providers/:providerId', requirePerm('revenue.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const patch = (req.body ?? {}) as Partial<{
        mode: PaymentProviderConfig['mode'];
        onboardingComplete: boolean;
        webhookVerified: boolean;
        payoutReady: boolean;
        currency: string;
        notes: string;
      }>;
      const providers = await repo.updatePaymentProvider({
        actor,
        providerId: req.params.providerId as PaymentProviderId,
        patch,
      });
      res.json({ providers });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update payment provider';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/revenue/plans', requirePerm('revenue.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const body = (req.body ?? {}) as Partial<MembershipPlanRecord> & { id?: string; name?: string };
      if (!body.id || !body.name) {
        res.status(400).json({ error: 'Plan id and name are required.' });
        return;
      }
      const plans = await repo.upsertMembershipPlan({
        actor,
        plan: { ...body, id: body.id, name: body.name },
      });
      res.json({ plans });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save membership plan' });
    }
  });

  router.post('/revenue/refunds', requirePerm('revenue.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { transactionId, reason, refundMode, externalRefundRef } = (req.body ?? {}) as {
        transactionId?: string;
        reason?: string;
        refundMode?: 'sandbox-ledger' | 'external-reference';
        externalRefundRef?: string;
      };
      if (!transactionId || !reason) {
        res.status(400).json({ error: 'transactionId and reason are required.' });
        return;
      }
      const result = await repo.issueRefund({
        actor,
        transactionId,
        reason,
        refundMode,
        externalRefundRef,
      });
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to process refund';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  // --- Phase 9: Copyright & Safety ---
  router.get('/copyright', requirePerm('copyright.manage'), async (_req: Request, res: Response) => {
    try {
      const data = await repo.getCopyrightWorkspace();
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load copyright workspace' });
    }
  });

  router.patch('/copyright/agent', requirePerm('copyright.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const patch = (req.body ?? {}) as Partial<DesignatedAgentConfig>;
      const designatedAgent = await repo.updateDesignatedAgent(actor, patch);
      res.json({ designatedAgent });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update designated agent' });
    }
  });

  router.post('/copyright/rights-holders', requirePerm('copyright.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const body = (req.body ?? {}) as {
        id?: string;
        name?: string;
        contactEmail?: string;
        organization?: string;
        verified?: boolean;
        notes?: string;
      };
      const rightsHolders = await repo.upsertRightsHolder({
        actor,
        id: body.id,
        name: body.name || '',
        contactEmail: body.contactEmail || '',
        organization: body.organization || '',
        verified: Boolean(body.verified),
        notes: body.notes || '',
      });
      res.json({ rightsHolders });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save rights holder' });
    }
  });

  router.post('/copyright/complaints/:complaintId/process', requirePerm('copyright.manage'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { action, note, counterNoticeText, confirmed } = (req.body ?? {}) as {
        action?: 'investigate' | 'restrict-target' | 'log-counter-notice' | 'resolve' | 'dismiss';
        note?: string;
        counterNoticeText?: string;
        confirmed?: boolean;
      };
      if (!action) {
        res.status(400).json({ error: 'Action is required.' });
        return;
      }
      const result = await repo.processCopyrightComplaint({
        actor,
        complaintId: req.params.complaintId,
        action,
        note,
        counterNoticeText,
        confirmed,
      });
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to process copyright complaint';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  // --- Phase 10: Analytics, System Health, Backups, Platform Settings & Abuse ---
  router.get('/analytics', requirePerm('analytics.view'), async (_req: Request, res: Response) => {
    try {
      const analytics = await repo.getAnalyticsSummary();
      res.json({ analytics });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load analytics' });
    }
  });

  router.get('/system-health', requirePerm('system.health'), async (_req: Request, res: Response) => {
    try {
      const health = await repo.getSystemHealthSnapshot();
      res.json({ health });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to inspect system health' });
    }
  });

  router.post('/system-health/jobs/:jobId/retry', requirePerm('system.health'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const translationJobs = await repo.retryTranslationJob(actor, req.params.jobId);
      res.json({ translationJobs });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to retry job';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.get('/system-health/backup', requirePerm('system.health'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const snapshot = await repo.exportDatabaseSnapshot(actor);
      res.json({ snapshot });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to export database backup' });
    }
  });

  router.post('/system-health/restore', requirePerm('system.health'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { snapshot, confirmed } = (req.body ?? {}) as {
        snapshot?: DatabaseSchema;
        confirmed?: boolean;
      };
      if (!snapshot) {
        res.status(400).json({ error: 'Backup snapshot payload is required.' });
        return;
      }
      const result = await repo.restoreDatabaseSnapshot({
        actor,
        snapshot,
        confirmed: Boolean(confirmed),
      });
      res.json(result);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to restore backup' });
    }
  });

  router.get('/platform-settings', requirePerm('system.settings'), async (_req: Request, res: Response) => {
    try {
      const [platformSettings, abuseReports] = await Promise.all([
        repo.getPlatformSettings(),
        repo.listAbuseReports(),
      ]);
      res.json({ platformSettings, abuseReports });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load platform settings' });
    }
  });

  router.patch('/platform-settings', requirePerm('system.settings'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const patch = (req.body ?? {}) as Partial<PlatformSettingsConfig>;
      const platformSettings = await repo.updatePlatformSettings(actor, patch);
      res.json({ platformSettings });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update platform settings' });
    }
  });

  router.post('/abuse-reports/:reportId/resolve', requirePerm('users.moderate'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { status, resolutionNote } = (req.body ?? {}) as {
        status?: 'reviewing' | 'resolved' | 'dismissed';
        resolutionNote?: string;
      };
      if (!status || !['reviewing', 'resolved', 'dismissed'].includes(status)) {
        res.status(400).json({ error: 'Valid status (reviewing, resolved, dismissed) is required.' });
        return;
      }
      const abuseReports = await repo.resolveAbuseReport({
        actor,
        reportId: req.params.reportId,
        status,
        resolutionNote,
      });
      res.json({ abuseReports });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update abuse report';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  router.get('/moderation', requirePerm('users.moderate'), async (_req: Request, res: Response) => {
    try {
      const workspace = await repo.getModerationWorkspace();
      res.json({ workspace });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load moderation workspace',
      });
    }
  });

  router.post('/moderation/users/:uid/unban', requirePerm('users.ban'), async (req: Request, res: Response) => {
    try {
      const actor = req.adminActor!;
      const { reason } = (req.body ?? {}) as { reason?: string };
      await repo.unbanModerationActor({
        actor,
        targetUid: req.params.uid,
        reason,
      });
      const [workspace, users] = await Promise.all([
        repo.getModerationWorkspace(),
        repo.listPlatformUsers({}),
      ]);
      res.json({ ok: true, workspace, users });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to unban user';
      res.status(400).json({ error: msg });
    }
  });

  return router;
}

export function createPublicStaffApplicationHandler(repo: DataRepository) {
  return [
    requireFirebaseAuth,
    async (req: Request, res: Response) => {
      try {
        const user = req.firebaseUser!;
        if (!user.emailVerified) {
          res.status(403).json({ error: 'Verify your email before applying for moderator status.' });
          return;
        }
        const { requestedRole, statement, languages, experience } = (req.body ?? {}) as {
          requestedRole?: 'moderator' | 'publisher' | 'translator';
          statement?: string;
          languages?: LanguageCode[];
          experience?: string;
        };
        const app = await repo.submitModeratorApplication({
          user,
          requestedRole: requestedRole || 'moderator',
          statement: statement || '',
          languages: Array.isArray(languages) ? languages : ['en'],
          experience: experience || '',
        });
        res.status(201).json({ application: app });
      } catch (error) {
        res.status(400).json({
          error: error instanceof Error ? error.message : 'Failed to submit moderator application',
        });
      }
    },
  ];
}
