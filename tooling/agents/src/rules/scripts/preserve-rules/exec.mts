/**
 * Lists what each named `.rule-library` file lost against its version at a git ref: the fences,
 * inline code spans, numbers and headings it no longer carries, and the words never, not, no, only,
 * except, unless, must and always it now uses fewer times.
 *
 * A loss is reported and never failed, because a shorter rule is meant to drop text and the author
 * explains each loss in the pull request as moved to the wiki page or deliberately removed. The
 * command exits non-zero only for input it cannot act on: no rule named, no `--base`, a ref git
 * cannot resolve, or a rule that exists neither at the ref nor in the working tree.
 *
 * Arguments:
 * - `--base <ref>`: the commit, branch or tag each rule is compared against. Required.
 * - `<rule>`: a rule to compare, as a path from the repository root such as
 *   `.rule-library/code-quality/react/state-modeling.md` or as its stem,
 *   `code-quality/react/state-modeling`. At least one is required.
 * - `--json`: prints one `{ rule, status, losses }` object per rule as a JSON array instead of the
 *   report.
 *
 * @example
 * yarn rules:preserve --base origin/main code-quality/react/state-modeling
 *
 * @example
 * yarn rules:preserve --base origin/main code-quality/react/state-modeling workflow/discovery
 *
 * @example
 * yarn rules:preserve --base origin/main --json code-quality/react/state-modeling
 */

import { Repository } from '@tooling/monorepo/model';

import { rulesPreserveExitCode } from './command.mts';

process.exitCode = rulesPreserveExitCode(process.argv.slice(2), Repository.current().root);
