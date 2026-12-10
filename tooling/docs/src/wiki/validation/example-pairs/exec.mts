/**
 * Checks every rule in the library and every practice page in the wiki, and fails on a code example
 * ruled in (`Correct`, `Preferred`, `Justified`, `Better` or `Best`) that no `Disallowed` example
 * answers beside it, and on a verdict labelled with a word outside the set, such as `Good` or
 * `Bad`.
 *
 * No page is exempt from the pairing or from the label set. A local library rule is held to the
 * same checks, and what it fails is reported without failing the run.
 *
 * @example
 * yarn docs:examples:check
 *
 * @example
 * yarn workspace @tooling/docs docs:examples:check
 */
import { main } from './main.mts';

main();
