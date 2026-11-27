import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
  signInProvider: string | null;
}

declare global {
  namespace Express {
    interface Request {
      firebaseUser?: VerifiedFirebaseUser;
    }
  }
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAtMs = 0;

function readFirebaseProjectId(): string | null {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return parsed.projectId?.trim() || null;
  } catch {
    return null;
  }
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const jsonStr = Buffer.from(padded, 'base64').toString('utf-8');
  return JSON.parse(jsonStr) as T;
}

function decodeBase64UrlBytes(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function verifyFirebaseJwtWithCerts(
  idToken: string,
  options: {
    projectId: string;
    certsByKid: Record<string, string>;
    nowSec?: number;
  }
): VerifiedFirebaseUser {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase ID token header.');
  }

  const certOrPem = options.certsByKid[header.kid];
  if (!certOrPem) {
    throw new Error('Unknown Firebase signing key ID.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = decodeBase64UrlBytes(signatureB64);
  const signatureValid = verifier.verify(certOrPem, signature);
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    firebase?: {
      sign_in_provider?: string;
    };
  }>(payloadB64);

  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;

  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at time is invalid.');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new Error('Firebase ID token auth_time is invalid.');
  }
  if (payload.aud !== options.projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Firebase ID token subject is missing or invalid.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : null,
    emailVerified: Boolean(payload.email_verified),
    name: typeof payload.name === 'string' ? payload.name : null,
    picture: typeof payload.picture === 'string' ? payload.picture : null,
    signInProvider: payload.firebase?.sign_in_provider ?? null,
  };
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && Object.keys(cachedCerts).length > 0 && now < certsExpiresAtMs) {
    return cachedCerts;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${response.status}).`);
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await response.json()) as Record<string, string>;

  cachedCerts = certs;
  certsExpiresAtMs = now + Math.max(60, maxAgeSec) * 1000;
  return certs;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const projectId = readFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing on the server.');
  }

  const certs = await getGooglePublicCerts(false);
  try {
    return verifyFirebaseJwtWithCerts(idToken, { projectId, certsByKid: certs });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Unknown Firebase signing key ID')) {
      const refreshed = await getGooglePublicCerts(true);
      return verifyFirebaseJwtWithCerts(idToken, { projectId, certsByKid: refreshed });
    }
    throw err;
  }
}

export async function optionalFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    next();
    return;
  }

  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Malformed Authorization header.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }

  try {
    req.firebaseUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
    });
  }
}

export const BOOTSTRAPPED_OWNER_EMAIL = 'Alexus.T.Tyler@gmail.com';

export function isBootstrappedOwnerEmail(email?: string | null): boolean {
  return Boolean(
    email && email.trim().toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase()
  );
}

export function isVerifiedBootstrappedOwner(user?: VerifiedFirebaseUser | null): boolean {
  return Boolean(user && user.emailVerified && isBootstrappedOwnerEmail(user.email));
}

export interface ResolvedAdminActor {
  uid: string;
  email: string;
  displayName: string;
  role: import('../../shared/types').AdminRoleId;
  permissions: import('../../shared/types').AdminPermission[];
  accountStatus: import('../../shared/types').AccountStatus;
  suspensionUntil: string | null;
}

declare global {
  namespace Express {
    interface Request {
      adminActor?: ResolvedAdminActor;
    }
  }
}

export async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (req.firebaseUser) {
    next();
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Firebase authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    req.firebaseUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
    });
  }
}

export function requireAdminAuth(
  isApprovedAdmin: (user: VerifiedFirebaseUser) => Promise<boolean>
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.firebaseUser) {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Administrator sign-in required.' });
        return;
      }
      const token = authHeader.slice('Bearer '.length).trim();
      try {
        req.firebaseUser = await verifyFirebaseIdToken(token);
      } catch (err) {
        res.status(401).json({
          error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
        });
        return;
      }
    }

    if (!req.firebaseUser.emailVerified) {
      res.status(403).json({
        error: 'Verified email address required for administrator actions.',
      });
      return;
    }

    const allowed =
      isVerifiedBootstrappedOwner(req.firebaseUser) ||
      (await isApprovedAdmin(req.firebaseUser));
    if (!allowed) {
      res.status(403).json({
        error: 'Administrator or approved staff permission required.',
      });
      return;
    }

    next();
  };
}

export function requireAdminPermission(
  resolveActor: (user: VerifiedFirebaseUser) => Promise<ResolvedAdminActor | null>,
  permission: import('../../shared/types').AdminPermission,
  onDeniedAudit?: (params: {
    user: VerifiedFirebaseUser;
    actor: ResolvedAdminActor | null;
    permission: import('../../shared/types').AdminPermission;
    reason: string;
    path: string;
  }) => Promise<void>
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.firebaseUser) {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Verified sign-in required.' });
        return;
      }
      const token = authHeader.slice('Bearer '.length).trim();
      try {
        req.firebaseUser = await verifyFirebaseIdToken(token);
      } catch (err) {
        res.status(401).json({
          error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
        });
        return;
      }
    }

    if (!req.firebaseUser.emailVerified) {
      res.status(403).json({
        error: 'Verified email address required for administration access.',
      });
      return;
    }

    const actor = await resolveActor(req.firebaseUser);
    if (!actor) {
      if (onDeniedAudit) {
        await onDeniedAudit({
          user: req.firebaseUser,
          actor: null,
          permission,
          reason: 'No active staff profile',
          path: req.originalUrl || req.path,
        }).catch(() => {});
      }
      res.status(403).json({
        error: `Missing required permission (${permission}).`,
      });
      return;
    }

    if (actor.accountStatus === 'banned' || actor.accountStatus === 'soft-deleted') {
      res.status(403).json({
        error:
          actor.accountStatus === 'banned'
            ? 'This account has been permanently banned.'
            : 'This account has been deactivated.',
      });
      return;
    }

    if (actor.accountStatus === 'suspended') {
      const untilMs = actor.suspensionUntil ? Date.parse(actor.suspensionUntil) : NaN;
      if (!actor.suspensionUntil || (Number.isFinite(untilMs) && untilMs > Date.now())) {
        res.status(403).json({
          error: actor.suspensionUntil
            ? `Account temporarily suspended until ${actor.suspensionUntil}.`
            : 'Account is temporarily suspended.',
        });
        return;
      }
    }

    const isBootOwner = isVerifiedBootstrappedOwner(req.firebaseUser) || actor.role === 'owner';
    if (!isBootOwner && !actor.permissions.includes(permission)) {
      if (onDeniedAudit) {
        await onDeniedAudit({
          user: req.firebaseUser,
          actor,
          permission,
          reason: `Missing permission: ${permission}`,
          path: req.originalUrl || req.path,
        }).catch(() => {});
      }
      res.status(403).json({
        error: `Permission denied: requires "${permission}".`,
      });
      return;
    }

    req.adminActor = actor;
    next();
  };
}

