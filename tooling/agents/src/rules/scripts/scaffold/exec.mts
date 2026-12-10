/**
 * Scaffolds every face of a new rule in one step, or reports the rule-parity findings grouped by
 * stem. The faces are the library file, the index symlink where it attaches on read, the pinned
 * wiki page and the Copilot mirror.
 *
 * The files `add` writes are stubs to be authored; what it guarantees is that their structure
 * passes `yarn rules:check` unmodified, so a mirrored rule set cannot start life divergent.
 *
 * Arguments:
 * - `add <stem>`: scaffolds the rule at that hyphen-case stem, refusing when any face exists.
 * - `--description <text>`: the description the rule's frontmatter declares; required by `add`.
 * - `--glob <glob>`: a path the rule attaches on; required at least once by `add`, repeatable.
 * - `--exclude <glob>`: a path the rule skips even where `--glob` matches it; repeatable.
 * - `--operations <list>`: the comma-joined operations the rule loads on, drawn from `read`,
 *   `write` and `create`, or `''` for none; required by `add` outside the lens directory, where a
 *   lens loads on none. A rule without `read` gets no index symlink.
 * - `--review <list>`: the comma-joined reviews that apply the rule, drawn from `claude` and
 *   `copilot`, or `''` for none; required by `add`.
 * - `--classification <list>`: the comma-joined registry nodes the rule is tagged with, such as
 *   `architecture.modules`; required by `add`.
 * - `--only claude`: fences the whole body for Claude alone, so no mirror is generated.
 * - `audit`: prints the rule-parity findings grouped by stem.
 *
 * @example
 * yarn rules:scaffold add code-quality/example --description 'What it governs' --glob 'docs/**' \
 *   --operations read,write --review claude --classification architecture.modules
 *
 * @example
 * yarn rules:scaffold add workflow/example --description 'A rule' --glob '**' --operations write \
 *   --review claude,copilot --classification architecture.modules
 *
 * @example
 * yarn rules:scaffold add workflow/example --description 'A rule' --glob '**' --operations read \
 *   --review '' --classification architecture.modules --only claude
 *
 * @example
 * yarn rules:scaffold add workflow/example --description 'A rule' --glob 'docs/**' \
 *   --exclude 'docs/archive/**' --operations write --review claude \
 *   --classification architecture.modules
 *
 * @example
 * yarn rules:scaffold audit
 */

import { Repository } from '@tooling/monorepo/model';

import { run } from './run.mts';

process.exitCode = await run(process.argv.slice(2), Repository.current().root);
