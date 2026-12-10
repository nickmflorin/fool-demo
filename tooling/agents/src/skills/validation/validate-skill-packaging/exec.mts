/**
 * Checks the packaging of every committed skill under `.claude/skills/`, so a skill that would fail
 * to load, or a vendored skill whose upstream pin has been lost, fails CI instead of degrading at
 * runtime. Every local skill, a `.local`-suffixed directory, is held to the same invariants and
 * reported without failing the run.
 *
 * The invariants the check holds, numbered as the suite labels them:
 *
 * 1. Every tracked skill directory carries a `SKILL.md`.
 * 2. The `SKILL.md` opens with frontmatter declaring a non-empty `name` matching the directory, and
 *    a non-empty `description`.
 * 3. The description, collapsed to one line, stays at or under 1,024 characters, a margin under the
 *    1,536-character listing budget Claude Code allots each skill.
 * 4. A `metadata.json` declares an `upstream` with a non-empty `repository` and `path`, a 40-hex
 *    `pinnedCommit` and a `YYYY-MM-DD` `verified` date.
 * 5. The top level of `.claude/skills/` holds only skill directories.
 * 6. An unreadable `SKILL.md`, a missing frontmatter block or an unparseable `metadata.json` is an
 *    error, never a silent skip.
 * 7. No markdown a skill carries states a publishing command (`gh pr review`, `gh pr merge`,
 *    `--approve`, a bare `APPROVE`) with no prohibition or gate near it, vendored skills included:
 *    a skill is prose an agent acts on, so an ungated publishing command is an instruction to
 *    publish.
 *
 * @example
 * yarn workspace @tooling/agents skills:packaging:check
 */
import { runValidator } from '@tooling/lib/validator';
import { Repository } from '@tooling/monorepo/model';

import { listLocalSkillFiles, validate } from './validate.mts';

process.exitCode = runValidator({
  errors: validate(Repository.current()),
  localFindings: validate(Repository.current(), listLocalSkillFiles(Repository.current())),
  success: 'every committed skill is packaged correctly',
  summary: count => `${count} skill packaging error(s). Repair the skills tree.`,
});
