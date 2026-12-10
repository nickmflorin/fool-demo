import { ReviewCorpusKind } from '@tooling/monorepo/config/rules';

/**
 * Defines the corpus kinds the tests reader is bundled for, in the order the reminder prints their
 * commands, each with the flags of its bundle command.
 */
export const TestsReaderCalls = Object.freeze([
  Object.freeze({ corpus: ReviewCorpusKind.Rules, flags: '--reader tests' }),
  Object.freeze({ corpus: ReviewCorpusKind.Focus, flags: '--focus --reader tests' }),
] as const);
