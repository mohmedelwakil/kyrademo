/**
 * Kyra — Authentication: JWT signing/verification and the requireAuth guard.
 * The token carries only the user id; everything else (incl. project roles)
 * is loaded from the database on every request so revocations apply immediately.
 */
import jwt from 'jsonwebtoken';
import prisma from '../prisma.js';
import { config } from '../config/index.js';
import { selfUserSelect } from '../lib/selects.js';

export function generateToken(user) {
  return jwt.sign({ sub: user.id }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
    issuer: config.jwt.issuer,
    algorithm: 'HS256'
  });
}

/** @returns {string | null} user id, or null when the token is invalid/expired */
export function verifyToken(token) {
  try {
    const decoded = jwt.verify(token, config.jwt.secret, {
      issuer: config.jwt.issuer,
      algorithms: ['HS256']
    });
    return typeof decoded.sub === 'string' ? decoded.sub : null;
  } catch {
    return null;
  }
}

export async function loadUserFromToken(token) {
  if (!token) return null;
  const userId = verifyToken(token);
  if (!userId) return null;
  return prisma.user.findUnique({ where: { id: userId }, select: selfUserSelect });
}

function extractBearer(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractBearer(req);
    if (!token) return res.status(401).json({ error: 'Unauthorized: No token provided' });

    const user = await loadUserFromToken(token);
    if (!user) return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
