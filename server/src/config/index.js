/**
 * Kyra — Centralized Server Configuration
 * All environment variables and derived config in one place.
 */
export const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 5000,
  jwtSecret: process.env.JWT_SECRET || 'kyra-dev-secret-change-in-production-min-32-chars',
  database: {
    url: process.env.DATABASE_URL || 'file:./prisma/dev.db'
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || ''
  },
  cors: {
    origin: process.env.ALLOWED_ORIGIN || '*'
  }
};

export default config;
