/**
 * Kyra — Express Application Setup
 * Security middleware, routes, static file serving, central error handling.
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { config } from './config/index.js';
import apiRoutes from './routes/index.js';
import { errorHandler } from './lib/http.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// ── Middleware ──────────────────────────────────────────────
app.use(
  helmet({
    // CSP is deferred until the Phase 6 asset audit (external avatars, inline motion styles).
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);
app.use(cors({ origin: config.cors.origin }));
// Workspace ingestion sends file contents; keep a bounded limit.
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// ── Health Check (public) ────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Kyra API',
    version: '1.1.0',
    timestamp: new Date().toISOString()
  });
});

// ── API Routes ──────────────────────────────────────────────
app.use('/api', apiRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found' }));

// ── Serve Static Frontend (Production) ───────────────────────
const clientDistPath = path.join(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// ── Global Error Handler ──────────────────────────────────────
app.use(errorHandler(config.isProduction));

export default app;
