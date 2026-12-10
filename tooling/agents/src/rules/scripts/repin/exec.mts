/**
 * Sets the Rule-sync marker of the wiki page of each named rule to the digest of the rule's body.
 *
 * Run it only after the page has been read against the rule and reconciled: the marker records that
 * the page was reconciled, so repinning a page nobody read defeats the check.
 *
 * Arguments: one or more rule stems, such as `workflow/subagent-dispatch`.
 *
 * @example
 * yarn rules:repin workflow/subagent-dispatch
 */

import { Repository } from '@tooling/monorepo/model';

import { runRepin } from './command.mts';

process.exitCode = runRepin(Repository.current().root, process.argv.slice(2));
