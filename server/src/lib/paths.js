/**
 * Kyra — Repository path normalization & traversal protection.
 * All stored file paths are POSIX, relative, and free of "." / ".." segments.
 */
import { badRequest } from './http.js';

const MAX_PATH_LENGTH = 1024;
// Control chars and characters invalid on common filesystems
// eslint-disable-next-line no-control-regex
const FORBIDDEN_CHARS = /[\u0000-\u001f<>:"|?*]/;

/**
 * @param {unknown} input
 * @returns {string} normalized POSIX relative path
 * @throws {HttpError} 400 when the path is empty, absolute-escaping, or contains traversal
 */
export function sanitizeRepoPath(input) {
  if (typeof input !== 'string') throw badRequest('File path must be a string');
  let p = input.replace(/\\/g, '/').trim();
  // Strip Windows drive prefixes ("C:/") and leading slashes — paths are always repo-relative
  p = p.replace(/^[a-zA-Z]:\//, '').replace(/^\/+/, '');

  const segments = [];
  for (const seg of p.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') throw badRequest(`Path traversal is not allowed: "${input}"`);
    if (FORBIDDEN_CHARS.test(seg)) throw badRequest(`Path contains invalid characters: "${input}"`);
    segments.push(seg);
  }

  const normalized = segments.join('/');
  if (!normalized) throw badRequest('File path is empty');
  if (normalized.length > MAX_PATH_LENGTH) throw badRequest('File path is too long');
  return normalized;
}

export function basename(posixPath) {
  return posixPath.split('/').pop();
}

export function dirname(posixPath) {
  const idx = posixPath.lastIndexOf('/');
  return idx === -1 ? '' : posixPath.slice(0, idx);
}
