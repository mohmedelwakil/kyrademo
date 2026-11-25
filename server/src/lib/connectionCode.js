/**
 * Kyra — VS Code extension connection codes.
 *
 * Format: KYRA-XXXX-XXXX, eight symbols from a 32-character alphabet that drops
 * the look-alikes 0/O and 1/I, so a code read off a screen is typed correctly.
 * 32 symbols = 5 bits each, so a code carries 40 bits of randomness from the
 * OS CSPRNG. A code is not a credential on its own: the extension must also
 * present a signed-in project member's JWT (see services/extensionService.js).
 *
 * The SQL backfill in prisma/migrations/20261126000000_extension_connection
 * uses the same alphabet.
 */
import crypto from 'crypto';

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_PATTERN = /^KYRA-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

/** A fresh random code. Uniqueness is enforced by the database (see withUniqueCode). */
export function generateConnectionCode() {
  // 32 divides 256 exactly, so `byte % 32` is unbiased.
  const bytes = crypto.randomBytes(8);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `KYRA-${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

/** Trim, uppercase and re-insert dashes, so "kyra 76gz cw5g" from a paste still matches. */
export function normalizeConnectionCode(input) {
  const raw = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = raw.startsWith('KYRA') ? raw.slice(4) : raw;
  if (body.length !== 8) return null;
  const code = `KYRA-${body.slice(0, 4)}-${body.slice(4)}`;
  return CODE_PATTERN.test(code) ? code : null;
}

const isCodeCollision = (err) =>
  err?.code === 'P2002' && String(err?.meta?.target ?? '').includes('connectionCode');

/**
 * Run a write that stores a new code, retrying with another code on the (very
 * unlikely) unique-constraint collision.
 * @template T
 * @param {(code: string) => Promise<T>} write
 * @returns {Promise<T>}
 */
export async function withUniqueCode(write, attempts = 5) {
  for (let i = 1; ; i++) {
    try {
      return await write(generateConnectionCode());
    } catch (err) {
      if (!isCodeCollision(err) || i >= attempts) throw err;
    }
  }
}
