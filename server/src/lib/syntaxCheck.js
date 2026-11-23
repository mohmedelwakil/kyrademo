/**
 * Kyra — syntax check for merged file contents (AI proposals and hand edits).
 *
 * JavaScript (incl. JSX, ESM or script) and JSON are parsed; other files are
 * reported as unchecked rather than guessed at.
 */
import * as acorn from 'acorn';
import jsx from 'acorn-jsx';

const JsParser = acorn.Parser.extend(jsx());
const JS = new Set(['js', 'jsx', 'mjs', 'cjs']);

/**
 * @param {string} path
 * @param {string} content
 * @returns {{ checked: boolean, ok: boolean, language: string|null, error?: string, line?: number }}
 */
export function checkSyntax(path, content) {
  const ext = String(path).split('.').pop().toLowerCase();
  if (ext === 'json') {
    try {
      JSON.parse(content);
      return { checked: true, ok: true, language: 'json' };
    } catch (err) {
      return { checked: true, ok: false, language: 'json', error: err.message };
    }
  }
  if (!JS.has(ext)) return { checked: false, ok: true, language: null };

  let firstError;
  for (const sourceType of ext === 'cjs' ? ['script'] : ['module', 'script']) {
    try {
      JsParser.parse(content, { ecmaVersion: 'latest', sourceType, allowHashBang: true });
      return { checked: true, ok: true, language: 'javascript' };
    } catch (err) {
      firstError ??= err;
    }
  }
  return { checked: true, ok: false, language: 'javascript', error: firstError.message, line: firstError.loc?.line };
}
