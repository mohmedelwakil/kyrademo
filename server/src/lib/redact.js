/**
 * Kyra — secret redaction for anything sent to an AI provider.
 *
 * Prompts can carry task descriptions, chat messages and file contents, any of
 * which may hold a pasted key. Every prompt passes through redactSecrets()
 * before it leaves the server; the provider sees `[REDACTED:<kind>]` instead.
 */

const RULES = [
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g],
  ['aws-key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/g],
  ['google-key', /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ['slack-token', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g],
  ['stripe-key', /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g],
  ['api-key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}\b/g],
  ['jwt', /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g]
];

// user:password@host in connection strings — keep the user and host, drop the password.
const URL_PASSWORD = /\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)([^\s@/]+)(@)/gi;

// SECRET=..., "password": "...", apiKey = '...' — the value goes, the name stays.
const ASSIGNMENT =
  /\b([A-Za-z0-9_]*(?:secret|password|passwd|token|api_?key|private_?key|access_?key|client_?secret)[A-Za-z0-9_]*["']?\s*[:=]\s*)(["'`]?)([^\s"'`,;)]{6,})\2/gi;

/**
 * @param {string} text
 * @returns {{ text: string, count: number, kinds: string[] }}
 */
export function redactSecrets(text) {
  if (typeof text !== 'string' || !text) return { text: text ?? '', count: 0, kinds: [] };
  let count = 0;
  const kinds = new Set();
  const hit = (kind) => {
    count++;
    kinds.add(kind);
    return `[REDACTED:${kind}]`;
  };

  let out = text;
  for (const [kind, re] of RULES) out = out.replace(re, () => hit(kind));
  out = out.replace(URL_PASSWORD, (_, head, _pw, at) => head + hit('password') + at);
  out = out.replace(ASSIGNMENT, (whole, head, quote, value) =>
    // Already masked by a rule above, or a reference to an env var rather than a literal.
    value.startsWith('[REDACTED') || /^(process\.env|import\.meta\.env|os\.environ)/.test(value)
      ? whole
      : head + quote + hit('secret') + quote
  );
  return { text: out, count, kinds: [...kinds] };
}

/** Prompt-ready string: redacted text only. */
export const redact = (text) => redactSecrets(text).text;
