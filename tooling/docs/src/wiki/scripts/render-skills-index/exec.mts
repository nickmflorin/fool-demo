/**
 * Generates the committed-skills table of `docs/wiki/reference/ai/skills/index.md` from the
 * frontmatter of each `.claude/skills/*` skill, and formats the page.
 *
 * Arguments:
 * - `--check`: writes nothing, and fails when the committed table lacks a skill on disk, lists one
 *   that is not there, or differs from the frontmatter in any other way.
 *
 * @example
 * yarn docs:skills-index
 *
 * @example
 * yarn docs:skills-index:check
 */
import { main } from './main.mts';

process.exitCode = await main(process.argv.slice(2));
