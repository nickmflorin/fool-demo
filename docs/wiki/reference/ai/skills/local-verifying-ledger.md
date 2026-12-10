# The `local-verifying` Ledger

The [`local-verifying`](./local-verifying.md) skill records each check's result in a ledger, so a
re-invocation runs only what an edit has made stale. This page describes what each record is keyed
on, how a moved key is weighed before a pass is discarded, and how the check runner's `Stop` pass
and commit checks share the records.

## What Each Check Reads

Each check's result is recorded in `.cache/local-verifying/checks/` against a fingerprint of what
the check reads, and a per-file family's results sit beside it, as
[Per-File Results](#per-file-results) describes. The fingerprint comes from a snapshot tree of the
working state (tracked edits and untracked files alike), written through a scratch index, so the
real index is never touched. Each family's fingerprint covers the inputs this table names:

| Check                                                            | Reads                                                                                                                                                                                                      |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build`, `typecheck`, `test`, `lint-broad`, `bundle`             | The workspace, its transitive workspace dependencies, the root manifests and configuration, and `tooling/eslint` and `tooling/tsconfig`                                                                    |
| `prettier:changed`, `spelling:changed`, `lint:<ws>`, `lint:root` | Per file: see [Per-File Results](#per-file-results)                                                                                                                                                        |
| `review`                                                         | The branch diff against the fork point                                                                                                                                                                     |
| `static:validators`                                              | The whole tree                                                                                                                                                                                             |
| `static:api-structure`, `static:typecheck-root`                  | The workspaces each covers, their transitive workspace dependencies and the root inputs; the root typecheck adds the root config files, and `static:api-structure` under `unfiltered` reads the whole tree |
| `prettier:repo`                                                  | The whole tree, and a pass holds past a change that moves no Prettier input where every changed file has its own `prettier:changed` pass                                                                   |
| `lint-broad:root`                                                | The whole tree                                                                                                                                                                                             |
| `suite`                                                          | Its directory and the inputs it declares                                                                                                                                                                   |

Three properties follow:

- **A fix stales exactly what reads it.** An edit to `packages/pantry` moves the fingerprint of
  every check on `@larder/pantry` and on each workspace depending on it, and leaves every other
  result standing; a moved fingerprint is then weighed change by change, so the stale list an
  invocation reports is as narrow as what the fix could reach.
  - A test check's command names the branch's changed files, so its pass is weighed whenever the
    command still matches once those lists are cut away.
  - An edit in another workspace then leaves it standing.
- **A re-invocation with no edits runs nothing.** Every fingerprint still matches, so `status`
  reports a pass straight away.
- **A library build is trusted only while its output is its own.** A build also records a signature
  of `dist`, so output replaced by a branch switch, a seeded worktree or a manual build is rebuilt
  rather than read past. The first run in a checkout builds each library it needs once.

`status` reports each check in one of these states:

| State         | Meaning                                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `pass`        | Passed against the current state of everything it reads                                                                     |
| `fail`        | Failed against the current state                                                                                            |
| `stale`       | Has a result, but something it reads has changed since                                                                      |
| `never`       | Never run                                                                                                                   |
| `unavailable` | Cannot run in this checkout, because its runner is not on `PATH`                                                            |
| `left-to-ci`  | Handed to CI: a suite the planner does not run, named with its reason, counted as neither pending nor failing               |
| `waived`      | Left unrun on the session's judgment, under a live waiver (see [Waivers](#waivers)), counted as neither pending nor failing |

Which suites the planner hands to CI is
[Suites Left to CI](./local-verifying-planning.md#suites-left-to-ci). A suite that runs while part
of its scope is left to CI keeps the state of its own run, and `status` names it on the
`left to CI:` line as well.

## What a Test Record Carries Beyond Its Status

A test check's record keeps more than its exit code, because the next run of the check is planned
from it. Every test command writes Vitest's JSON report beside its console output, under
`.cache/local-verifying/reports/`, and the record reads from it:

- **`failedSpecs`**: the spec files the run failed, relative to the checkout root, which a
  [narrowed rerun](./local-verifying-planning.md#the-narrowed-rerun) runs again. A run a timeout
  killed leaves no report, so the field is absent. A failed run that also recorded no coverage gap
  is never narrowed from.
- **`coverageGaps`**: the measured files a failing run of the coverage delta found below the bar,
  which a narrowed rerun measures again, so a pass never rests on coverage no run measured.
- **`narrowedFrom`**: the timestamp of the earlier run, passed or failed, that a narrowed run was
  planned from, so the ledger shows what a pass rests on. A pass with this field is weighed like any
  other.
- **`passed`**: the `at`, `command` and `tree` of the check's last passing run that was not a
  named-spec run. Every other run carries the field forward unchanged, and a
  [narrowed rerun](./local-verifying-planning.md#the-narrowed-rerun) falls back to it where that
  section says the recorded run gives way to the last pass.
- **`scope`**: what the run covered, recorded from what ran rather than what was planned:
  - `narrow`: only the specs related to the change or to a changed dependency, a narrowed rerun's
    specs, the one spec run where no spec reached the measured files, or the specs a named-spec run
    named
  - `whole`: the workspace's whole suite, the
    [whole-suite fallback](./local-verifying-planning.md#the-whole-suite-fallback) included, even
    where [recorded passes](#per-spec-results) skipped specs of it
- **`namedSpecRun`**: the group a [named-spec run](./local-verifying.md#a-named-spec-run) writes,
  holding the plan's `base`, the session's `reason`, the `specs` the session named and `replaced`,
  the planned command the run stood in for. A record carrying it goes stale once the check's
  fingerprint or the base differs from the one it ran at, and is never weighed change by change, so
  the pass holds only at the state the named specs were chosen for.
- **`runs`**, **`seconds`** and **`windowSeconds`**: how many times the check has run since the last
  pass or base update, how long its last run took, and the seconds its runs have spent in the
  current time window. The round triggers below read the first two, and the time budget's refusal
  lists `windowSeconds` beside each check.

## Waivers

A waiver records a planned check the session left unrun on its judgment, through `waive`, as
[Judgment Calls](./local-verifying.md#judgment-calls) describes. Waivers sit apart from the check
records, one file per check id in `.cache/local-verifying/waivers/`, which the `Repository` model
reaches as `checkWaivers`. Each holds the check id, the reason, when it was granted, and the check's
fingerprint and the plan's base at that moment.

A waiver settles a check only while three conditions hold:

- **It is bound to the fingerprint and the base**: once the check's fingerprint or the plan's base
  differs from the one the waiver holds, the waiver reads as absent, so an edit the check reads or a
  new base puts the check back on the plan.
- **No recorded result outranks it**: a waiver turns only a `never` or `stale` check into `waived`,
  so a check whose record reads `pass` or `fail`, or one left to CI or unavailable, keeps its state.
- **No run has revoked it**: every run of the check deletes its waiver, whatever the result, so the
  record that run writes replaces the judgment call.

## The Round Triggers

`next` reads the records before it lists a check, and refuses to plan where the loop has crossed one
of three budgets, which `RunsBeforeAsk`, `SlowRunSeconds` and `LoopBudgetSeconds` in
`tooling/monorepo/src/config/local-verifying.mts` set:

| Trigger                                                         | What `next` names                    |
| --------------------------------------------------------------- | ------------------------------------ |
| A check's `runs` has reached three, so this would be its fourth | The files changed since its last run |
| A check's last `seconds` passed 120 and it has run before       | The duration                         |
| The window's `run` seconds passed 1200                          | Each check's runs and seconds        |

The first two read only the checks whose repeat is the fix-loop signal: the `test`, `typecheck`,
`build`, `bundle` and `lint-broad` families, which `RoundGatedFamilies` declares beside the three
budgets. The trigger rules apply within that set as follows:

- **Never refused**: the per-file checks and the validators, which every fix re-stales and which
  rerun every round by design. Their runs still count toward the window.
- **A narrow test check** never trips the first trigger while its next command has the same scope
  key as the recorded one, because rerunning the specs a change reaches is the loop working as
  designed. A narrow check is one whose last `scope` was `narrow`.
  - A narrow check that the plan now runs whole is refused like any other.
  - The second and third triggers still bound a narrow check.
- **A first run** of a check trips neither of the first two.

The anchor is `.cache/local-verifying/rounds.json`, and three events start the counts or the window
afresh:

| Event                                              | Stamps       | Starts afresh                              |
| -------------------------------------------------- | ------------ | ------------------------------------------ |
| A PASSING, when `status` prints `verdict: PASSING` | `passedAt`   | Every count and the window                 |
| `continue --time`                                  | `windowFrom` | The window of the third trigger alone      |
| A merge of the base or a rebase onto it            | Nothing      | Each check's run count, and not the window |

Each run, `next` and `status` count a check's runs from the later of `passedAt` and the moment
`HEAD` first held the newest commit it shares with the base, read from the last `ReflogScanLimit`
entries of the `HEAD` reflog. A run under `--since` reads no base update, and neither does one where
the scan returns `ReflogScanLimit` entries and every one of them holds that commit.

### What a Base Update Resets

A merge of the base, or a rebase onto it, brings in changes the branch did not make, so a run from
before `HEAD` held them is no repeat of the branch's own work. Merging a branch that holds no newer
base commit resets nothing, and neither does an amend or a squash on the same base commit. Checking
out a commit that lacks the newest base commit and coming back does reset the counts, and the window
of the third trigger still opens only at `passedAt` or `windowFrom`.

### What a Stamp Leaves in the Records

Records are never rewritten by either stamp, because they are written one per check as checks
finish, and an anchor written only by `status` and `continue` avoids the race.

`continue <check id>` sets `continued` on that check's record, which `next` honours once; the
check's next run writes a fresh record without it. The `families` command, which the schedule's
`typecheck` and `test` cells call where the schedule turns them on, never refuses on a trigger.

### The Seconds a Trigger Window Charges

Each `run` call appends one line to `.cache/local-verifying/run-seconds.jsonl` when it ends, holding
the time it ended and its wall seconds. The third trigger sums the lines that end after the later of
`passedAt` and `windowFrom`, so checks that ran side by side are charged once rather than once each.
An append never reads the anchor, so it cannot undo a stamp, and a reader skips a line it cannot
parse.

## Per-File Results

`prettier:changed`, `spelling:changed` and each lint check record a result per file, in
`.cache/local-verifying/files/<family>/`, rather than one result for the check. A file's result is
keyed on:

| Family     | Key                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------- |
| `format`   | The file's blob, the Prettier configuration and ignore files, `tooling/prettier` and the lockfile                     |
| `spelling` | The file's blob, `cspell.config.mts`, `tooling/cspell` and the lockfile                                               |
| `lint`     | The above for ESLint and TypeScript, the workspace's own configuration, the fork point, and the file's import closure |

The import closure is every changed file the file's imports reach, each entered by the blob its
fixer chain descends from, every specifier that failed to resolve, and, for a compiled workspace
reached through its build output, that workspace's tree.
`tooling/monorepo/src/model/imports/import-graph.mts` resolves the imports through the compiler's
own module resolution, so `paths`, `rootDirs` and package `exports` resolve as they do for the
workspace's typecheck.

A check passes when every file it covers has a current pass, and a run re-checks only the files
without one; `status` names how many that is beside the check.

## Per-Spec Results

The coverage delta records each spec file that passes in a run of a test check, and a later run can
skip a spec while that pass holds. Each pass is a file in `.cache/local-verifying/specs/passes/`,
keyed on a fingerprint of what the spec depends on.

### Recording a Spec Pass

Every kind of run that [Skipping a Passing Spec](#skipping-a-passing-spec) lists records a pass for
each spec that passed in it, including a run in which other specs failed. The record has these
limits:

- A spec that fails loses its recorded pass.
- No pass is recorded for a spec where an input of its fingerprint changed during the run.
- A pass or coverage record that does not match the current format is ignored.

### The Spec Fingerprint

A pass holds exactly while the spec's fingerprint is unchanged. A change to a file the fingerprint
leaves out therefore keeps the pass, whether the file sits inside the workspace or outside it. Every
fingerprint covers these inputs:

- The spec and its snapshot file
- Every file the spec's imports reach, in any workspace
- The root manifest, the root lockfile, the Yarn configuration and the root TypeScript
  configurations, which `SpecFingerprintRootInputs` in
  `tooling/monorepo/src/config/local-verifying.mts` declares
- The files the runner loads for every spec of the workspace, such as its Vitest config and setup
  files, with what they import
- Every file under a `__mocks__/` directory of the workspace
- The Node version

A reached file that git ignores, such as a library's build output, also brings in every file of that
library's workspace and of that library's dependencies, spec files excluded. The files under each of
those workspaces' `dist/` directories come in with them, so a rebuild that changes the output
discards the pass.

#### The Fingerprint of a Spec That Depends on More Than Its Imports

A spec can depend on files that no import names, so its fingerprint covers more of the checkout. The
first row that fits a spec decides, and a spec that no row fits is keyed on nothing further:

| The spec                         | Its fingerprint also covers                                                                                             | A run carrying changed dependency files |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Locates the checkout             | What the next row covers, and the whole checkout, so a change to any tracked or untracked file discards the spec's pass | Can skip it                             |
| Reads files or runs code by path | Every file, spec files excluded, of its workspace and of that workspace's dependencies                                  | Never skips it                          |

A test helper is a file that the spec's imports reach under a `tests/`, `test/` or `__mocks__/`
directory of its own workspace. The table's rows are defined as follows:

- **Locates the checkout**: the spec or a test helper derives a path from its own location or the
  working directory, or asks for the checkout root
- **Reads files or runs code by path**: the spec or a test helper reads the filesystem, the spec or
  a file it reaches in its workspace loads code at runtime (`spawn`, `exec`, `require` or a
  non-literal `import()`, among others), or a relative or alias import in one of those files fails
  to resolve

### Skipping a Passing Spec

A run passes each spec it skips to Vitest as `--exclude`, so a round after a small fix can spare the
specs whose passes the fix leaves standing. Whether a run skips a spec with a standing pass depends
on the kind of run:

| The run                                                                          | Skips a spec whose pass holds    |
| -------------------------------------------------------------------------------- | -------------------------------- |
| A [scoped](./local-verifying-planning.md#the-scoped-run) or narrowed related run | Yes                              |
| A [dependency run](./local-verifying-planning.md#the-related-run-of-a-dependent) | Yes                              |
| A [whole-suite run](./local-verifying-planning.md#the-whole-suite-fallback)      | Yes, unless it follows the probe |
| The probe, which runs [one spec](./local-verifying-planning.md#the-scoped-run)   | No                               |
| A [named-spec run](./local-verifying.md#a-named-spec-run)                        | No                               |

A run that skips specs still does not skip a spec when any of these holds:

- It has no pass that holds: none was recorded, it failed on its last run, or its fingerprint has
  changed since.
- The run carries changed dependency files, and the first row that fits the spec is
  [Reads files or runs code by path](#the-fingerprint-of-a-spec-that-depends-on-more-than-its-imports).
- It imports a measured source whose [recorded coverage](#reusing-a-sources-recorded-coverage) the
  run cannot reuse.
- The run is a related run with no changed dependency file, and Vitest selected the spec through an
  import the TypeScript graph does not see.

Where a run skips every spec it selects and has no source left to measure, it starts no Vitest and
passes. A whole-suite run that would skip every spec while it still has a source to measure skips
none.

### Reusing a Source's Recorded Coverage

No run merges coverage hits from an earlier run. Instead, a measured source leaves the run's
coverage scope, so that its record in `.cache/local-verifying/specs/coverage/` stands in for a new
measurement, only when all of these hold:

1. The source is unchanged.
2. At least one spec imports it, and every spec that imports it is skipped.
3. Its record lists the same importing specs, each with the same fingerprint.

Otherwise every spec that imports the source reruns, and that rule repeats until no further spec is
added. A related or whole-suite run that writes a coverage report records each measured source it
found clean, provided that neither the source nor the fingerprint of an importing spec changed
during the run. It deletes the record of every other source it measured.

## A Moved Fingerprint Is Weighed Change by Change

A typecheck or suite whose fingerprint moved is not stale on that alone. The paths that changed
since the tree it passed on are weighed one at a time by
`tooling/agents/src/skills/local-verifying/scripts/local-verifying/invalidation.mts`, and the pass
holds when none of them reaches what the check reads. The first row matching a change decides it:

| The change                                                                 | Typecheck | Suite   |
| -------------------------------------------------------------------------- | --------- | ------- |
| A root input whose fingerprint moved                                       | Stale     | Stale   |
| A module every test runner config imports                                  | By reach  | Stale   |
| Comment-only, outside the root inputs                                      | Holds     | Holds   |
| Any change in the checked workspace                                        | Stale     | Stale   |
| Body-only in a compiled dependency                                         | Holds     | Stale   |
| Body-only in a source-delivered dependency                                 | Holds     | Weighed |
| Owner-only in a dependency                                                 | Holds     | Holds   |
| Full in a compiled dependency, or a deleted file                           | Stale     | Stale   |
| Full in a source-delivered dependency the workspace's sources never import | Holds     | Holds   |

A weighed change stales the check where the workspace's sources import the path, and holds
otherwise. A change marked by reach is decided by the rows below it, by its reach and where it sits.
The reaches themselves are described in
[How Far One Changed File Reaches](./local-verifying-planning.md#how-far-one-changed-file-reaches).

## A Fixer's Rewrite Is Not a Change

`fix <id>` applies the family's fixer (Prettier `--write`, or `lint-delta/exec.mts --fix`) to the
files the check last failed, and records each file under the key the rewrite left it with, passing
where the fixer's own report of what remains is clean. A lint file whose findings all came from
rules that need no type program, and which drew no finding from one that does, is fixed with
`--program-free`, the tier the check runner runs at `Stop`, so no type program is built for it.

Every rewrite is recorded in `.cache/local-verifying/fixed/` as descending from the blob the fixer
read. A Prettier fix, and almost every ESLint fix, rewrites layout, order and spelling of syntax
without moving a type, so the import closures of the files importing it, and the change-by-change
weighing above, follow the chain back and treat the rewritten file as the one it was. The check
runner records its own `Stop` rewrites the same way.

Two ESLint fixes do move a type, `@typescript-eslint/no-inferrable-types` and `prefer-const`, and a
rewrite that resolved either is weighed like any other edit instead. `TypeMovingFixRules` in
`tooling/monorepo/src/config/local-verifying.mts` declares the set, and at `Stop` one such fix
leaves every rewrite in its workspace unrecorded.

## The Stop Pass and the Commit Leave Verified Files to `local-verifying`

At `Stop` and at a commit the check runner skips ESLint, Prettier or CSpell on any file
`local-verifying` holds a current pass for in that family, at the same content under the same
configuration. It compares neither the import closure nor the fork point: its ESLint tier runs no
rule that needs a type program, and it holds a warning only on a line changed against `HEAD`, which
a line `local-verifying` measured against the fork point already covers. The runner records its own
passes in families `local-verifying` never writes (`lint-program-free` and `jsdoc`) beside the
`format` and `spelling` records `local-verifying` reads back, so a `format` or `spelling` pass the
runner made spares `local-verifying` the same check. `trustLedger: false` in a machine's
`checks.config.local.mts` runs every checker over every file and records nothing;
[Check Schedule Runs](../../workflows/checks/schedule/runs.md#the-ledger-leaves-nothing-checked-twice)
has the whole table.

## Where the Pieces Live

The ledger's code lives in `tooling/agents/src/skills/local-verifying/ledger.mts` (the per-file
ledger, shared with the `Stop` pass), `tooling/monorepo/src/model/imports/import-graph.mts` (the
import graph the lint keys and the weighing read) and `scripts/local-verifying/invalidation.mts`
(the change-by-change weighing), and its records in the gitignored `.cache/local-verifying/`. The
waiver store is the `CheckWaivers` model in
`tooling/monorepo/src/model/local-verifying/check-waivers.mts`.

These models in `tooling/monorepo/src/model/local-verifying/` hold the
[per-spec results](#per-spec-results):

- **`SpecFingerprints`**: computes each spec's fingerprint
- **`SpecRecords`**: reads and writes the pass and coverage records
- **`SpecSelection`**: picks the specs a run skips and the sources it measures, and records what the
  run settled
- **`RunnerInputs`**: lists the files the runner loads for every spec
