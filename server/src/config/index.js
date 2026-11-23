/**
 * Kyra — Centralized Server Configuration
 * Single source of truth for environment-derived settings.
 */
import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

function resolveJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 32 && !secret.startsWith('your-')) return secret;

  if (isProduction) {
    throw new Error('[config] JWT_SECRET must be set to a random string of at least 32 characters in production.');
  }

  // Development only: an ephemeral secret keeps the server bootable,
  // but every restart invalidates existing sessions. Set JWT_SECRET in .env.
  console.warn('[config] JWT_SECRET missing or weak — using an ephemeral development secret. Set JWT_SECRET in server/.env.');
  return crypto.randomBytes(48).toString('hex');
}

function parseOrigins(raw) {
  if (!raw || raw === '*') return isProduction ? false : true;
  return raw.split(',').map((o) => o.trim()).filter(Boolean);
}

function parseList(raw, fallback) {
  if (!raw) return fallback;
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

export const config = {
  env,
  isProduction,
  port: parseInt(process.env.PORT, 10) || 5000,
  jwt: {
    secret: resolveJwtSecret(),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    issuer: 'kyra-api'
  },
  bcryptRounds: Math.max(10, parseInt(process.env.BCRYPT_ROUNDS, 10) || 12),
  database: {
    url: process.env.DATABASE_URL || 'file:./prisma/dev.db'
  },
  publicAppUrl: process.env.PUBLIC_APP_URL || 'http://localhost:5000',
  ai: {
    defaultProvider: process.env.AI_PROVIDER || 'ollama',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
    ollamaModel: process.env.OLLAMA_MODEL || 'llama3.2',
    // Hosts the server may contact for Ollama. Prevents SSRF via client-supplied URLs.
    ollamaAllowedHosts: parseList(process.env.OLLAMA_ALLOWED_HOSTS, ['localhost', '127.0.0.1', '::1', 'ollama', 'host.docker.internal'])
  },
  cors: {
    origin: parseOrigins(process.env.ALLOWED_ORIGIN)
  }
};

export default config;
