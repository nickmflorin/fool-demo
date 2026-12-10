import { FileWrite } from '@tooling/lib/claude-hooks';

import type { RuleScope } from '../../../config/rules.mts';
import type { ScriptTexts } from '../../../source/edit-kinds.mts';

import { NamesProse } from '../../../config/rules.mts';
import { isProseScannedPath, SourceEdit } from '../../../source/edit-kinds.mts';
import { topLevelDeclarationsOf } from '../../../source/statements.mts';

import { ruleScopesOf } from './edit-scopes.mts';

/**
 * Reports whether a list of rule scopes names comments and JSDoc blocks alone.
 */
export const isProseOnly = (scopes: readonly RuleScope[]): boolean =>
  scopes.length > 0 && scopes.every(scope => NamesProse[scope]);

/**
 * Reports whether a write leaves a script with more top-level declarations than it had.
 */
export const addsDeclaration = (texts: ScriptTexts, repoPath: string): boolean =>
  topLevelDeclarationsOf(texts.after, repoPath).length >
  topLevelDeclarationsOf(texts.before, repoPath).length;

/**
 * Reports whether a write to a script or a stylesheet leaves its comments and JSDoc blocks as they
 * were, none added, removed or reworded, which never holds for a file of any other kind.
 */
export const changesNoProse = (texts: ScriptTexts, repoPath: string): boolean =>
  isProseScannedPath(repoPath) &&
  !SourceEdit.addsProse(repoPath, texts) &&
  !SourceEdit.addsProse(repoPath, { after: texts.before, before: texts.after });

interface WrittenFile {
  readonly repoPath: string;
  readonly text: string;
}

/**
 * Reports whether a write already made changed only prose, and only mildly.
 *
 * The text before the write is gone by the time the recorder runs, so any ambiguity in rebuilding
 * it, a `content` write included, counts as not mild and the write is recorded. A caller that has
 * already rebuilt that text passes it in, so the recorder rebuilds it once per write rather than
 * once per check.
 *
 * @param {unknown} input The tool input of the write.
 * @param {WrittenFile} written The file as written, and its path in the checkout.
 * @param {string | null} [before]
 *   The file before the write, rebuilt from the edits when omitted, or null where the caller could
 *   not rebuild it, in which case it is not rebuilt again.
 *
 * @returns {boolean} True where the write changed only prose, and only mildly.
 */
export const isMildProseOnlyWrite = (
  input: unknown,
  { repoPath, text }: WrittenFile,
  before: null | string = new FileWrite(input).textBefore(text) ?? null,
): boolean => {
  const scopes = before === null ? null : ruleScopesOf(SourceEdit.of(input, { before }));
  return (
    before !== null &&
    scopes !== null &&
    isProseOnly(scopes) &&
    SourceEdit.isMildProseEdit(repoPath, { after: text, before })
  );
};
