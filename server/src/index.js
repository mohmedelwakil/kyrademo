/**
 * Kyra — Server Entry Point
 * HTTP server + Socket.io initialization.
 */
import http from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import app from './app.js';
import { config } from './config/index.js';

dotenv.config();

const server = http.createServer(app);

// ── Socket.io Real-Time ──────────────────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: config.cors.origin,
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Attach io instance so route handlers can broadcast events
app.set('io', io);

io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  socket.on('join:project', (projectId) => {
    socket.join(`project:${projectId}`);
    console.log(`[Socket] ${socket.id} joined project:${projectId}`);
  });

  socket.on('leave:project', (projectId) => {
    socket.leave(`project:${projectId}`);
  });

  socket.on('disconnect', () => {
    console.log(`[Socket] Client disconnected: ${socket.id}`);
  });
});

// ── Start Listening ──────────────────────────────────────────────────────────
server.listen(config.port, () => {
  console.log(`\n🚀 Kyra API running on http://localhost:${config.port}`);
  console.log(`   Environment: ${config.env}`);
  console.log(`   Database:    ${config.database.url}\n`);
});
