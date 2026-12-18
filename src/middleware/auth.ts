import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type UserRole = 'student' | 'faculty' | 'admin';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  department: string;
  semester: number;
  enrollmentId: string;
  bio: string;
  skills: string;
  avatarUrl: string;
  themePref: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUser;
}

function getInitialAdminEmails(): Set<string> {
  const configured = (process.env['INITIAL_ADMIN_EMAIL'] || 'developer.salman2006@gmail.com')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return new Set(configured);
}

export async function getOrCreateDbUser(decoded: DecodedIdToken): Promise<DbUser> {
  const uid = decoded.uid;
  const email = (decoded.email ?? '').trim().toLowerCase();
  const fallbackName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    (email ? email.split('@')[0] : 'Campus Member');
  const avatarUrl = typeof decoded.picture === 'string' ? decoded.picture : '';

  const adminEmails = getInitialAdminEmails();
  const defaultRole: UserRole = email && adminEmails.has(email) ? 'admin' : 'student';

  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      const nextEmail = email || current.email;
      const nextAvatar = avatarUrl || current.avatarUrl;
      if (nextEmail !== current.email || nextAvatar !== current.avatarUrl) {
        const updated = await db
          .update(users)
          .set({ email: nextEmail, avatarUrl: nextAvatar, updatedAt: new Date() })
          .where(eq(users.id, current.id))
          .returning();
        return updated[0];
      }
      return current;
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        fullName: fallbackName,
        role: defaultRole,
        department: 'Computer Science',
        semester: 4,
        avatarUrl,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || undefined,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Account synchronization failed. Please try again.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateDbUser(decoded);
    req.user = decoded;
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
  }
};

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.dbUser.role as UserRole)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
};
