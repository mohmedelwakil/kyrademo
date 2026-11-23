/**
 * Kyra — Socket.io real-time layer.
 *
 * - The handshake must carry a valid JWT: io(url, { auth: { token } }).
 * - Each socket auto-joins `user:<id>`, used for direct notifications and for
 *   evicting sockets when a membership is revoked.
 * - `join:project` verifies ACTIVE membership before joining `project:<id>` and
 *   acknowledges with the room's current sequence number, so a client knows
 *   whether it missed anything while it was away.
 * - Clients never mutate through sockets: every write goes through the REST API,
 *   which applies RBAC and then publishes the result.
 */
import { Server } from 'socket.io';
import { loadUserFromToken } from '../middleware/auth.js';
import { findMembership } from '../middleware/project.js';
import { setRealtime, currentSequence, SERVER_EPOCH } from '../realtime/bus.js';

export function createSocketServer(httpServer, { corsOrigin }) {
  const io = new Server(httpServer, {
    cors: { origin: corsOrigin, methods: ['GET', 'POST'] },
    // Short drops replay the room's missed events instead of losing them.
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: false }
  });

  io.use(async (socket, next) => {
    try {
      const user = await loadUserFromToken(socket.handshake.auth?.token);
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
      if (typeof projectId !== 'string' || !projectId) {
        return reply({ ok: false, error: 'invalid project id' });
      }
      try {
        const membership = await findMembership(projectId, userId);
        if (!membership) return reply({ ok: false, error: 'not a member of this project' });

        // A socket follows one project at a time.
        for (const room of socket.rooms) {
          if (room.startsWith('project:') && room !== `project:${projectId}`) socket.leave(room);
        }
        socket.join(`project:${projectId}`);

        reply({
          ok: true,
          role: membership.role,
          // The client compares these against what it last saw to decide
          // whether a refetch is needed.
          seq: currentSequence(projectId),
          epoch: SERVER_EPOCH,
          recovered: socket.recovered
        });
      } catch {
        reply({ ok: false, error: 'join failed' });
      }
    });

    socket.on('leave:project', (projectId) => {
      if (typeof projectId === 'string') socket.leave(`project:${projectId}`);
    });
  });

  // Services publish through the bus rather than holding an io reference.
  setRealtime(io);
  return io;
}
