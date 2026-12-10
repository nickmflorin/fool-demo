import { isScriptPath } from '@tooling/monorepo/config/extensions';

import type { ProofInput } from './types.mts';

import { ScriptEquivalence } from './equivalence.mts';

export { isStringChain, sourceFileOf, stringsProof } from './equivalence.mts';
export { isScriptPath } from '@tooling/monorepo/config/extensions';

const SyntaxEquivalence = new ScriptEquivalence({
  allow: ['comments', 'lineBreaks', 'stringChains', 'stringText'],
});

/**
 * Resolves where the rewritten script's syntax tree first differs from the original, or null where
 * the two match or the path is not a script.
 *
 * The comparison ignores comments and the text of string literals, compares JSX text by the value
 * it renders, collapses consecutive string operands of one `+` expression into one token except
 * where a regrouping moves a coercion, and drops a comma before a closer, because a rewrite may add
 * or remove a trailing comma.
 */
export const syntaxProof = ({ afterText, beforeText, path }: ProofInput): null | string =>
  isScriptPath(path) ? SyntaxEquivalence.differenceOf(beforeText, afterText, path) : null;
