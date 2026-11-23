/**
 * Kyra — team chat persistence.
 */
import prisma from '../prisma.js';
import { publicUser } from '../lib/selects.js';

/** Most recent `limit` messages, returned oldest → newest for rendering. */
export async function listRecent(projectId, limit, client = prisma) {
  const messages = await client.chatMessage.findMany({
    where: { projectId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { user: publicUser }
  });
  return messages.reverse();
}

export function create(projectId, userId, message, client = prisma) {
  return client.chatMessage.create({
    data: { projectId, userId, message },
    include: { user: publicUser }
  });
}
