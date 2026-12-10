/**
 * Checks the override variables in the Claude settings against the registry every hook reads,
 * reporting a registered variable whose value is outside its set as invalid and an unlisted one in
 * the repository's namespace as unrecognized. Without an argument it checks the committed
 * `.claude/settings.json`, that it carries every mode and policy variable at its default, that
 * every hook it registers can run, and that it sets no `worktree.sparsePaths`, so every worktree
 * Claude Code creates is a full checkout; it reports the problems in `.claude/settings.local.json`
 * as well, without failing on them.
 *
 * Claude Code merges `.claude/settings.json` and `.claude/settings.local.json` key by key and
 * treats an `env` value as a bare string, so a wrong posture is a valid setting as far as it can
 * tell; the check is the layer that knows the repository's grammar.
 *
 * Arguments:
 * - `--session`: checks the merged `env` blocks of both files and always exits 0, reporting rather
 *   than throwing; the SessionStart hook in `.claude/settings.json` runs it this way, by path.
 *
 * @example
 * yarn settings:check
 *
 * @example
 * node tooling/agents/src/settings/validation/validate-settings/exec.mts --session
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { Repository } from '@tooling/monorepo/model';

import { validateSettings } from './validate.mts';

const { code, lines } = validateSettings(process.argv.slice(2), Repository.current());
for (const line of lines) {
  stdout.log(line);
}
process.exitCode = code;
