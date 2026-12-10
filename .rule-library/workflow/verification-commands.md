---
description: 'Which checks to run, when, and which never to run unprompted'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/verification-commands.md -->

# Verification Commands

<!-- illustrative-paths: packages/agents/pricebook packages/e2e packages/importers -->

This page sets which checks run on whose initiative.

## Never Run on Your Own Initiative

- **Do not run the compiler, the linter, a test suite or CSpell unless the developer asks for it**,
  whether the run would happen after a single edit, as a check before reporting, or as a final pass.

A checker is never run unprompted by any route, including each one that the following list names:

- **TypeScript**: `yarn typecheck`, `yarn workspace <name> typecheck` or any direct invocation of
  `tsc`
- **ESLint**: `yarn lint`, `yarn workspace <name> lint`, `eslint` or `eslint --fix`
- **Tests**: `yarn test`, `yarn test:cov`, a workspace-scoped run, or a run narrowed to one suite or
  one file
- **CSpell**: `yarn exec cspell lint` at any scope, or `yarn dictionary:check`

- **The suites outside the yarn toolchain count too**: the Python suites in
  `packages/agents/pricebook` and `packages/importers`, and the Playwright specs in `packages/e2e`.
- **An explicit request covers only the request it was made in, and a request made in words never
  carries over to a later task.** An action's `run` setting, below, is declared config rather than a
  request carried over.
- **A checker not named above, such as a new validation script or another workspace's verify target,
  falls under the same default.**

Three kinds of run are the repository's rather than the agent's, and none is an initiative run:

- **Resolving what the check runner reports, or what it hands back with the turn held, is not an
  initiative run.** The check runner is `tooling/agents/src/checks/hooks/check-runner/hook.mts`, and
  it runs the schedule below.
- **A verification a skill starts because the action's `verification.localVerification` setting is
  `run` is the repository's schedule.** The committed `checks.config.mts` declares the setting, and
  a machine overrides it in its own `checks.config.local.mts`. It is keyed by the action being done,
  never by a skill:
  - **`addressing-feedback`**: answering a review's feedback on a pull request, a self-review's
    included
  - **`fixing-ci`**: fixing a pull request's failing checks
- **A skill reads the action's resolved value with
  `yarn workspace @tooling/agents local-verifying start-policy <action>`, and each value decides
  whether the skill verifies on its own initiative:**

  | Value | What the skill does                                         |
  | ----- | ----------------------------------------------------------- |
  | `run` | Starts the verification, which is the repository's schedule |
  | `ask` | Asks the developer before any checker runs                  |
  | `off` | Runs no checker on its own initiative, and pushes           |

- **Invoking a skill is never itself the request.**
- **Nothing turns on who invoked a skill or how the session reached it.**
- **Every skill that starts a verification for either action decides in this order:**
  1. **A request not to verify skips it, whatever the setting**: the developer's own words ("don't
     verify", "skip verification" or the like), or `pr-self-reviewing`'s `--no-verify`. It outranks
     a `run` setting, and the skill pushes.
  2. **A request to verify verifies, whatever the setting**: the developer's own words naming
     verification, or `pr-self-reviewing`'s `--verify`.
  3. **Otherwise the action's `verification.localVerification` setting decides**, by the table
     above.
- **A request that carries both is put to the developer once.**
- **`pr-self-reviewing`'s `--no-verify` is a skill flag that skips the skill's own verification step
  and touches no git hook.** Git's `--no-verify`, which skips the hooks, is a different flag, held
  under _A Failed Check Is Never a Reason to Skip the Checks_ below.
- **Running the `local-verifying` skill that a denying hook names is the machine owner's request.**
  Under `LOCAL_VERIFYING_GATE_MODE=deny`,
  `tooling/agents/src/skills/local-verifying/hooks/local-verifying-gate/hook.mts` blocks a push and
  names the skill.
- **Under `warn`, the default, no checker runs on the strength of the gate's warning.** The push
  goes through.

## A Requested Run Happens Once, After the Work Is Done

- **A run that is asked for happens the fewest times the work allows.** That covers the compiler,
  the linter, a suite, coverage, the Prettier check, the repository validators and the
  `local-verifying` skill.

The rules for the count are:

- **Once, at the end**: checks run when every change they judge is written. Work that lands as
  several commits is checked once, after the last commit.
- **Never inside parallel subagents**: a subagent writes, converts or researches, and runs no
  checker. The dispatching session runs the checks once over the combined result, after every
  subagent has finished, and a brief handed to a subagent says so. Two agents are the exceptions:
  - **`local-verifier`**: runs the local-verifying skill's loop for the session that dispatched it,
    alone, once every writing agent has reported, and applies only the mechanical fixes.
  - **`test-failure-triage`**: may run the one failing spec file it was handed, alone, and its
    `test-triage-commands` hook refuses every other run.
- **The `test-writer` agent runs nothing.**
- **Never re-run to see whether one fix worked**: fix everything a run reported, then run again
  once, scoped to what the fixes invalidated. Two runs are exceptions: the `local-verifying` skill's
  bounded loop, and the one direct run of the spec files a round of spec-only failures fixed, which
  the skill sets once per round.
- **Never for prose**: a change confined to comments, JSDoc blocks or documentation pages runs no
  typecheck, suite or type-aware lint. It is held to the validators that read it, such as
  `rules:check`, `docs:paths:check` and `docs:links:check`.

- **A request, a skill that authorizes checks, an action's `run` setting, or a plan that delegates
  work settles _whether_ the checks run, never _when_.**

```text
Disallowed: nine subagents, each told to run its own workspace's test:cov, typecheck and
eslint:changed until clean, against a tree the other eight are still rewriting.

Correct: the subagents convert and write; the dispatching session runs each affected workspace's
checks once, after the last subagent reports, and fixes what they find in one pass.
```

## What Runs Without Being Asked

Checkers run on a schedule the repository sets, and its defaults act on the work in three moments:

- After an edit: Prettier formats the one file, markdown excepted, and nothing else runs
- At `Stop`: Prettier formats what ESLint does not own, ESLint fixes what has a fixer, and ESLint,
  CSpell and the JSDoc check report what is left (an unknown word, a block that does not fit its
  declaration's leaf), holding the turn on it
- At a commit: Prettier and ESLint fix and re-stage what they can, and ESLint, CSpell and the JSDoc
  check refuse the commit on a finding

- **Read `git status` and `git diff` again after the commit hook runs, before showing a diff or
  saying anything is left to commit.**

`checks.config.mts` declares the defaults, a machine changes a setting in its own
`checks.config.local.mts`, and `docs/wiki/reference/workflows/checks/schedule/index.md` holds every
checker's settings and what each posture does. What an invocation costs is
`docs/wiki/reference/workflows/checks/schedule/tradeoffs.md`.

## What May Be Run

- **Run Prettier scoped to the files that were changed.**

```bash
# Correct: each file is formatted from inside the checkout that holds it.
yarn exec prettier-write your_changed_files_here

# Disallowed: from the main checkout, the root ignore file matches a worktree file and skips it
# while reporting success.
node_modules/.bin/prettier --write --ignore-path ./.prettierignore your_worktree_file_here
```

- **Never use `yarn format` as a substitute.** The `prefer-narrow-lint` hook denies it.

## A Missing Install Is Repaired, Never Routed Around

- **A check that cannot start because the checkout has no install is never skipped, and a hand check
  never stands in for it.**

The signs are `Couldn't find the node_modules state file`, a binary absent from `node_modules/.bin`,
and a `resolved-outside-this-worktree` failure.

1. **Stop** where the check failed to start.
2. **Install** in the checkout the check runs in, never another: `yarn install`, with a Bash
   `timeout` of `600000`.
3. **Resume** with the check that stopped and carry on from there. A check that already passed is
   not run again.
4. **Report a check as not run** only when it fails a second time after the install. The report
   names the install and the failure that followed it.

- **The install needs no request.**
- **A runner outside yarn, such as `go`, `uv` or `docker`, is reported as unavailable.** The repair
  reaches the checks a yarn install supplies.

```text
Correct: the install is run, the check resumes, and the report says so.
  "prettier-write failed on a worktree with no node_modules. Ran `yarn install` there, then
   prettier-write: two files reformatted."

Disallowed: the check is dropped for a stand-in no tool produced.
  "Prettier could not run in the new worktree, so I counted the line widths by hand."
```

## A Request Settles Whether, Not Which

- **Being asked to lint does not mean reaching for `yarn lint` or any other full-scope script.**

The full-scope scripts are check-shaped (`lint`, `lint:errors`, `lint:root`, `lint:root:errors`,
`eslint`, `eslint:errors`, `eslint:root`, `eslint:root:errors`) or fix-shaped (`format`,
`eslint:format`, `eslint:root:format`), and with the `yarn workspaces foreach` fan-out they are
**denied** by `tooling/agents/src/guards/hooks/prefer-narrow-lint/hook.mts`, which names the narrow
replacement.

- **Reach for the narrow lint paths in the order the table below lists them.**

| Path                                            | Scope                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| `mcp__eslint__lint-files`                       | An explicit file list. No yarn, no fan-out.                        |
| `yarn workspace <w> eslint:changed`             | The branch's changed set plus the working tree.                    |
| `yarn workspace <w> eslint:format:fast <files>` | The fixable, program-free rules over the named files.              |
| `yarn workspace <w> eslint:cached`              | Full scope, taking no path; repeat runs re-lint only what changed. |

- **After an edit under `tooling/eslint/src`, lint through `yarn workspace <w> eslint:changed`,
  never `mcp__eslint__lint-files`, until the lint server restarts.**
- **Append `# full-lint-ok` only when the whole-workspace run is what was asked for**, since it
  downgrades that denial to a human approval prompt.
- **On a branch that moved a root lint input, run the full root scope as
  `yarn eslint:root:cached --quiet`, never uncached, and a workspace's full lint keeps its denial.**
  A root lint input is a root `eslint.config.*`, anything under `tooling/eslint/`, the root
  `eslint:root` scripts, or a resolved ESLint or TypeScript version in `yarn.lock`.

## How Far a Run Reaches Past the Narrow Set

The narrow set is the workspaces that hold the branch's changed files.

- **A requested run covers the narrow set without asking, whatever its count.**

A fan-out is a run past it, and why the other workspaces are on the plan decides what happens to
them:

- **A workspace on the plan only through the dependency graph gets its `related` check, run without
  asking, whatever the count.** Such a workspace depends on a changed shared library.
  `local-verifying`'s `related` check runs the specs that import the changed library files, with no
  coverage.
- **Where a `related` check would fall back to the whole suite (a deleted source or a missing
  emitted file), the session leaves that workspace to CI and names it in its report with why it was
  left.**
- **A suite that only a repository-wide change reaches is left to CI, whatever the count, and the
  session names it in its report.** Such a change is a root manifest change that moves what
  resolves, or a change to a module every test runner config imports. A request for the breadth,
  such as `local-verifying all`, or one that names the suite, runs it.
- **A warranted run reaching more than three workspaces never starts past the narrow set on the
  session's own authority, whatever the size of the task or the urgency.** A workspace is warranted
  on its own terms when it is on the plan because of a change to a root input every workspace reads
  (anything under `tooling/`, the root manifest or lockfile, a root ESLint or tsconfig input), a
  change to a shared library's public surface (a changed or removed export, signature or type its
  consumers use), or a request from the developer for the breadth.
- **A developer's request that named the breadth runs that breadth under either value of the setting
  below**: `local-verifying all`, or named workspaces or suites.
- **The check config's `verification.fanOut` setting decides what happens to a warranted fan-out.**
  The committed `checks.config.mts` sets `ask`, and a machine overrides it in its own
  `checks.config.local.mts`.
- **A skill reads the resolved value with
  `yarn workspace @tooling/agents local-verifying fan-out-policy`, which prints `ask` or `narrow`,
  as it reads `start-policy`:**

  | Value    | What the session does with a warranted fan-out                                                                                                       |
  | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `ask`    | Presents it and waits for the developer's confirmation before it starts                                                                              |
  | `narrow` | Puts no question, runs the narrow set, the `related` checks and the validators that run unasked, starts nothing past them, and leaves the rest to CI |

- **No value runs a warranted fan-out unasked.**
- **Under `narrow`, the report names each workspace left to CI and the edit that put it on the plan,
  and the pass is never recorded or reported as covering more than ran.** The `local-verifier` agent
  does the same where one of its own fixes widened the plan.
- **The setting decides only what happens to a warranted fan-out.** Whether a verification starts
  stays `verification.localVerification`'s, and the narrow set, the `related` runs, what is already
  left to CI and the loop's other stops are the same under either value.
- **Under `ask`, an ask for a fan-out names three things:**
  1. **The workspaces**: every one the run would cover
  2. **The edit that widened it**: a root input widens to every workspace, and a change to a shared
     library's public surface widens to its importers
  3. **The narrow set**: the workspaces that hold the changed files
- **Invoking `local-verifying`, or an action's `run` setting, authorizes checks, never their
  breadth.**
- **Where `local-verifying next` lists a warranted fan-out past three workspaces, that list is never
  batched into a `run`.** Under `ask` it is presented, and under `narrow` only its narrow set and
  `related` checks run.
- **Outside `local-verifying`, a batch of the repository-wide validators the session chose to run is
  a fan-out too.** Under `ask` it is presented the same way, cause included, and under `narrow` it
  is neither run nor asked about, and the report names it as left. The validators are the exception
  inside `local-verifying`, which always runs the schedule's `validators` check.

```text
Disallowed: the ask carries the count and the cost, and nothing about what caused either, so
there is no way to judge whether the breadth is real.
  "Tier 2 lists nineteen workspaces' lint, roughly four minutes. Run them?"

Correct: under `ask`, the cause is named, the breadth follows from it, and the narrow set is offered
with it.
  "Tier 2 lists nineteen workspaces' lint, roughly four minutes. It is every workspace because
   I edited tooling/eslint/src/configs/base/ignores.mjs, and `tooling` is a root input every
   workspace-scoped check folds in. The two that bear on the change are lint:@tooling/monorepo
   and lint:root. Those two, all nineteen, or neither?"
```

```text
Disallowed: under `narrow`, the pass is reported as covering the whole plan, and nothing says what
was left or why it was on the plan.
  "Tier 2 passes: lint is clean."

Correct: under `narrow`, the narrow set runs, and the report names what was left to CI and the edit
that widened the plan.
  "Ran lint:@tooling/monorepo and lint:root, both clean. Left to CI: the other seventeen
   workspaces' lint, on the plan because I edited tooling/eslint/src/configs/base/ignores.mjs,
   and `tooling` is a root input every workspace-scoped check folds in."
```

```text
Disallowed: the dependents are on the plan only through the graph, and the session asks anyway.
  "Tier 3 lists the suites of @ui/base and the four workspaces that compile it from source.
   Run all five, or only @ui/base?"

Correct: the narrow set and the related runs go unasked, and the report names what was left to CI.
  "Ran test:@ui/base, typecheck:@ui/base and the related specs of the four workspaces that compile
   @ui/base from source. Left to CI: cookbook's suite, whose related run fell back to the
   whole suite because the change deleted a source it imports."
```

## Knowing a Run Passed Means Knowing Which Checker Ran

- **A round of typecheck and the suites is never a lint verdict.** Those two see no lint-only rule,
  and the `Stop` fixer closes that gap, not a lint run of the agent's own.

In CI, the `static` job lints only the files outside every workspace and `@tooling/github`, and
every other workspace is linted by a job of its own, except the tooling workspaces, which the one
`tooling-lint` job lints together, and several small packages, which the one `small-packages` job
lints together. Each digest prints an error as `failure` rather than `error`:

```text
27:20    failure  Expected "null" to come before "ReactElement".   perfectionist/sort-union-types
36:5     failure  Expected "included" to come before "subscribed". perfectionist/sort-switch-case
```

### The api Suite Is the Same Gap, Turned Around

- **A verification round covering the api runs `typecheck` beside the suites.**
- **A passing api suite is never reported as evidence that the types hold.**

### Which Checkout, as Well as Which Checker

- **A question about whether the work passes asks about this checkout, and the answer names the
  workspaces and validators that produced it beside the ones that were not run.**
- **CI is a separate question, opened only when the request says CI.** On a draft pull request every
  job skips, `ci-success` included, so CI reports a run that never happened.

```text
Disallowed: CI was not the question, and on a draft it has checked nothing to report.
  "Every CI job is skipping, so the branch is unchecked."

Correct: the answer covers this checkout, and names what did not run.
  "Typecheck passes across every workspace, the api and kitchen suites pass, and
   eslint:changed is clean on both. The Go and Python suites were not run."
```

### A Warning Is Judged by Line Number, Not From Memory

Which reports a change has to clear, and which stay reported, is
`docs/wiki/practices/code-quality/guardrails/eslint.md`.

- **Establish which is which by reading the reported line numbers against the range the change
  added, never by asserting from memory that a report predates the change.**

## A Failed Check Is Never a Reason to Skip the Checks

`CHECKS=off` is the environment assignment that turns every check cell off for one commit or push.

- **It is never a way around a check.** A failed, refused or slow check is never a reason to set it:
  a finding is fixed, and a finding that is wrong is raised with the developer rather than bypassed.
- **Three uses of `CHECKS=off` are admitted, and no other.**
  1. **A bulk-sweep skill's own commit step**: during a large mechanical refactor or documentation
     sweep, the commit step of `refactoring-at-scale`, or of `refining-documentation` and the skills
     it runs (`normalizing-comments`, `wrapping-strings`, `rewriting-jsdoc`, `rewriting-prose`),
     where the sweep engine verifies the result another way
  2. **A developer who names it**: the developer asks for `CHECKS=off` on one operation
  3. **The `integration-batch` skill's own commits, pushes and rebases**: the `git commit`,
     `git push` and `git rebase` calls that the steps of `.claude/skills/integration-batch/SKILL.md`
     run in the session that coordinates the batch, and the rebase onto the integration branch and
     its push that a member's session runs under that skill's member instruction
     (`.claude/skills/integration-batch/references/member-instruction.md`), where CI on the
     integration pull request is the batch's check
- **The third use reaches nothing else a member session does.** The commit of a CI fix or of a
  feedback fix on a member is `pr-fixing-ci`'s or `pr-addressing`'s own and runs with every check
  on, as does any commit, push or rebase a session makes beside a batch, on the integration branch
  included.
- **A commit made under the third use is preceded by
  `yarn exec prettier-write <the files it changed>`**, because `CHECKS=off` also turns off the
  commit hook's formatter.
- **The marker is for those three uses alone.** In an agent session,
  `tooling/agents/src/checks/hooks/no-verify-guard/hook.mts` denies a `git commit`, a `git push` or
  a `git rebase` that runs with `CHECKS=off` unless the command ends with `# checks-off-ok`.
- **Git's `--no-verify` is held to the same principle**: it is never the answer to a check that
  failed.

```text
Disallowed: the commit was refused on a CSpell finding, so the retry turns every check off.
  CHECKS=off git commit -m 'feat(roster): add the speaker filter' # checks-off-ok

Correct: the finding is fixed, and the commit runs with every check on.
  (correct the misspelling, or add the word to the dictionary it belongs in)
  git commit -m 'feat(roster): add the speaker filter'

Correct: a refining-documentation sweep's own commit step, whose engine verified the batch.
  CHECKS=off git commit -m 'docs: wrap the reference pages' # checks-off-ok

Correct: the integration-batch skill's own push of a member it rebased, which CI on the integration
pull request checks.
  CHECKS=off git push --force-with-lease=feat/speaker-filter:4f2c1ab --force-if-includes -u origin feat/speaker-filter # checks-off-ok
```

## A Local Verification That Breaks Does Not Hold the Push

- **This section covers the verification's own process breaking, never a finding a check reports.**
  The process breaks where the local-verifying script errors, a check cannot start, a command is
  refused or the agent running the loop fails. A failing test, or a lint, type, format or spelling
  finding, is fixed before the push, as everywhere else on this page.
- **Where a session verifies before a push it was about to make, and that process breaks so that the
  verification cannot run fully, the session still pushes.**

```text
Disallowed: the fixes are committed, the test tier could not start, and the turn ends on a question.
  "Committed 3 fixes; the test tier was refused, so I held the push. Push now or verify first?"

Correct: the work is pushed.
  "Pushed 3 fixes as 4f2c1ab."
```

## This Does Not Lower the Bar

- **Code written without a checker run still satisfies the type checker, the ESLint configuration in
  `eslint.config.mjs`, the Prettier configuration in `.prettierrc.yaml`, and the existing tests.**
- **Reason about correctness while writing rather than deferring it to a command that will not
  run.**
- **Adding an ESLint rule, removing one, disabling one, or changing its severity, in the shared
  configuration or in a workspace's own, is presented with its evidence and confirmed before it
  reaches a commit.**
- **A working-tree experiment made to diagnose a finding needs no permission, and related proposals
  go in one ask.**

## Satisfying the Bar Is a Procedure

What a constraint takes as input decides how it is settled while writing, in one of four ways:

1. **Resolved by a tool**: every rule `docs/wiki/practices/write-scope.md` leaves to the fixer is
   left to the schedule above.
2. **Decidable from the text, by hand**: every rule `docs/wiki/practices/write-scope.md` says to
   satisfy while writing, with naming and a comment's or a JSDoc block's opening and content, is
   satisfied as the characters are written. The `Stop` pass reports what slipped through, which is a
   net and never the plan. A comment's or a JSDoc block's opening and content are satisfied so in a
   context inside the prose audience; a code-writing agent outside it writes no such text, and the
   prose-writer satisfies it when the `ai-sweeping-doc-debt` sweep hands the declaration over.
3. **Decidable from one declaration**: a wrong argument shape, a missing member or an unhandled
   union member is settled by reading the declaration with the LSP tool before writing the call,
   which is the only way to satisfy `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`
   without a compiler run:

   ```text
   hover on `RoleType`  ->  (alias) type RoleType = "admin" | "editor" | "viewer"
   hover on `getRole`   ->  (method) AccessService.getRole(userId: string, resourceType: string,
                            resourceId: string): Promise<null | RoleType>
   ```

4. **Decidable only by running the checker**: cross-module inference,
   `@typescript-eslint/no-unnecessary-condition` and `reportUnusedDisableDirectives` are never
   reasoned about.

- **Leave what is decidable only by running the checker to the narrow paths above, and state plainly
  that it was not checked.**

The LSP tool exposes no diagnostics operation, so it replaces the lookup and never the checker.
