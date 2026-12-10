import type { RebaseScopeVerdict } from '@tooling/monorepo/model';

import { RebaseScopeDecision } from './constants.mts';

const decisionOf = ({ verify }: RebaseScopeVerdict): RebaseScopeDecision =>
  verify ? RebaseScopeDecision.Verify : RebaseScopeDecision.Skip;

/**
 * Renders a scope verdict as its decision, `verify` or `skip`, on the first line, then the reason
 * and the paths the base changed that the pull request reaches, then the count of unresolved
 * imports and each one.
 */
export const renderRebaseScopeText = (verdict: RebaseScopeVerdict): string =>
  [
    decisionOf(verdict),
    `reason: ${verdict.reason}`,
    `base diff: ${verdict.baseDiffCount} file(s)`,
    `intersection: ${verdict.intersection.length} file(s)`,
    ...verdict.intersection.map(path => `  ${path}`),
    `unresolved: ${verdict.unresolved.length} import(s)`,
    ...verdict.unresolved.map(entry => `  ${entry}`),
  ].join('\n');

/**
 * Renders a scope verdict as its JSON.
 */
export const renderRebaseScopeJson = (verdict: RebaseScopeVerdict): string =>
  JSON.stringify(verdict, null, 2);
