# The `local-verifying` Skill

`local-verifying` verifies a branch locally before its pull request checks run. It plans every check
the branch's changes affect, runs them cheapest first and the typecheck last, fixes what they
reported, and re-runs what its fixes left stale until the plan passes, stopping to ask at the points
[Looping Until the Plan Passes](#looping-until-the-plan-passes) names. It ends at a verdict and a
named list of what it could not resolve, with the command that reproduces each one. The pull request
checks then usually confirm a result already known rather than discovering it, and remain the source
of truth for the part `local-verifying` leaves to them.

It never reads or touches CI. Fixing a pull request's failing CI checks starts from the other end,
and is [pr-fixing-ci](./pr-fixing-ci.md), which runs its local checks through this skill's script.

## When to Use It

Each request takes one invocation:

| The request                                                       | Invoke                                                         |
| ----------------------------------------------------------------- | -------------------------------------------------------------- |
| Report where the branch stands, changing nothing                  | `/local-verifying status`                                      |
| Make every affected check pass before pushing                     | `/local-verifying`, or "verify this branch locally"            |
| Make every affected check pass, and review the diff by the corpus | `/local-verifying review`, or "include a comprehensive review" |

A request means the local checkers unless it names CI or a pull request's checks, which makes it
[pr-fixing-ci](./pr-fixing-ci.md)'s. `local-verifying` never commits or pushes.

## Invoking It

The arguments combine, apart from `base=<ref>` and `since=<sha>`, which the script refuses together
because both name the commit the change is measured from. Each argument has one effect:

| Argument      | Effect                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`      | Report where the branch stands and stop                                                                                                        |
| `once`        | Run each selected check once, fix, and stop without re-running what went stale                                                                 |
| `review`      | Add the corpus review, which is off by default                                                                                                 |
| `review-only` | Run the corpus review alone                                                                                                                    |
| `all`         | Treat every workspace as affected, whatever the diff touches                                                                                   |
| `build-apps`  | Add each affected application's build, which is off by default                                                                                 |
| `exact-lint`  | Discard the recorded lint results, so every changed file is linted again                                                                       |
| `base=<ref>`  | Measure the branch from its merge base with `<ref>` instead of the pull request's base branch, or `origin/main` where there is no pull request |
| `since=<sha>` | Plan from the commits after `<sha>`, an ancestor of `HEAD`, instead of the whole branch; a pass records that it covered those commits only     |

The check runner also passes `--index` to the `reached` and `families` commands at a commit, which
plans the staged change against `HEAD`. Every other command refuses it, and `families` exits 2
unless the working tree equals the index.

### Running on the Pinned Node

Below the `engines.node` floor the root `package.json` declares, the repository's commands load, run
nothing and exit 0, so a run on the wrong Node would record passes it never earned. Started on such
a Node, `local-verifying/exec.mts` re-runs itself under the version `.nvmrc` pins, installing it
through nvm where it is missing, and refuses with a hint where that version cannot be resolved: no
`.nvmrc` pin, no nvm, or a re-run that still sits below the floor. The mechanism is
`enforceNodeFloor` in `tooling/monorepo/src/node/floor.mts`.

## What a Passing Verdict Means

`verdict: PASSING` means every check in the plan passes **at the current working state**, apart from
the checks left to CI and the checks waived on the session's [judgment](#judgment-calls). A pass
recorded against an earlier state never counts, however recent.

A passing verdict never means the pull request checks will pass. The plan is built to catch most of
what CI would, in a fraction of the time CI takes, and it leaves the rest to CI by design:

1. **Coverage beyond the change**: no run the plan chooses on its own measures a whole Vitest
   workspace's coverage, and a workspace reached only through the dependency graph runs the specs
   that import the changed library files with none. Coverage an untouched file loses therefore
   surfaces in CI.
2. **Suites left to CI**: where a related run cannot follow the change, or only a root manifest or
   shared runner module change reaches a suite, the plan
   [leaves it to CI](./local-verifying-planning.md#suites-left-to-ci). `status` names it with its
   reason, the verdict counts it as neither pending nor failing, and the push gate reports it as
   left to CI rather than as a gap. The part left to CI of a suite that does run is named the same
   way, beside that run's own state.
3. **The broad and slow checks**: the whole-workspace lint and the application builds run only when
   asked for, and the docker-backed suites never run.
4. **The invalidation shortcuts**: a comment-only or body-only change, a file the sources never
   import, and a fixer's rewrite all keep a pass without re-running it, and on rare occasions one of
   them keeps a pass CI would not.

A PASSING branch with a red pull request check is the expected, occasional cost of that trade, not a
defect in the verdict: exhaustive local verification would cost the time the skill exists to save.

## The Check Families

A plan draws its checks from these families, listed in the order their tiers run:

| Family       | Check id           | Runs                                                                                    | Over                                                                                                                          |
| ------------ | ------------------ | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `prettier`   | `prettier:changed` | `prettier --check`                                                                      | Changed files                                                                                                                 |
| `prettier`   | `prettier:repo`    | `yarn prettier:cached`, CI's check through Prettier's cache                             | Every file, when a Prettier input moved                                                                                       |
| `spelling`   | `spelling:changed` | `cspell lint`, with the flags the check runner passes at `Stop`                         | Changed files                                                                                                                 |
| `static`     | `static:<check>`   | The validators, the api's structure, and `static:typecheck-root`                        | Each by its scope; see [Static Checks](./local-verifying-planning.md#static-checks)                                           |
| `command`    | `cmd:<command>`    | The command, as a check of its own                                                      | Never by default; `--include cmd:<command>` only                                                                              |
| `lint`       | `lint:<ws>`        | `lint-delta/exec.mts`: errors, and warnings judged at the fork point, by the lint model | Changed lintable files, per owning workspace                                                                                  |
| `lint`       | `lint:root`        | `lint-delta/exec.mts` under the root configuration                                      | Changed lintable files no linted workspace owns                                                                               |
| `review`     | `review:changed`   | A review against the rule corpus, when asked for                                        | Changed files                                                                                                                 |
| `build`      | `build:<lib>`      | `libs:compile:fast --only` (or its `compile` fallback) of a `dist`-resolved library     | Libraries a planned check reads, compiled affected workspaces and `--include build:<ws>`, each with its compiled dependencies |
| `test`       | `test:<ws>`        | The suite, with coverage over what the change can move                                  | Affected workspaces                                                                                                           |
| `suite`      | `suite:<dir>`      | The Python and CMS suites, on their own runners                                         | Packages whose directory or declared inputs the branch touched                                                                |
| `lint-broad` | `lint-broad:<ws>`  | `eslint:cached --quiet`: errors in any file of the workspace                            | Never by default; `--include lint-broad:<ws>` only                                                                            |
| `lint-broad` | `lint-broad:root`  | `eslint:root:cached --quiet`: CI's root lint, errors only                               | Every file outside a workspace, when a root lint input moved                                                                  |
| `bundle`     | `bundle:<ws>`      | The application build CI runs                                                           | Never by default; `--build-apps`, or `--include`                                                                              |
| `typecheck`  | `typecheck:<ws>`   | The workspace's `typecheck`, with the library prebuild stripped                         | Affected workspaces                                                                                                           |

The families run in the order of their tiers, cheap and narrow before expensive and broad, because a
fix in one family invalidates the families that read what it edited. The typecheck comes last
because `tsc` compiles a workspace's whole program however little of it changed, so it runs once the
cheaper checks have stopped changing the tree.

How the plan is built and run is
[How `local-verifying` Plans Its Checks](./local-verifying-planning.md). That page covers the
library builds a check waits on, which workspaces and how much of each suite a change selects, when
the root-scope checks widen, and how the lint delta judges a warning.

### The Lint Delta

`lint-delta/exec.mts` has two modes that share one classifier, the `diff` model in
`tooling/monorepo/src/model/diff/`, reached through `Repository.branchChange`, with the `lint` model
in `tooling/monorepo/src/model/lint/` holding the report, through `lintReport` and `readLintReport`.
The local mode lints the working tree and the old fork-point text, which is the stricter baseline.
The CI mode, selected by `--results`, reads ESLint's report and skips both. Both pair a moved file
with its old path, so only the lines the move edited count as changed, and `--changed-lines <file>`
writes the change's blocking lines as JSON for the ESLint formatter. CI's use of the CI mode is
described in `docs/wiki/reference/workflows/checks/schedule/index.md`.

A warning from
[a rule exempt on changed lines](../../workspaces/tooling/eslint/index.md#rules-exempt-on-changed-lines)
fails neither mode. The local mode classifies it as `exempt` before it reads the diff and counts it
in its summary line, and the CI mode leaves it out of the blocking warnings it prints.

## Looping Until the Plan Passes

The session runs the loop itself, through the script's `loop` command, so a passing branch costs one
command and no agent. `loop` runs each tier in turn, applies the format and lint fixers, and stops
at the first tier with a failure no fixer clears, running no later tier. It then prints the final
`status`, and under it only what needs a decision, each line naming who acts on it:

| Line                       | What it carries                                                                     | Who acts                        |
| -------------------------- | ----------------------------------------------------------------------------------- | ------------------------------- |
| `for the local-verifier:`  | A spelling or validator failure, or lint findings the fixer left                    | A `local-verifier` agent        |
| `for the session:`         | A failing test, a coverage gap, a type error, a build, or a fixer that failed twice | The session and the test agents |
| `decide:`                  | A warranted fan-out under `ask`, a check-in trigger, or the loop's bound            | The session, with the developer |
| `left to CI under narrow:` | A check past the narrow set that the `narrow` setting, or `--narrow`, left out      | Nobody: the report names it     |
| `awaits the corpus review` | `review:changed`, which the corpus review records                                   | The session's corpus review     |

A `for the session:` line carries the failing specs, the uncovered spans and the tail of the log
beneath it, so the session fixes a test without re-reading the log. The `local-verifier` agent, at
Sonnet and medium effort, starts only where `loop` printed a line for it: it applies those fixes,
runs `loop` again until nothing is left for it, and hands back the rest. A second round that needs
the agent starts a fresh one, never a resumed one, because a resumed agent replays its whole context
on every call.

An invocation runs the lowest tier still pending, fixes what it reported, and returns to the plan,
where the fix's re-staled checks are now the lowest tier pending. It carries on until `status`
reports a pass, so a later tier never runs while an earlier one is failing or stale, and the
typecheck runs once, over a tree nothing cheaper is still changing. `once` ends the invocation after
the first pass instead, and reports what its fixes left stale under **Left stale by the fixes**.

### When the Loop Stops to Ask

Re-running is the cost the skill exists to bound, so the loop stops and asks before any of these:

1. **A warranted fan-out**: a run past the workspaces holding the changed files that reaches more
   than three workspaces because a root input moved, a shared library's public surface changed, or
   the developer asked for the breadth, every round it appears. A workspace on the plan only through
   the dependency graph stops nothing: it runs its related specs, or is left to CI and named in the
   report. The `verification.fanOut` setting changes this stop:
   - Where it is `narrow`, the stop puts no question: the loop runs the narrow set and leaves the
     workspaces past it to CI, and the report names them and the edit that put them on the plan.
   - A request that names the breadth, such as `all`, runs it under either value.
   - `loop` counts a tier's typecheck, bundle and broad lint checks past the narrow set, and stops
     where they and the narrow set together reach more than three workspaces.
2. **An expensive check's fourth run**: `next` refuses a `test`, `typecheck`, `build`, `bundle` or
   `lint-broad` check that has run three times since the later of the last `PASSING` and the moment
   `HEAD` first held the newest base commit it carries, naming what changed since its last run.
   Never refused, because each reruns every round by design:
   - the per-file checks and the validators
   - a narrow suite: one whose last run covered only the specs the change reaches, and whose next
     command has the same scope
3. **A slow check's repeat**: `next` refuses one of those checks whose last run passed 120 seconds
   and that has run before since the later of the last `PASSING` and the moment `HEAD` first held
   the newest base commit it carries.
4. **The time budget**: `next` refuses everything once the runs since the last `PASSING`, or since
   the last `continue --time`, pass 20 minutes.
5. **A failure two fixes did not move**: the same check failing for the same reason after two
   different fix attempts. `loop` stops a format or lint check that still fails after two runs of
   its fixer.

The script enforces the expensive check's fourth run, the slow check's repeat and the time budget
from the ledger, through `next` and `loop` alike, so a re-dispatched agent cannot restart the count.
The developer answers each with `continue <check id>` or `continue --time`. `loop` also stops after
a fixed number of passes that leave checks pending, so no sequence of fixes runs it without end.
[The `local-verifying` Ledger](./local-verifying-ledger.md) describes what the triggers read.

A check that keeps coming back stale is usually a fix loop chasing its own edits, and only a person
can tell that from progress. An invocation that stops at one of these ends `NOT PASSING` with the
stale checks named, since a pass is reported only from a `status` with no edit after it.

### Test Failures Go to the Test Agents

A suite that fails, or falls short of its coverage bar, is handed to one of two agents, one per
failing module, and the skill's session keeps the run. A failing test is read from the log tail the
run printed before it is triaged, because the tail often names the cause and a triage agent spends a
whole context to restate it. The session fixes itself a cause whose fix is a line or two in the spec
alone, re-runs a timeout once alone, and dispatches `test-failure-triage` only where the tail leaves
open which side is wrong or the fix would touch source:

| Failure       | Agent                 | It returns                                                                 |
| ------------- | --------------------- | -------------------------------------------------------------------------- |
| Coverage gap  | `test-writer`         | Specs for the uncovered spans, each test with the behavior it pins         |
| A failing run | `test-failure-triage` | The cause, which side contradicts the intent, and a diff it does not apply |

`test-writer` writes test files only, which its `test-writer-scope` hook enforces, and runs nothing.
`test-failure-triage` reads, and may re-run the one failing spec file to reproduce the failure,
which its `test-triage-commands` hook holds it to; that run is one of the two exceptions
[Verification Commands](../../../practices/workflow/verification-commands.md) grants a subagent, and
the `local-verifier` agent's `loop` is the other. Neither agent is specific to `local-verifying`:
any session that has a failing spec or a coverage gap dispatches them the same way.
[Hooks](../settings/hooks/index.md) describes both hooks.

The session reads what each agent returns against the code and applies the triage diff itself. Where
a round hands back several spec-only failures, the session fixes every one, runs their spec files
once in a single call to see they pass, and runs `loop` once afterwards. The direct run proves the
fixes and records nothing, and the suite is re-run once through `loop`, so the ledger only ever
records a run the skill made.

## Judgment Calls

A judgment call settles a planned check on the session's word rather than by the check's full run:
the session gives a reason drawn from the diff, and the script records it beside the check. Both
kinds refuse a check in any of these states, and the first four print the reason shown:

- **Passed**: `it has already passed`
- **Failed**: `it failed, so it is fixed and run again`
- **Left to CI**: `it is left to CI, which runs it`
- **Unavailable**: `it cannot run here, which status already reports`
- **Stale after a failed run**: a check whose last recorded run failed is refused even where an edit
  has since made it stale, because a failing check is run again until it passes

A judgment call shows wherever a result does, always with its reason:

- **`status`**: prints a `waived:` line and a `named specs:` line after its `left to CI:` line, and
  a plan whose checks have all passed, are left to CI or are waived reads `verdict: PASSING`.
- **The mark**: `status` records a mark wherever no check fails or is unavailable and at least one
  has passed or is waived, and the mark carries each judgment call with its kind (`waived` or
  `named-specs`) and its reason, never as a gap.
- **The push gate**: names each judgment call, as `Waived on judgment: <id> (<reason>).` or
  `Run over named specs on judgment: <id> (<reason>).`. Under `warn`, its default, that is advice
  and the push goes through. Under `deny` a mark that carries a judgment call holds the push, until
  `run <id>` replaces each call with a result.

Only this skill's own loop honours a judgment call:

- **`next`**: treats a waived check as settled, and a check that passed on named specs as passed.
- **`families`**: the command the check schedule's commit-time and push-time cells call runs a
  waived check and a check that passed on named specs for real, and that run replaces the judgment
  call.
- **The check runner**: trusts no mark that carries a judgment call, so its push-time checks run as
  though no local verification had happened.

Two judgment calls exist:

1. **A Waiver**: leaves a planned check unrun
2. **A Named-Spec Run**: runs a planned test check over the spec files the session names

### A Waiver

```bash
yarn workspace @tooling/agents local-verifying waive <check id> --reason "<text>"
```

`waive` leaves one planned check unrun on the session's judgment, and the check then reads as
`waived`, a state of its own. Beyond the refusals both kinds share, it refuses a `build:<lib>`
check, because the next check that needs the library builds it anyway, and a blank reason, for which
it prints its usage. It also refuses an id the plan does not hold, so it takes the flags `status`
was given. What binds a waiver, and what revokes it, is
[Waivers](./local-verifying-ledger.md#waivers).

### A Named-Spec Run

```bash
yarn workspace @tooling/agents local-verifying run test:<workspace> --spec <path> [--spec <path> ...] --reason "<text>"
```

A named-spec run runs one planned test check over exactly the spec files the session names, through
`coverage-delta/exec.mts --spec`, and records the result as the check's own. It takes one check id,
which has to be the `test:<ws>` check of a workspace that runs Vitest, and a reason that is not
blank. Each `--spec` path has to be normalized and relative to the repository root, exist, sit
inside the workspace and be a spec file, and the script names every path that fails and runs
nothing. A check whose last run failed is rerun with `run <id>` alone instead, which is the
[narrowed rerun](./local-verifying-planning.md#the-narrowed-rerun) where that run is usable. After a
failed named-spec run, as after a run that crashed, the check is narrowed from its last pass, and
planned from the whole branch where that pass cannot serve.

The run gives up one guarantee and keeps two others:

- **No coverage**: the run measures none, so a pass on named specs says nothing about coverage over
  the change.
- **Every named spec has to run a test**: the run fails unless the runner's report shows a test that
  passed or failed in every named spec, so a run that ran nothing, or a named spec whose tests are
  all skipped, cannot pass.
- **The pass is bound to its state**: the record carries the `namedSpecRun` group and goes stale
  once the check's fingerprint or the base moves, with no revalidation, as
  [What a Test Record Carries Beyond Its Status](./local-verifying-ledger.md#what-a-test-record-carries-beyond-its-status)
  describes.

## The Ledger

Each result is recorded under `.cache/local-verifying/` against a fingerprint of what the check
reads, so a fix stales exactly the checks that read what it edited, and a re-invocation with no
edits runs nothing. What each family's fingerprint covers, how a moved fingerprint is weighed change
by change before a pass is discarded, and how the check runner's `Stop` pass shares the records are
[The `local-verifying` Ledger](./local-verifying-ledger.md).

## The Corpus Review

The corpus review runs only when asked for. When it runs, it takes the path
[Code Review](../../../practices/workflow/code-review.md) prescribes. A branch not yet on a pull
request is reviewed against the bundler's selection for its changed files and the review lenses,
which the session reads through `yarn rules:bundle` with and without `--focus`, and then by the
built-in `/code-review` for correctness alone. A branch on one is reviewed by the
[`pr-reviewing`](./pr-reviewing/index.md) skill as a self-review. The skill records the result
against the state the review read, so later fixes leave it stale and the next pass reviews only what
changed since.

## What It Does Not Cover

`status` prints the first of these on every run, the second is a standing gap it never prints, and
neither is ever reported as passing:

- **A package with no runner the skill drives**. `status` lists, under `not covered:`, each changed
  directory under `packages/` or `apps/` that no check script drives.
- **A finding introduced into a file the branch did not change**, which a type or configuration
  change elsewhere can cause. An error there is caught by `lint-broad:<ws>`, which is opt-in, and by
  CI's own per-workspace lint; a warning cannot be attributed without linting under the fork point's
  type program and configuration, which needs a second checkout.

The Playwright e2e suite and every workspace's `test:integration` sit outside local verification
altogether, because CI alone runs them. No plan selects either, `--include` refuses a `cmd:` that
runs one, and neither `status` nor a report names them.

## Running the Script Directly

The script runs from anywhere in the checkout, one action per call:

```bash
yarn workspace @tooling/agents local-verifying status                      # the plan and the verdict
yarn workspace @tooling/agents local-verifying loop                        # every tier, with the fixers
yarn workspace @tooling/agents local-verifying next                        # the lowest tier pending
yarn workspace @tooling/agents local-verifying run typecheck:api  # run and record one check
yarn workspace @tooling/agents local-verifying fix lint:api       # fix what it last failed
yarn workspace @tooling/agents local-verifying review-scope                # snapshot a review's state
yarn workspace @tooling/agents local-verifying record review:changed pass  # record a review's result
```

`status`, `loop`, `next` and `run` accept `--review`, `--skip <family,...>`, `--all`,
`--build-apps`, `--exact-lint`, `--base <ref>`, `--since <sha>` and a repeatable
`--include <check-id>`, where a `cmd:<command>` id runs that command as a check. An `--include` id
that names no check the plan can produce stops the planner rather than selecting nothing, so a stale
id cannot report a passing run over a check that never ran. Every call in one invocation takes the
same flags. `run` reads `--spec` and `--reason` only together, for a
[named-spec run](#a-named-spec-run), and `waive` reads `--reason`; every other command refuses both.
`loop` also reads `--narrow`, which leaves a fan-out past the narrow set to CI as the `narrow`
setting does, for a developer's answer under `ask`.

The script's `ci` command, which reads a pull request's failing CI jobs, serves
[pr-fixing-ci](./pr-fixing-ci.md), and this skill never runs it.

The script's `start-policy` command serves the pull request skills that call this one:

```bash
yarn workspace @tooling/agents local-verifying start-policy addressing-feedback  # off, ask or run
```

It takes one action name (`addressing-feedback` or `fixing-ci`) and prints that action's resolved
`verification.localVerification` value, one of `off`, `ask` or `run`, then exits 0. A name that is
no such action exits 2. The command runs no check, and this skill never runs it. What the three
values mean, and where each is set, is
[What Starts a Local Verification](../../workflows/checks/schedule/index.md#what-starts-a-local-verification).

The script's `fan-out-policy` command serves the sessions that plan a fan-out:

```bash
yarn workspace @tooling/agents local-verifying fan-out-policy  # ask or narrow
```

It takes no argument and prints the resolved `verification.fanOut` value, `ask` or `narrow`, then
exits 0. The command runs no check. What the two values mean, and where each is set, is
[What a Warranted Fan-Out Does](../../workflows/checks/schedule/index.md#what-a-warranted-fan-out-does).

## Where the Pieces Live

The skill's procedure, its entry points and the agents it dispatches live at the paths this table
names. The planner's modules are listed on
[How `local-verifying` Plans Its Checks](./local-verifying-planning.md#where-the-pieces-live), and
the ledger's on [The `local-verifying` Ledger](./local-verifying-ledger.md#where-the-pieces-live):

| Piece                                     | Path                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| The procedure a session follows           | `.claude/skills/local-verifying/SKILL.md`                                    |
| The entry points the procedure runs       | `tooling/agents/src/skills/local-verifying/scripts/`                         |
| The command that plans, runs and records  | `tooling/agents/src/skills/local-verifying/scripts/local-verifying/exec.mts` |
| The model that runs the loop's tiers      | `tooling/monorepo/src/model/local-verifying/mechanical-loop.mts`             |
| The agent that fixes what `loop` hands it | `.claude/agents/local-verifier.md`                                           |
| The agent that fills a coverage gap       | `.claude/agents/test-writer.md`                                              |
| The agent that diagnoses a failing spec   | `.claude/agents/test-failure-triage.md`                                      |
