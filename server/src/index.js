/**
 * Kyra — Server Entry Point
 * HTTP server + authenticated Socket.io.
 */
import http from 'http';
import { config } from './config/index.js';
import app from './app.js';
import { createSocketServer } from './socket/index.js';

const server = http.createServer(app);
const io = createSocketServer(server, { corsOrigin: config.cors.origin });

// Route handlers broadcast through req.app.get('io') after RBAC checks pass.
app.set('io', io);

server.listen(config.port, () => {
  console.log(`\n🚀 Kyra API running on http://localhost:${config.port}`);
  console.log(`   Environment: ${config.env}\n`);
});

export { server, io };
