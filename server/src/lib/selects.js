/**
 * Kyra — Safe Prisma projections.
 * NEVER use `include: { user: true }` / `assignee: true` / `author: true`:
 * those return the full User row including the bcrypt password hash.
 */

export const publicUserSelect = Object.freeze({
  id: true,
  name: true,
  avatar: true,
  role: true // technical title ("Frontend Engineer"), NOT the project role
});

export const memberUserSelect = Object.freeze({
  ...publicUserSelect,
  email: true,
  bio: true,
  organization: true
});

export const selfUserSelect = Object.freeze({
  ...memberUserSelect,
  createdAt: true
});

export const publicUser = { select: publicUserSelect };
