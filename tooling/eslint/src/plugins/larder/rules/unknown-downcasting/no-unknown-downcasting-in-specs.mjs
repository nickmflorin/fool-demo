import { unknownDowncastingRule } from './factory.mjs';

/**
 * Defines the rule 'larder/no-unknown-downcasting-in-specs': a spec never asserts a value to
 * `unknown`, and never asserts the result of one assertion to another type.
 *
 * A separate id from the production rule lets a workspace grandfather its specs while production
 * code stays at `error`.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoUnknownDowncastingInSpecsRule = unknownDowncastingRule({
  description: 'Forbid asserting a value to `unknown`, and asserting an assertion, in specs.',
  message:
    'An assertion to `unknown`, or one applied to the result of another assertion, skips the ' +
    'compiler check that the two types overlap, so a spec built on it can pass against a value ' +
    'of the wrong shape. Build a typed fixture or narrow the value instead. See ' +
    'docs/wiki/practices/code-quality/typescript/type-coercion.md.',
});
