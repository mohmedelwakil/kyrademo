/**
 * Kyra — team chat.
 */
import * as chat from '../repositories/chatRepository.js';
import { realtime } from '../realtime/bus.js';

export function list(projectId, limit) {
  return chat.listRecent(projectId, limit);
}

/** The author is always the authenticated user, never a client-supplied id. */
export async function post(actor, projectId, message) {
  const created = await chat.create(projectId, actor.user.id, message);
  realtime().toProject(projectId, 'chat:message', created);
  return created;
}
