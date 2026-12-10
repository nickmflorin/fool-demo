# How `local-verifying` Plans Its Checks

The [`local-verifying`](./local-verifying.md) skill plans the checks a branch's change affects
before it runs any of them. This page describes how that plan is built and run: how the libraries a
check reads are built first, which workspaces and how much of each suite a change selects, when the
root-scope checks widen to CI's scope, and how the lint delta judges a warning. What each result is
recorded against is [The `local-verifying` Ledger](./local-verifying-ledger.md).

## How a Check's Libraries Are Built

`run` builds every stale library a check reads before it runs the check, each as the `build:<lib>`
check the ledger records. The stale libraries are grouped into dependency levels, each library one
level past the deepest of them it depends on, directly or through a workspace that is not being
built. A level builds all at once, and starts only once every build of the level before it has
passed. No library's build configuration declares project `references`, so each `tsc -b` writes only
its own `dist`, and two libraries of one level never write into each other's.

A failed build stops the check at its level: the other builds of that level finish, the next level
never starts, and the check reports `blocked <id>: prerequisite build:<lib> did not pass`. Each
build's report (its heading, its result, and the tail of its log where it failed) prints whole once
that build finishes, so the reports of one level never interleave.

A library is built once per plan, however many checks of one `run` read it. Its build also holds a
lock file in `.cache/local-verifying/checks/`, so a second `local-verifying` process needing the
same library waits for that build and then finds it passing, rather than building into the same
`dist`. The wait does not block the process, so the other builds of a level carry on beside it.

## One Plan per Process

`run` and `fix` plan once, and plan again only after something changed a file the plan was made
from: a check that changed the working tree, a fixer's rewrite, or a library build. A build counts
because a lint check's per-file key digests its import closure, which resolves an import of a
library through the library's `dist`, so a key computed before the build would be stale the moment
it is recorded.

## Several Checks in One Run

`run` given several ids starts at most a limit of them at a time, against the one plan and the one
set of library builds: a library two of them read is built once, where separate `local-verifying`
processes would each wait on the other's lock. The limit is the machine's core count, and
`LARDER_CHECK_WORKERS` sets another count for the shell that exports it. A value that is not a whole
number of 1 or more falls back to the core count, with a warning on stderr.

Each check's report is held and printed whole once that check finishes, and every check runs to its
end whatever another does, so one run reports every failure of the tier. The run exits with the
first failing check's code. A check that changes the working tree marks every check running beside
it as having run on a moved tree, so their results are recorded as stale rather than trusted.

## Static Checks

The static family is a fixed pair, `LocalVerifyingStaticChecks` in
`tooling/monorepo/src/config/checks.mts`, and no posture in the
[check schedule](../../workflows/checks/schedule/index.md) turns either on or off for
`local-verifying`. Each is planned as `static:<check>` where its
[scope](../../workflows/checks/schedule/index.md#the-scope) selects it over the branch's change, and
a third, `static:typecheck-root`, joins them on a condition of its own:

| Check                   | Runs                                    | Selected                                                                                                                                                                                                                                                            |
| ----------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `static:validators`     | Every repository validator              | Always: its scope is `unfiltered`                                                                                                                                                                                                                                   |
| `static:api-structure`  | `yarn workspace api validate:structure` | Under its default `paths` scope, where a file is added to, deleted from or turned into a symlink under the api's `src/`, or `scripts/validate-structure.ts` or `package.json` changes; under `affected`, where the change reaches `api`; under `unfiltered`, always |
| `static:typecheck-root` | `yarn typecheck:root`                   | Where it changes a root config file, or reaches a workspace the root depends on                                                                                                                                                                                     |

`static:typecheck-root` is the one the schedule does not declare, because its project is the config
files outside every workspace, which no workspace owns. A change to one of them selects it, and so
does a change reaching a workspace the root manifest depends on, since those are what the config
files import. `--include static:<check>` forces a check whatever its scope selects, and a check
`local-verifying` plans has to pass.

## Which Workspaces Are Affected

`typecheck` and `test` run for the affected workspaces only, and `bundle` does too once
`--build-apps` asks for it. An application's build produces an artifact no other check in the plan
reads, so it is CI's to run unless a run asks for it by that flag or by `--include bundle:<ws>`.

A workspace is affected when it owns a file the branch changed (committed, uncommitted or untracked)
or holds a file, a source or a spec, that imports a changed file, directly or through other files.
`tooling/monorepo/src/model/imports/source-reach.mts` answers that from the compiler's own module
resolution, and the manifests only narrow whose imports are read: a workspace that does not declare
the owner as a dependency cannot import it. A workspace that depends on the owner and never imports
the changed file is not affected, which is the difference from CI's derivation, the manifest graph
alone, that no local check reads. `all` overrides it to every workspace.

A file in a compiled library reaches every workspace the manifests name as depending on it, since
its consumers import the build output, which the import graph cannot trace back to the file. A spec
is the exception, because no workspace imports one, so it reaches its owner alone. Suite readers
widen the `test` half: a change under `.claude/` or to `CLAUDE.md` belongs to no workspace, and
selects `test:@tooling/agents`, whose suite loads the hooks, the skills and the rule corpus, with no
typecheck beside it. The check schedule's `typecheck` and `test` cells use this selection too, where
the schedule turns them on: a cell that is on hands its work to the skill's `families` command at
its trigger. Only `typecheck` is on by default, at a push to a ready pull request, and `test` is off
at every trigger, per `docs/wiki/reference/workflows/checks/schedule/index.md`.

### Root Manifest Changes

The three root manifests are the exception, and the skill reads them itself.
`tooling/github/src/affected/scripts/affected/exec.mts` marks every workspace affected on any change
to the root `package.json`, `yarn.lock` or `.yarnrc.yml`, which is right for CI and too blunt here:
renaming a workspace rewrites its own descriptor in `yarn.lock` without moving a single fetched
version, and editing a root script changes `package.json` without changing what anything resolves
to. Either one bought every library built, every workspace typechecked and every suite run, for a
change no workspace can observe.

`tooling/monorepo/src/workspaces/root-changes.mts` answers the narrower question by fingerprinting
only the part of each manifest a workspace's checks can see, and the skill selects every workspace
only where that fingerprint moved. Such a move plans every workspace's typecheck, while a suite
nothing else reaches is [left to CI](#suites-left-to-ci). The same fingerprint stands in for the
manifest's blob hash when the skill decides what a change re-stales, so a lockfile the rename
churned neither selects a workspace nor invalidates a check that already passed.

The status line names a manifest it set aside, so the narrowing is never silent:

```text
yarn.lock changed without moving what anything resolves to, so no workspace was selected for it;
--all plans every workspace regardless
```

### How Much of a Suite Is Measured

What `test:<ws>` runs depends on how the change reaches the workspace, and the first row that fits
decides:

| The workspace                                                             | `test:<ws>` runs                                                                                          |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Is named by `--include test:<ws>`, or planned under `all`                 | `test:cov`, the whole suite at the whole bar                                                              |
| Is reached only by a [root or runner change](#suites-left-to-ci)          | Nothing: the check is left to CI                                                                          |
| Holds a changed file and has a `test:cov` script                          | `coverage-delta/exec.mts`: the related specs, measured over the change                                    |
| Holds no changed file and is excluded from related runs                   | Its `test` script over the whole suite, with no coverage                                                  |
| Is reached through changed library files that its related run can follow  | `coverage-delta/exec.mts --dependency`: the specs that import the changed library files, with no coverage |
| Is reached through a deleted library file, or one missing its emitted one | Nothing: the check is left to CI                                                                          |
| Is any other affected workspace                                           | Its `test` script over the whole suite, with no coverage                                                  |

A dependent is excluded from related runs where it is a suite reader of the change, does not run
Vitest, or is reached through a compiled library file with no emitted form, such as a manifest or a
`tsconfig`. No run the plan chooses on its own measures a whole Vitest workspace's coverage. A
workspace whose `test:cov` does not run Vitest runs that whole script where it holds a changed file.

Each way the plan runs a suite, or declines to, has a subsection of its own. One more run covers
part of a suite on the session's judgment rather than the plan's, and is
[A Named-Spec Run](./local-verifying.md#a-named-spec-run). The plan's own are these:

1. **The Scoped Run**: narrows the suite of a workspace holding a changed file
2. **The Related Run of a Dependent**: narrows the suite of a workspace that holds no changed file
3. **The Narrowed Rerun**: narrows a check from its recorded run
4. **The Whole-Suite Fallback**: runs the whole suite where a narrower run cannot answer
5. **Suites Left to CI**: runs nothing here

#### The Scoped Run

`coverage-delta/exec.mts` measures the **files the change can move**: the changed sources, and the
sources an edited or deleted spec imports at either end of the diff, since a spec that stops calling
a function takes that function's coverage down with nothing in the function's own diff. It runs
every spec importing one of those files through `vitest related`, so their coverage is exact rather
than estimated, and it fails on any statement, branch or function in them left uncovered, whatever
threshold the workspace configures. Each Vitest config narrows its `coverage.include` to that set
through `scopedCoverageInclude`, from `@tooling/testing/coverage-scope`, so a scoped run measures a
file only where the full run measures it too. On a failure the check ends by naming each measured
file below the bar, with the lines, branches and functions it misses, so the tail `run` prints is
the list to fix rather than the bottom of a coverage table.

Where the change deletes a source or a code test helper, every spec left importing a missing module
joins the run, because `vitest related` never reports that failure. A suite input is never handed to
`vitest related`, so an [additive manifest edit](#the-whole-suite-fallback) that leaves nothing else
to relate runs no spec and passes.

A run with files to measure can pass and still write no coverage report, because no spec reaches
them. The check then runs one spec that is not an integration spec, with coverage over the same
files, and [takes the whole suite](#the-whole-suite-fallback) only where that run writes no report
either.

#### The Related Run of a Dependent

A dependent that holds no changed file runs `vitest related` over the changed files of the libraries
it depends on, so only the specs whose imports reach those files run, and it measures no coverage
because nothing in the dependent changed. A suite input among those files, such as a library's
manifest, is not handed to the run. How the run reaches the other changed files depends on how the
library is delivered:

1. **A source-delivered library**: the dependent's imports already resolve to the library's source,
   and Vitest follows them
2. **A compiled library**: the dependent's imports resolve to `dist`, which Vitest cannot follow
   back to the changed source, so the run passes a config written under
   `.cache/local-verifying/related-configs/` that extends the dependent's own and aliases each
   compiled dependency, direct or transitive, to its `src`, with a `~/` import resolved against the
   importing package's own `src`. Local verification therefore tests a dependent against the
   library's source where CI tests it against the built output, the same code for a `tsc` build

The planner follows a compiled library's changed source to its `dist` declaration, in the `esm` or
`cjs` build (a dependent's TypeScript may resolve either), and keeps a dependent only where its
import graph reaches one. A dependent whose related run cannot follow the change is
[left to CI](#suites-left-to-ci).

#### The Narrowed Rerun

Every test command writes Vitest's JSON report beside its console output, and the check's record
keeps what the next run of a scoped check needs. That run narrows from the recorded run only where
the recorded run is usable, which takes all of these:

- It passed, or it failed and recorded a failed spec, or a coverage gap on a source that still
  exists, so a run that crashed is not usable
- It ran a command of the same scope as the planned one, so neither a run planned from another base
  nor a whole `test:cov` counts
- It was not a [named-spec run](./local-verifying.md#a-named-spec-run)
- The tree it ran over can still be read, and every spec it failed still exists

Where the recorded run is not usable, the check narrows from the record's last pass, `passed`,
provided that pass ran a command of the same scope. A recorded run whose tree can no longer be read
is the exception, and the pass does not stand in for it. A run narrowed from the last pass takes no
failed spec and no short file from it.

A narrowed run takes the specs that failed, with the specs reached by the workspace's own files
changed since the run it narrows from, by the files that run found short and by the library files
the check is handed. It measures coverage over the sources the branch's scoped run measures that are
either short or moved by those later changes. Its record carries `narrowedFrom`, the timestamp of
the run it narrows from, so the ledger shows what a pass rests on.

Where a narrowed run has no file to relate, as after a pass with nothing changed since, the check
runs the branch's scoped run. It takes the whole suite instead only where the branch calls for it
and that scoped run has no file to relate either. A check with no run to narrow from is planned from
the whole branch.

#### The Whole-Suite Fallback

A scoped or narrowed run takes the whole suite where a changed file can change what any spec
reaches. The `SuiteChange` model judges that over the workspace's own files changed since the run
the check [narrows from](#the-narrowed-rerun), and over the branch's changed files only where there
is none. These changes call for the whole suite:

- **A suite input**: the workspace's manifest, a `tsconfig` file, a runner config other than
  `vitest.integration.config.*`, a setup file or a `.cjs` file, apart from an additive manifest edit
- **A test-support file the run cannot follow**: under a `tests/`, `test/` or `__mocks__/`
  directory, a data fixture, a file under `__mocks__/`, or a code helper that no spec imports or
  that the runner loads
- **A deletion the runner loses**: a deleted source or code helper that a runner config names, or
  any such deletion where a file the runner loads imports a module that is missing

An additive manifest edit changes and removes nothing in the workspace's own `package.json`. It only
adds dependencies of any kind or scripts, or adds `bin` entries or export subpaths to a map the
manifest already has. The exception never reaches a tooling workspace, where every manifest edit
takes the whole suite.

The fallback is a `vitest run` over the workspace's whole suite, which measures coverage over the
files the branch's scoped run measures and fails on anything uncovered there. It measures no
coverage where that set is empty. A check also takes it where a run that wrote no coverage report is
followed by [one spec](#the-scoped-run) that writes none either. That last fallback runs every spec,
while any other one can skip specs and reuse recorded coverage as
[Per-Spec Results](./local-verifying-ledger.md#per-spec-results) describes.

#### Suites Left to CI

The planner marks a suite that it hands to CI as `left-to-ci`, with its reason. `next` never offers
such a check, `status` names it on its `left to CI:` line, and the verdict counts it as neither
pending nor failing. A workspace is left to CI only where it holds no changed file and is not a
suite reader of the change, and one of these holds:

- **Its related run cannot follow the change**: a changed library file it reaches was deleted, or
  has no emitted file on disk
- **A root manifest change alone reaches it**: the change moves what every workspace resolves
- **A shared runner module alone reaches it**: the module is one that `SuiteInputs`, in
  `tooling/monorepo/src/config/local-verifying.mts`, lists, such as the worker cap or the coverage
  scope of `@tooling/testing`

`--include test:<ws>` or `--all` turns such a check back into the whole `test:cov`. The planning of
the typecheck, lint and build checks does not depend on whether a suite is left to CI.

A workspace that holds a changed file still runs over it where its related run cannot follow its
dependencies, which a library file with no emitted form also causes. The specs reaching only those
library files are left to CI: `status` names the check on its `left to CI:` line beside the check's
own state, and the mark records the reason. A [scoped run](#the-scoped-run) and a
[related run](#the-related-run-of-a-dependent) also leave to CI the effect of a root manifest change
that moves what every workspace resolves, and of a changed shared runner module that the run's
workspace depends on. `status` and the mark name those files in the same way, and the check's one
reason joins every part that its run leaves to CI.

#### What the Narrowing Gives Up

The narrowing gives up coverage an unchanged source loses through a changed one: a changed module
that stops calling a function in a file the branch did not touch drops that function's coverage, and
the untouched file is not in the measured set. The whole-suite fallback gives up the same, since it
measures no file outside that set. CI runs every `test:cov` in full, so the pull request's checks
report that gap.

### How Far One Changed File Reaches

For each file the branch changed, the planner asks which workspaces could have a check that now
gives a different answer. That answer is the file's **reach**, and two terms describe it. The
**owning workspace** is the one whose directory holds the file: `ui/base/src/styles/containers.css`
belongs to `@ui/base`. Its **dependents** are the workspaces that import from it, directly or
through another, which for `@ui/base` are the frontends that render its components.

A file has one of four reaches, narrowest first:

| Reach        | The change                                                                      | Owning workspace runs | Each dependent runs |
| ------------ | ------------------------------------------------------------------------------- | --------------------- | ------------------- |
| `none`       | Comment text only                                                               | Nothing               | Nothing             |
| `owner-only` | An edited stylesheet, image or font, or a spec unless only its comments changed | Typecheck and suite   | Nothing             |
| `runtime`    | Statements inside functions whose types are written out                         | Typecheck and suite   | Suite only          |
| `full`       | Anything else, and every case the classifier cannot decide                      | Typecheck and suite   | Typecheck and suite |

A workspace runs whichever of the two checks its manifest carries. It also runs the union of what
the changed files select, so one `full` file among ten `owner-only` ones still selects every
dependent's typecheck and suite.

`runtime` is the reach that matters most in a shared library. A class string changed inside a
component annotated `ReactElement`, or a branch rewritten inside a function with a written return
type, changes what the code does and nothing an importer's compiler reads of it: the declared
surface of the file is the same text. The dependents therefore run their suites, which can observe
the behavior, and skip their typecheck, which cannot. An edit inside a function whose return type is
inferred stays `full`, because its body is what decides its type.

`owner-only` covers what a bundler reads and neither a typecheck nor a suite does. A module imports
a stylesheet or an image by path, the compiler types that import through an ambient wildcard
declaration, and a test runner stubs it, so an edit to one changes no type program and no test
result downstream. A stylesheet or an image that was added or deleted is `full` instead, since a
path appearing or disappearing changes what an import resolves to. A spec is `owner-only` however it
changed, unless only its comments did, because no workspace imports another's spec.

The status line says how many files were set aside at each reach, and names the workspaces that run
their suites alone:

```text
base 0ddd8674e · 7 changed (2 body-only, 4 owner-only) · affected: kitchen, @ui/base
suites only: kitchen — the change upstream of them moved no type they read, so their
typecheck is not planned; --all plans it regardless
```

The classifier is
`tooling/agents/src/skills/local-verifying/scripts/local-verifying/change-content.mts`, which
compares the file at the base against the file at the snapshot. Whatever it cannot decide resolves
to `full`, so the direction it errs in is the one that runs the check.

An application's build is the one workspace check the narrowing does not reach. A bundler consumes
the stylesheets and the function bodies a typecheck cannot see, so under `--build-apps` every
application downstream of a change that is not comment-only builds, whatever reach the change was
given. What a default run gives up is therefore a bundler-only failure downstream: a stylesheet
whose syntax no longer parses surfaces first in the build of an application consuming it. CI runs
that build on every ready pull request, so the cost is learning about it there unless the run asked
for `--build-apps`.

Only the workspace selection narrows. Prettier, the lint delta and the spelling check read the whole
changed set, because each of those reads the text that moved whatever it compiles to.

## Root Scope Widens to CI's When a Root Input Moves

CI's `static` job runs `yarn eslint:root` and `yarn prettier:root` over the files outside every
workspace, and each workspace's lint runs its own Prettier check. A root lint or Prettier input
selects all of them, so CI then checks every tracked file. Locally both stay scoped to the changed
files until the branch moves an input that changes what they report for files it never touched. Then
`prettier:repo` joins the plan at CI's full scope, and `lint-broad:root` joins it at the scope of
the root lint of CI's `static` job alone, every file outside a workspace. The per-workspace lint
jobs a root lint input also selects in CI are not planned, and `--include lint-broad:<ws>` adds one.
Each check widens on its own inputs:

| Check             | Widens when the branch changes                                                                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lint-broad:root` | A root `eslint.config.js`, `.cjs` or `.mjs`, anything under `tooling/eslint/`, the root `eslint:root` scripts, or a resolved `eslint`-named or `typescript` version in `yarn.lock` |
| `prettier:repo`   | `.prettierrc.yaml`, `.prettierignore`, anything under `tooling/prettier/`, the root `prettier` and `prettier:root` scripts, or a resolved `prettier`-named version in `yarn.lock`  |

A lockfile change that moves none of those versions widens nothing.
`tooling/monorepo/src/workspaces/root-changes.mts` owns the condition, and the `prefer-narrow-lint`
hook reads the same module through `tooling/agents/src/checks/root-scope.mts`: under the same
inputs, measured from the merge base with `origin/main`, the hook steers a session's uncached
root-scope lint to the same cached command. `local-verifying` measures from its resolved base
instead and also plans `lint-broad:root` on `--include`, so the two can disagree on a stacked branch
or under `--base`.

`--since <sha>` moves the base to that commit, which has to be an ancestor of `HEAD`, so a follow-up
round on a long branch plans from the commits it added rather than from the whole branch. A round of
review answers then reaches the workspaces those answers touched rather than every workspace the
branch as a whole reaches. A merge of the base after the since point brings in files the branch
never changed, so the plan keeps only the paths the branch changed itself: those of its non-merge
commits after the point that the base does not already hold, and any uncommitted or untracked work.
A base ref that cannot be resolved leaves the plan unfiltered.

The since point enters every fingerprint the base already did, so a since pass and a whole-branch
pass never match each other, and the mark a since pass records carries the point and the gap
"covered the commits since <sha> only", which the push gate reports and the git hooks' trust never
skips past. A since point `HEAD` no longer descends from, after a rebase, covers nothing, and the
gate says so.

`lint-broad:root` blocks on errors only, because an error is what fails `eslint:root` in CI and the
shared configuration enables no rule at `warn`. It runs through the ESLint cache, which a
configuration change drops wholesale: the first run after the change lints every root file, and each
later invocation re-lints only what changed.

`prettier:repo` runs CI's Prettier check through Prettier's own cache, keyed by each file's content,
the resolved options and the Prettier version, so a re-run reads only the files that changed. A
recorded pass also outlives a change to the tree where Prettier could not report differently:
Prettier formats each file without reading another, so the pass holds while no Prettier input has
moved and every file changed since it has a `prettier:changed` pass of its own.

## The Per-Workspace Broad Lint Is Opt-In

`lint-broad:<ws>` runs `eslint:cached` over an entire workspace, which builds a type-aware program
across every file it owns. That is minutes of wall-clock bought by a change to four files, and the
`lint` family has already linted those four with the same rules. So it is never planned on its own:
`--include lint-broad:api` adds it for one workspace when that is the question being asked.

What the default gives up is a finding in a file the branch did not touch, such as a changed export
that breaks a type-aware rule in a consumer elsewhere in the same workspace. CI's per-workspace lint
job still catches it, so the cost is learning about it on the pull request rather than before the
push. A branch whose change is the kind that reaches other files (an export removed, a type
narrowed, a shared config edited) is the case for passing the flag.

## Spelling Blocks Here on Every Word in a Changed File

`spelling:changed` runs CSpell over the changed files and fails on an unknown word. CI lints the
changed files too, and fails only on an unknown word in a line the pull request changed, so a word
on an untouched line of a changed file passes CI. The check runner's `Stop` pass holds the turn on
the same findings, and the commit's checks refuse on them, on a machine whose `cspell` cells are on
at those triggers. So this check is the one place every unknown word in a changed file stops a
branch regardless of how a machine is scheduled. The ladder for resolving one is
[Spelling](../../../practices/code-quality/guardrails/spelling.md).

## Warnings Are Judged at the Fork Point

`lint-delta/exec.mts` sorts every report on a changed file into one of these kinds:

| Kind                                                                                  | Blocks |
| ------------------------------------------------------------------------------------- | ------ |
| An error, on any line                                                                 | Yes    |
| A warning from a rule exempt on changed lines, on any line                            | No     |
| A warning on a line the branch added or modified, outside a layout-only hunk          | Yes    |
| A warning in a layout-only hunk, beyond the count the rule reported there at the fork | Yes    |
| A warning in a layout-only hunk, within the count the rule reported there at the fork | No     |
| A warning on an untouched line the rule did not report at the fork point              | Yes    |
| A warning on an untouched line the rule already reported there                        | No     |

A warning on a modified line blocks even when it predates the branch, because
[ESLint](../../../practices/code-quality/guardrails/eslint.md) holds new and modified code to every
rule as though it were an error. The exceptions are a warning from
[a rule exempt on changed lines](../../workspaces/tooling/eslint/index.md#rules-exempt-on-changed-lines),
which never blocks, and a layout-only hunk, one whose old and new text hold the same code tokens
once whitespace, comments, trailing commas, parentheses around a string and the `+` joints of a
string chain are set aside, so that a re-indent, a rewrap or a split string changes no token. Such a
hunk is judged by count: each warning of a rule in it is cleared by one the rule reported in the
fork-point lines the hunk replaced. The last four rows lint the file's fork-point text in a separate
process, and an untouched line is mapped back through the diff's hunks to the line it was.

## The Lint Delta Runs Without ESLint's Cache

ESLint keys its cache on a file's text and the resolved configuration, and on nothing the file
imports, so a type-aware finding (the `no-unsafe-*` family, `no-unnecessary-condition`) can outlive
the edit to another file whose types produced it. The ledger keeps a lint result per file, keyed on
the changed files its imports reach as well as its own text, so the only files a run re-lints are
the ones whose key moved. ESLint's cache could only ever hit on such a file when its text held still
while something it imports changed, which is the result that cache replays wrongly, so
`local-verifying` always passes `--exact` to `lint-delta/exec.mts`.

The lint delta is a changed-file check rather than the authority, and CI's own per-workspace lint is
the authority. `exact-lint` discards the recorded lint results before the plan is read, for a run
that has to re-lint every changed file whatever the ledger holds.

## Where the Pieces Live

The planner, runner and ledger are the entry folder
`tooling/agents/src/skills/local-verifying/scripts/local-verifying/`, whose `exec.mts` runs the
command and whose neighbors are one per concern: the plan and the files it is cut into, the library
builds and the lock a build holds, the plan one process holds, the checks of one `run`, the check
records and the status table. The import graph and each workspace's source reach sit at
`tooling/monorepo/src/model/imports/`. The lint delta and the coverage delta are the entry folders
`scripts/lint-delta/` and `scripts/coverage-delta/` beside it, and the ledger, the marks, the record
schema, the failed-spec report and the `dist` layout both entries read sit at
`tooling/agents/src/skills/local-verifying/`. The change classifier that sets each reach
(`scripts/local-verifying/change-content.mts`) sits in the entry folder, and the root-scope
condition the `prefer-narrow-lint` hook shares (`root-scope.mts`) sits under
`tooling/agents/src/checks/`. The narrowed root-manifest fingerprint is
`tooling/monorepo/src/workspaces/root-changes.mts`.

The coverage delta asks these models in `tooling/monorepo/src/model/local-verifying/` what to run:

- **`SuiteChange`**: decides between a scoped run and the whole suite
- **`PriorSuiteRun`**: narrows a rerun from the recorded run, or from the record's last pass
- **`SpecSelection`**: picks the specs a run skips from their
  [per-spec results](./local-verifying-ledger.md#per-spec-results)

`SuiteChange` asks `PackageJsonChange`, in `tooling/monorepo/src/model/package-json/change.mts`,
whether a manifest edit only adds. `SuiteChange` shares the `RunnerInputs` model, which lists the
files the runner loads for every spec, with the `SpecFingerprints` model that keys each spec's pass.
