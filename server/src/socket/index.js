/**
 * Kyra — Socket.io real-time layer.
 *
 * - Handshake must carry a valid JWT: io(url, { auth: { token } }).
 * - Each socket auto-joins `user:<id>` (used to evict sockets when membership is revoked).
 * - `join:project` verifies ACTIVE membership before joining `project:<id>`; replies via ack.
 * - Clients never broadcast mutations directly: all writes go through the REST API,
 *   which applies RBAC and then emits to the room.
 */
import { Server } from 'socket.io';
import { loadUserFromToken } from '../middleware/auth.js';
import { findMembership } from '../middleware/project.js';

export function createSocketServer(httpServer, { corsOrigin }) {
  const io = new Server(httpServer, {
    cors: { origin: corsOrigin, methods: ['GET', 'POST'] },
    // Brief disconnects replay missed room events instead of silently dropping them.
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: false }
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const user = await loadUserFromToken(token);
      if (!user) return next(new Error('unauthorized'));
      socket.data.user = { id: user.id, name: user.name };
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.user.id;
    socket.join(`user:${userId}`);

    socket.on('join:project', async (projectId, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (typeof projectId !== 'string' || !projectId) return reply({ ok: false, error: 'invalid project id' });
      try {
        const membership = await findMembership(projectId, userId);
        if (!membership) return reply({ ok: false, error: 'not a member of this project' });

        // A socket follows one active project at a time.
        for (const room of socket.rooms) {
          if (room.startsWith('project:') && room !== `project:${projectId}`) socket.leave(room);
        }
        socket.join(`project:${projectId}`);
        reply({ ok: true, role: membership.role });
      } catch {
        reply({ ok: false, error: 'join failed' });
      }
    });

    socket.on('leave:project', (projectId) => {
      if (typeof projectId === 'string') socket.leave(`project:${projectId}`);
    });
  });

  return io;
}
