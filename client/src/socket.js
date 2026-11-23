import { io } from 'socket.io-client';

// Dev: talk to the API server directly. Prod: same origin (served by Express).
const SOCKET_URL = window.location.hostname === 'localhost' ? 'http://localhost:5000' : '/';

/**
 * Shared socket. It does NOT auto-connect: AuthContext calls connectSocket(token)
 * after login, and disconnectSocket() on logout. The server rejects handshakes
 * without a valid JWT.
 */
export const socket = io(SOCKET_URL, {
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 10000,
  auth: (cb) => cb({ token: localStorage.getItem('kyra_token') || '' })
});

export function connectSocket() {
  if (!socket.connected) socket.connect();
}

export function disconnectSocket() {
  if (socket.connected) socket.disconnect();
}

/**
 * Join a project room; resolves with { ok, role } or { ok: false, error }.
 * @param {string} projectId
 */
export function joinProjectRoom(projectId) {
  return new Promise((resolve) => {
    socket.timeout(5000).emit('join:project', projectId, (err, res) => {
      resolve(err ? { ok: false, error: 'timeout' } : res);
    });
  });
}
