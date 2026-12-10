import { unknownDowncastingRule } from './factory.mjs';

/**
 * Defines the rule 'larder/no-unknown-downcasting': production code never asserts a value to
 * `unknown`, and never asserts the result of one assertion to another type.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoUnknownDowncastingRule = unknownDowncastingRule({
  description:
    'Forbid asserting a value to `unknown`, and asserting an assertion, in production code.',
  message:
    'An assertion to `unknown`, or one applied to the result of another assertion, skips the ' +
    'compiler check that the two types overlap, so narrow the value with a type guard or a ' +
    'schema parse instead. See docs/wiki/practices/code-quality/typescript/type-coercion.md.',
});
