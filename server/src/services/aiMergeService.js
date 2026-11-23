/**
 * Kyra — AI merge proposals (human-in-the-loop).
 *
 * For one conflicting file, ask the model for a version that keeps both sides'
 * intent. The proposal is returned for review and never written: an admin
 * accepts or edits it in the merge review, and merge() re-checks its syntax.
 * Files that look like they contain secrets are never sent to the model.
 */
import { conflictFor } from './branchService.js';
import { callModel } from './aiService.js';
import { redactSecrets } from '../lib/redact.js';
import { checkSyntax } from '../lib/syntaxCheck.js';
import { HttpError, notFound } from '../lib/http.js';

const SYSTEM =
  'You resolve git merge conflicts. Combine the two versions of the file so that both sets of changes are kept. ' +
  'Reply with the complete merged file only: no explanation, no markdown fences.';

/** Models often wrap code in fences despite instructions. */
function stripFences(text) {
  const m = text.trim().match(/^```[\w-]*\n([\s\S]*?)\n```$/);
  return (m ? m[1] : text.trim()) + '\n';
}

export async function propose(branchId, path, aiConfig) {
  const { branch, trunk, conflict } = await conflictFor(branchId, path);
  if (!conflict) throw notFound(`${path} is not in conflict for this merge`);

  const sides = [conflict.mainContent ?? '', conflict.branchContent ?? ''];
  const secretKinds = sides.flatMap((s) => redactSecrets(s).kinds);
  if (secretKinds.length) {
    throw new HttpError(
      422,
      `${path} appears to contain secrets (${[...new Set(secretKinds)].join(', ')}), so it was not sent to the AI. Choose a version by hand.`
    );
  }

  const prompt = [
    `File: ${path}`,
    `--- Version on ${trunk.name} ---`,
    sides[0],
    `--- Version on ${branch.name} ---`,
    sides[1],
    '--- End ---'
  ].join('\n');
  const content = stripFences(await callModel({ system: SYSTEM, prompt, ...aiConfig }));

  return { path, content, syntax: checkSyntax(path, content), aiGenerated: true };
}
