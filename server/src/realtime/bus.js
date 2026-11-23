/**
 * Kyra — real-time event bus.
 *
 * Services publish through this module instead of reaching for `req.app.get('io')`,
 * so domain logic has no dependency on Express or Socket.io.
 *
 * Every event carries a metadata argument as its SECOND socket.io argument:
 *
 *     socket.on('task:updated', (payload, meta) => …)   // meta = { seq, epoch, projectId }
 *
 * `seq` is a per-project counter and `epoch` identifies this server process.
 * A client that sees a gap in `seq`, or a different `epoch`, knows it missed
 * updates while disconnected and refetches instead of silently drifting.
 * Handlers that ignore the second argument keep working unchanged.
 */
import crypto from 'crypto';

/** Changes on every restart, so clients can tell counters were reset. */
export const SERVER_EPOCH = crypto.randomUUID();

const sequences = new Map();

export function nextSequence(projectId) {
  const next = (sequences.get(projectId) ?? 0) + 1;
  sequences.set(projectId, next);
  return next;
}

export function currentSequence(projectId) {
  return sequences.get(projectId) ?? 0;
}

const noop = {
  toProject() {},
  toUser() {},
  toUsers() {},
  evictUser() {}
};

function createEmitter(io) {
  return {
    /** Broadcast to everyone currently in a project room. */
    toProject(projectId, event, payload) {
      if (!projectId) return;
      const meta = { seq: nextSequence(projectId), epoch: SERVER_EPOCH, projectId };
      io.to(`project:${projectId}`).emit(event, payload, meta);
    },

    /** Send to every socket belonging to one user, in any project. */
    toUser(userId, event, payload) {
      if (!userId) return;
      io.to(`user:${userId}`).emit(event, payload, { epoch: SERVER_EPOCH });
    },

    toUsers(userIds, event, payload) {
      for (const id of new Set(userIds.filter(Boolean))) this.toUser(id, event, payload);
    },

    /** Remove a user's sockets from a project room (membership revoked). */
    evictUser(userId, projectId) {
      if (!userId || !projectId) return;
      io.in(`user:${userId}`).socketsLeave(`project:${projectId}`);
    }
  };
}

let emitter = noop;

/** Called once at startup, after Socket.io is created. */
export function setRealtime(io) {
  emitter = io ? createEmitter(io) : noop;
}

/** Publisher for services. Returns a no-op emitter when sockets are not running. */
export function realtime() {
  return emitter;
}
