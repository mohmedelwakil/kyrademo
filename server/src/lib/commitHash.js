/**
 * Kyra — content-addressed commit hashes.
 *
 * A commit's identity is derived from what it actually contains: its position in
 * history (parent), the branch, the author, the message, the timestamp and the
 * exact set of file changes. The same inputs always produce the same digest, and
 * changing any one of them produces a different one — so a hash is a fingerprint
 * of the change rather than a random label.
 *
 * Hashes are IMMUTABLE. Existing commits (including the 7-character hashes
 * created before Phase 2) are never recomputed or rewritten.
 */
import crypto from 'crypto';

/** Characters of the digest used by default. 10 hex chars = 40 bits. */
const DEFAULT_LENGTH = 10;
const MAX_LENGTH = 64;

/**
 * Canonical, stable serialization of what a commit contains.
 * Key order is fixed here, and files are sorted, so the digest never depends on
 * object key order or the order files arrived in the request.
 */
function canonicalPayload({ projectId, branchName, parentHash, mergeParentHash, message, authorId, timestamp, files }) {
  const normalizedFiles = (files || [])
    .map((f) => ({ path: f.path, action: f.action, size: Number(f.size) || 0 }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  return JSON.stringify({
    v: 1,
    projectId,
    branch: branchName,
    parent: parentHash || null,
    // Only merge commits carry this key, so every other commit's digest is unchanged.
    ...(mergeParentHash ? { merge: mergeParentHash } : {}),
    author: authorId || null,
    message,
    timestamp: new Date(timestamp).toISOString(),
    files: normalizedFiles
  });
}

/** Full 64-character SHA-256 digest of a commit's content. */
export function fullCommitDigest(input) {
  return crypto.createHash('sha256').update(canonicalPayload(input), 'utf8').digest('hex');
}

/**
 * Shortest unique hash for a commit, starting at 10 characters.
 *
 * Two different commits can only share a prefix by accident; when that happens
 * the prefix is extended rather than the commit being given a random hash, so
 * the digest still describes its content. Identical content committed twice in
 * the same millisecond is the one case that genuinely collides — the timestamp
 * is part of the payload, so in practice this loop almost never runs twice.
 *
 * @param {object} input commit content (see canonicalPayload)
 * @param {(hash: string) => Promise<boolean>} exists returns true if a hash is taken
 * @returns {Promise<string>}
 */
export async function generateCommitHash(input, exists) {
  const digest = fullCommitDigest(input);
  for (let length = DEFAULT_LENGTH; length <= MAX_LENGTH; length += 2) {
    const candidate = digest.slice(0, length);
    if (!(await exists(candidate))) return candidate;
  }
  throw new Error('Could not derive a unique commit hash');
}
