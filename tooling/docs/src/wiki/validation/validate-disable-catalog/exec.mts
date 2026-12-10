/**
 * Checks that the three prose copies of `code-quality/guardrails/eslint` list exactly the rules
 * `@tooling/eslint/disable-catalog` exports, per category, so an entry added to either side alone
 * fails CI rather than drifting.
 *
 * Each copy renders the catalog inside a `<!-- disable-catalog:begin -->` region, and a copy with
 * no region, or a region with no list it can read, fails rather than being skipped.
 *
 * @example
 * yarn workspace @tooling/docs disable-catalog:check
 */
import { main } from './main.mts';

main();
