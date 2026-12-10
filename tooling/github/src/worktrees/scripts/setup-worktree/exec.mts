/**
 * Seeds a linked git worktree with the gitignored artifacts the primary checkout already holds, so
 * it skips a from-scratch setup. Those are `node_modules` and the install state yarn reconciles it
 * against, the libraries' `dist/`, local `.env*` files, the local permission allowlist and the
 * local corpus.
 *
 * A fresh `yarn install` still writes the whole tree file by file: `nmMode: hardlinks-global` links
 * each file to one store in yarn's global folder rather than copying it, but a checkout on another
 * volume from that folder gets copies, because a hardlink cannot cross volumes. Yarn also
 * recomputes from scratch when `node_modules` arrives without `.yarn/install-state.gz`.
 *
 * The local corpus is `CLAUDE.local.md`, every local file under `.claude/` and the local Copilot
 * mirrors under `.github/instructions/`. Each is linked to the primary's copy, apart from the local
 * rules under `.rule-library/` and `.claude/rules/`, which are copied because Claude Code
 * loads a rule only where its link resolves inside the project, and the mirrors, which are copied
 * because `yarn rules:build` in the worktree rewrites them and would write through a link into the
 * primary.
 *
 * Arguments:
 * - `--install`: also runs `yarn install` over the seeded tree, which holds what the primary last
 *   installed rather than what the worktree's branch declares, putting the Node `.nvmrc` pins first
 *   on the install's `PATH` where the running Node sits below the floor.
 * - `--hook`: reads a Claude Code hook payload from stdin and seeds the worktree its `cwd` names,
 *   or the worktree of the subagent its `agent_id` names, where that worktree has no `node_modules`
 *   yet, and otherwise brings its local corpus level with the primary's, reporting what it did and
 *   what it kept as the hook's context and nothing where nothing changed. Claude Code creates its
 *   worktrees without a checkout, so `post-checkout` never seeds them, and `SessionStart`,
 *   `PostToolUse` on `EnterWorktree` and `SubagentStart` run it instead, so the refresh runs at
 *   every subagent launch as well as at every session start.
 * - `--sync-local`: seeds nothing else, and brings the worktree's local corpus level with the
 *   primary's instead: refreshes the copied local rules that differ, adds what is new, removes what
 *   the primary no longer holds, and exits non-zero where it fails. A copy edited in the worktree
 *   since it was seeded, or written there and never seeded, is kept and reported rather than
 *   replaced or removed, because the worktree's copy is the only one and nothing could restore it.
 *
 * @example
 * yarn install
 *
 * @example
 * yarn workspace @tooling/github worktree:seed
 *
 * @example
 * node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts
 *
 * @example
 * node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --install
 *
 * @example
 * node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --hook < payload.json
 *
 * @example
 * node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --sync-local
 */
import { main } from './main.mts';

await main(process.argv.slice(2));
