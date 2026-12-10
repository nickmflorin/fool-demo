/**
 * Configures which checks run at each boundary a change crosses, and what each command check that
 * admits a choice of scope runs over, for every checkout of this repository.
 *
 * A machine changes an entry in `checks.config.local.mts` beside its main checkout, never in this
 * file, so the committed defaults stay the ones the repository argues for. Setting `CHECKS=off`
 * turns every check off for one invocation.
 */
import type { CheckConfig } from '@tooling/agents/public-surface-types/check-schedule';

export default {
  checks: {
    cspell: { on: { 'at-commit': 'fix', 'at-stop': 'fix' } },
    eslint: { on: { 'at-commit': 'fix', 'at-stop': 'fix' } },
    'eslint-typed': { on: { 'at-commit': 'fix' } },
    jsdoc: { on: { 'at-commit': 'fix', 'at-stop': 'fix' } },
    prettier: { on: { 'after-edit': 'fix', 'at-commit': 'fix', 'at-stop': 'fix' } },
    'rule-cards': { on: { 'at-commit': 'fix' } },
    'rule-diff': { on: { 'at-commit': 'block', 'at-stop': 'block', 'at-subagent-stop': 'block' } },
    test: { on: {} },
    typecheck: { on: { 'at-push': { posture: 'block', when: 'ready-pull-request' } } },
    validators: { members: { 'docs:structure:check': { on: { 'at-commit': 'block' } } }, on: {} },
  },
  trustLedger: true,
  verification: {
    fanOut: 'ask',
    localVerification: { 'addressing-feedback': 'run', 'fixing-ci': 'run' },
  },
} satisfies CheckConfig;
