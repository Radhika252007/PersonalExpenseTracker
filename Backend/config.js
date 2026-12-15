import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '.env') });

// Fail fast: a server running with a missing/weak secret is worse than one that won't start.
for (const key of ['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET']) {
  if (!process.env[key] || process.env[key].length < 32) {
    throw new Error(`${key} must be set and at least 32 characters long`);
  }
}
if (process.env.ACCESS_TOKEN_SECRET === process.env.REFRESH_TOKEN_SECRET) {
  throw new Error('ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different');
}

const cfg = {
  port: process.env.PORT || 3000,
  isProd: process.env.NODE_ENV === 'production',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  accessSecret: process.env.ACCESS_TOKEN_SECRET,
  refreshSecret: process.env.REFRESH_TOKEN_SECRET,
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI || '',
  googleRefreshToken: process.env.GOOGLE_REFRESH_TOKEN || '',
  accessTtl: '15m',
  refreshTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
  bcryptRounds: 12,
  issuer: 'finance-tracker',
  audience: 'finance-tracker-api',
  emailFrom: process.env.EMAIL_FROM || '',
};

export default cfg;