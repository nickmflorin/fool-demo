import { ScriptEquivalence } from '../../../../sweeps/index.mts';

const RewriteEquivalence = new ScriptEquivalence({
  allow: ['commas', 'comments', 'jsxText', 'lineBreaks', 'parentheses', 'stringChains'],
  label: 'syntax',
});

/**
 * Defines a file's text before and after a rewrite.
 */
export interface ProofInput {
  readonly after: string;
  readonly before: string;
  readonly path: string;
}

/**
 * Proves a rewrite changed nothing but how the file's strings are cut, returning null where the
 * string text matches and the syntax matches apart from parentheses, the `+` joining string
 * operands and commas, and otherwise a description of the first difference.
 *
 * A string operand that follows a non-string operand still counts: a rewrite that moves template
 * substitutions into or out of that first string operand is a difference.
 */
export const rewriteProofOf = ({ after, before, path }: ProofInput): null | string =>
  RewriteEquivalence.differenceOf(before, after, path);
