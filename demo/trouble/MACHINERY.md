# The Machinery Around a Write

What the repository does to code an agent writes, stage by stage, in the order a write meets them.
The stage names are the `stage` values of the dashboard's code-generation events
(`control-contract.md`, "Code generation"). The schedule of checks is `checks.config.mts` at the
root; no `checks.config.local.mts` exists on the demo machine, so the committed postures hold.

```text
write-gate ─▶ after-write ─▶ (more writes) ─▶ stop ─▶ commit ─▶ push ─▶ ci
 PreToolUse    PostToolUse                    Stop    pre-commit pre-push demo/ci
```

## How the hooks are wired

- `.claude/settings.json` registers each event's hooks as one command,
  `node tooling/agents/src/hooks/dispatcher.mts <hook> <hook> ...`. Claude Code runs separate
  commands for one event in parallel, but the dispatcher runs its own list **in order**
  (`tooling/agents/src/hooks/dispatched-hook.mts`, `dispatchHooks`).
- Each hook goes through `runHook` (`tooling/agents/src/hooks/run-hook.mts`), which, after the hook
  answers, hands the answer to the module `CLAUDE_HOOK_RUN_OBSERVER` names
  (`demo/recorder/activity-log/tap.mts`). The trouble injector and the code-event recorder ride this
  seam, so the demo adds no hook registration and nothing under `tooling/` imports `demo/`.
- The PostToolUse `Edit|Write|MultiEdit` list is
  `record-touched-checkout parity-sync-reminder repeated-edit-nudge check-runner:after-edit`. The
  injector acts in the observer call after `record-touched-checkout`, which is before
  `check-runner:after-edit` runs Prettier.
- `demo/hooks/activity-log/exec.mts` is registered directly on seven events and sees every tool
  call's payload, including a `git commit`'s output. The recorder reads the commit and push stages
  from it.

## The stages

| Stage         | When                                           | What runs                                                                                                                                                                                                                                                                                                                              | Fixes itself                                                                                | Reports                                                                                                                     | Refuses                                                                                             | Where                                                                                                                                                                                 |
| ------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `write-gate`  | PreToolUse on `Edit`, `Write`, `MultiEdit`     | The write gate: every rule governing the file that the agent has not read (or been carded)                                                                                                                                                                                                                                             | Nothing                                                                                     | The rules to read, with their requirement cards                                                                             | The write, until the agent reads the held rules (`permissionDecision: deny`)                        | `tooling/agents/src/rules/hooks/write-scope-reminder/hook.mts`, beside `rule-reminder`, `protect-generated-trees`, `worktree-isolation`, `change-scope:pre-edit` in the same dispatch |
| `after-write` | PostToolUse on the same tools                  | `check-runner:after-edit` over the one file written: Prettier (`fix`)                                                                                                                                                                                                                                                                  | Prettier rewrites the file                                                                  | `check-runner rewrote 1 file(s): prettier: <path>` as `additionalContext`                                                   | Nothing (no other cell is on after an edit)                                                         | `tooling/agents/src/checks/hooks/check-runner/hook.mts` (`afterEditOutput`), `families/prettier.mts`                                                                                  |
| `stop`        | Stop (and SubagentStop for a subagent's files) | `check-runner:at-stop` over every file the session wrote that differs from `HEAD`: Prettier, ESLint (type-free config), CSpell, the JSDoc shape check (all `fix`), and rule-diff (`block`, a model judging the diff against the rules)                                                                                                 | Prettier formats, ESLint applies every fixer (`prefer-const`, the sorters, import grouping) | Each finding as `<path>:<line>:<col> <message> (<rule>)`, CSpell's `Unknown word (<word>)`, JSDoc's `<path>:<line> <shape>` | Holds the turn (`decision: block`) on any finding left, so the agent must fix it before it can stop | `check-runner/hook.mts` (`atStopOutput`), `output.mts`, `families/eslint.mts`, `cspell.mts`, `jsdoc.mts`, `rule-diff/`                                                                |
| `commit`      | `git commit`                                   | `.husky/pre-commit` runs `tooling/agents/src/checks/scripts/run-checks/exec.mts at-commit` over the staged files: Prettier, ESLint **typed** (adds `no-unsafe-*`, `no-unnecessary-condition`), CSpell, JSDoc (all `fix`), rule-cards (`fix`), rule-diff and `docs:structure:check` (`block`); then `.husky/commit-msg` runs commitlint | Fixers rewrite and re-stage the files                                                       | Same finding lines, then `check-runner (at-commit) refuses the commit on N finding(s)`                                      | The commit (exit 1) on any finding left                                                             | `run-checks/verdict.mts` (`composeGitVerdict`), `run-checks/file-checks.mts`                                                                                                          |
| `push`        | `git push`                                     | `.husky/pre-push`: the LFS guard, then `run-checks/exec.mts at-push`: the typecheck (`block`, only for a pull request open for review; skipped for a draft or a branch with none)                                                                                                                                                      | Nothing                                                                                     | Type errors                                                                                                                 | The push, on a type error of a ready pull request                                                   | `.husky/pre-push`, `run-checks/verdict.mts`                                                                                                                                           |
| `ci`          | Each new head of a pull request into `main`    | `demo/ci` (the simulated CI) runs the jobs of `.github/workflows/ci.yml` for real in a throwaway worktree: Prettier, CSpell, ESLint, the typecheck, vitest                                                                                                                                                                             | Nothing                                                                                     | `checks` and `ci-success` commit statuses whose description names the failing test or lint rule                             | The merge gate (`ci-success` required)                                                              | `demo/ci/runner.mts`, `.github/workflows/ci.yml`                                                                                                                                      |

### What each defect kind meets first

- **A formatting slip**: after-write, Prettier rewrites it at once.
- **An autofixable lint finding** (`prefer-const`, an unsorted import or object key): nothing until
  stop (or a commit made mid-turn), where ESLint fixes it silently. The check-runner lists only that
  it rewrote the file, never which rule it fixed.
- **A lint finding with no fixer** (`no-unused-vars`, `no-explicit-any`, `eqeqeq`): stop holds the
  turn on it, or a mid-turn commit is refused on it; the agent edits it away.
- **A floating promise** (`no-floating-promises`) and the other typed rules (`no-unsafe-*`,
  `no-unnecessary-condition`): Stop's type-free ESLint misses them, so the commit's typed ESLint is
  the first to refuse them.
- **A misspelling**: CSpell at stop or commit; the agent fixes it.
- **A JSDoc block with the wrong opener**: the JSDoc check at stop or commit; the agent fixes it.
- **A type error**: no session stage runs the typecheck (push runs it only for a pull request open
  for review), so it reaches CI. `trouble plant` and `ci plant` put these in a branch for `demo/ci`
  to fail.
- **A failing assertion**: no local stage runs the tests (`test` has no cell on), so it reaches CI.
- **A write to a file whose rules are unread**: the write gate holds it. This happens on its own on
  an agent's first write to each governed file, so the injector leaves it to the real run.
- **A missing return type**: no enabled rule flags it in this repository, so it is not catalogued.

## What the recorder can see

- **Write gate**: the gate's denial, through the observer (`code.written` with `stage: 'held'`, a
  `check.run` at `write-gate`).
- **after-write and stop**: the check-runner's answer text, through the observer: each finding line
  becomes `finding.raised`; a later pass that no longer reports it makes it `finding.fixed` by the
  agent. A Prettier or ESLint rewrite never names what it fixed, so `finding.fixed` by `formatter`
  or `autofix` is recorded only for defects the injector planted, whose text it can look for after
  the pass.
- **commit and push**: the Bash tool's output for `git commit` and `git push`, through the
  activity-log hook.
- **ci**: `demo/ci` emits its own `check.run` lines.
