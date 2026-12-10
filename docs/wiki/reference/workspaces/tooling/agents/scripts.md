# Scripts

This page describes the scripts `@tooling/agents` declares, what each one does, and which of them
run in CI.

## The Script Surface

Its package-specific scripts are `test` and `test:cov`, both Vitest, and `typecheck`, which runs
`tsc` against the package's own `tsconfig.json`. `test:integration` runs
`vitest run --config vitest.integration.config.mts` over the specs the unit config excludes. Its
suites, `tests/skills/wrapping-strings/strings-reflow/*.integration.test.mts`, check the
strings-reflow steps against Prettier's real line breaking, where the unit specs use a formatter
that returns its input unchanged. The rest are the commands the table below lists, and the root
manifest delegates many of them by name, so `yarn rules:build` from the root and
`yarn workspace @tooling/agents rules:build` are the same run:

| Script                            | What it does                                                                                                                                                                                                                                                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `context-budget:report`           | Measures and prints what the rule corpus costs a session; writes nothing, fails nothing                                                                                                                                                                                                                         |
| `context-budget:record`           | The same measurement, writing the ledger                                                                                                                                                                                                                                                                        |
| `agents:check`                    | Validates every agent definition's pin and tier frontmatter; fails on any it refuses                                                                                                                                                                                                                            |
| `bulk-edit`                       | Sets, clears or reports this checkout's bulk edit mode (`prose`, `code`, `off`, `status`), which the hook dispatcher reads ahead of `BULK_EDIT_MODE`.                                                                                                                                                           |
| `comments:reflow`                 | Rewraps, expands and queues the comments an inventory lists, for the `normalizing-comments` skill; `--dry-run` reports and `--apply` writes.                                                                                                                                                                    |
| `comments:title-refs`             | Lists the test titles ending in a tracker reference, then removes only that trailing reference from each queued title, for the `normalizing-comments` skill                                                                                                                                                     |
| `context-budget:compare`          | The budget delta between two checkouts, as CI reports it on a pull request                                                                                                                                                                                                                                      |
| `changed-lines`                   | Writes the changed-lines document for a base ref from git's rename-aware diff, for the files `--files-from` lists; CI's spelling step reads it                                                                                                                                                                  |
| `classify-review-files`           | Classifies the files a review's commit range changed under the review config and writes the classification, the per-reader file lists and diffs and the summary, for the `pr-reviewing` skill                                                                                                                   |
| `collect-feedback`                | Prints one JSON inventory of a pull request's feedback items, unanswered ids and notes, for `--pull-request`                                                                                                                                                                                                    |
| `compose-review`                  | Merges a pull request's rules, lens and correctness parts, and any items the developer requested, into one composed item list written to a file, and records the `composed` step; refuses a correctness draft no `feedback-triager` returned in the session, and never posts, for the `pr-reviewing` skill      |
| `write-review-selection`          | Resolves a review's rule selection from its changed-file list, or from `--classification`, and the include, exclude and preset lists, and writes its provenance to a file, for the `pr-reviewing` skill                                                                                                         |
| `submit-review`                   | Reconciles a pull request's review ledger with GitHub and creates, holds or submits one review through the recorded posting route, for the `pr-submitting-review` skill                                                                                                                                         |
| `clear-ledger-quarantine`         | Clears the quarantine marker on a pull request's review ledger once the developer has checked what is already posted, for the `pr-submitting-review` skill                                                                                                                                                      |
| `repair-duplicates`               | Finds the duplicates of the signed-in account's own writes on a pull request and removes the repeated copy through the recorded posting route, or rewrites one it cannot remove to a pointer at the copy kept; `--dry-run` prints the plan and writes nothing, for the `pr-submitting-review` skill             |
| `reconcile-reviews`               | Brings a pull request's review ledger level with GitHub without starting a review round, for the `pr-reconciling-reviews` skill                                                                                                                                                                                 |
| `deprecated-local-config:convert` | Rewrites the main checkout's local settings that are in a deprecated form into the form the tooling reads, and deletes the local review config file that nothing reads; `--dry-run` prints the plan and writes nothing                                                                                          |
| `docs:check-schedule`             | Generates the check-schedule page's tables; `--check` fails on drift instead                                                                                                                                                                                                                                    |
| `docs:feedback-rubric`            | Generates the feedback rubric the classifying prompts read; `--check` fails on drift instead                                                                                                                                                                                                                    |
| `docs:hook-overrides`             | Generates the hook-override page; `--check` fails on drift instead                                                                                                                                                                                                                                              |
| `docs:hooks`                      | Generates the hooks page's registration tables; `--check` fails on drift instead                                                                                                                                                                                                                                |
| `docs:rule-scope`                 | Generates the rule-scope page; `--check` fails on drift instead                                                                                                                                                                                                                                                 |
| `docs-syncing-plan`               | Reports where a committed plan stands and applies the confirmed edits, for the `docs-plan-status` and `docs-syncing-plan` skills                                                                                                                                                                                |
| `docs-writing-design:scaffold`    | Creates a plan, spec, decision record or spike from the template of the skill that writes it, named from its subject and the date, for the design-document skills `docs-writing-design` routes to                                                                                                               |
| `improve`                         | Runs the `improve` plugin's CLI: `yarn workspace @tooling/agents improve <args>`                                                                                                                                                                                                                                |
| `integration:affected`            | Answers whether a change reaches a workspace's integration suite, or which of a set of legs it reaches, for CI's `integration` job                                                                                                                                                                              |
| `jsdoc:changed`                   | Checks every JSDoc block a branch changed against its leaf's shape; fails on any finding                                                                                                                                                                                                                        |
| `jsdoc:inventory`                 | Lists every JSDoc block a branch added or touched, for the `rewriting-jsdoc` skill's branch mode                                                                                                                                                                                                                |
| `jsdoc:sweep`                     | Cuts a scope's JSDoc blocks into `jsdoc-rewriter` shards and briefs, for the `rewriting-jsdoc` skill's sweep mode.                                                                                                                                                                                              |
| `lint-delta`                      | Prints the warnings on lines a branch changed, from ESLint's report, and writes the changed-lines document the lint action's gate reads                                                                                                                                                                         |
| `local-verifying`                 | The `local-verifying` skill's planner and runner, which the skill's procedure calls                                                                                                                                                                                                                             |
| `move:paths`                      | Moves files or folders with `git mv` and repoints every importer, manifest path and document                                                                                                                                                                                                                    |
| `pr-addressing:noticed-feedback`  | Prints the unanswered feedback on a pull request grouped by origin, each group with the policy `afterPush.feedback` of `pr-workflow.config.mts` gives it, `never` groups included, for the `pr-addressing` skill                                                                                                |
| `pr-attention`                    | Runs the owner-aware state check on a pull request: `check` prints the steps and obligations it finds, `defer` closes an obligation with a reason, and `release` ends the calling session's ownership, for the `pr-attention` hook and the skills that own a pull request                                       |
| `pr-feedback`                     | Posts one `reply`, `comment` or `edit` on a pull request through the recorded posting route, and records a posted `/reviewing` comment as the review claim of a review in progress, for the `pr-feedback` skill                                                                                                 |
| `review-claim:skip`               | Records, for a review in progress, that a pull request's `/reviewing` claim was skipped and the reason, for the `pr-reviewing` skill                                                                                                                                                                            |
| `pr-managing:base-ci`             | Prints the result of the CI run on one commit of the base, for the `pr-managing` skill's `land` action                                                                                                                                                                                                          |
| `pr-managing:close-session`       | Closes the background session of a name: stops it with `claude stop` where it is still running, removes it with `claude rm`, and reports a removal Claude Code refuses over unpushed commits, which leaves the session stopped                                                                                  |
| `pr-managing:overlap`             | Prints the files each pair of the named pull requests shares, for the `pr-managing` skill's `land` action, and for each pull request stacked on another named one, the files the lower one's open findings touch that the upper one changes                                                                     |
| `pr-managing:plan`                | Prints the operation plan for the named pull request units: the cap, the units that start now, the units that queue with the reason each waits, the units another live session holds, and the writing units of another author's pull request, which it never schedules                                          |
| `pr-managing:release-writer`      | Removes a `pr-writer` agent's worktree and scratch branch once origin holds the head the agent reported, and keeps and names both otherwise                                                                                                                                                                     |
| `pr-managing:prepare-run`         | Prepares the reviews of several pull requests in one call: plans the run, reads the shared corpus once and prints each pull request's reader prompts, for the `pr-managing` skill                                                                                                                               |
| `pr-managing:review-plan`         | Runs `pr-managing:plan --reviews`, the review view of the operation plan: the shape (`single`, `sessions`, `agents` or `pool`), the cap, each review's reader passes and the queue the reviews of several pull requests run under, for the `pr-managing` skill                                                  |
| `pr-managing:state`               | Prints one state per named pull request: head, base, draft, author, conflict with the base, checks, unresolved threads, the branch's worktree and the sessions holding it                                                                                                                                       |
| `pr-managing:status`              | Records, drops and shows the rows of an orchestrating session's status file, which the progress panel reads                                                                                                                                                                                                     |
| `pr-managing:streams`             | Selects open pull requests whatever their author, groups them into streams and prints the session outcome for each stream, for the `pr-managing` skill                                                                                                                                                          |
| `pr-managing:sync-worktree`       | Resets a branch's worktree to origin where it holds no uncommitted work, no unpushed commit and no live session, and reports why it did not otherwise                                                                                                                                                           |
| `pr-merging:gate`                 | Prints the merge gate's verdict, the head it read and every hold on one pull request, for the `pr-merging` skill                                                                                                                                                                                                |
| `pr-rebasing:conflicts`           | Trial-merges a base into a branch, resolves a paused rebase's mechanical conflicts, and prints the residue's briefs with each conflicting hunk in context, writing both whole sides to files the briefs name, for the `pr-rebasing` skill                                                                       |
| `pr-rebasing:replay`              | Decides whether a pull request is rebased, by replay or in a writer, and replays a clean one onto its base with one leased push, naming the worktree to bring level, for the `pr-rebasing` skill                                                                                                                |
| `sessions:release`                | Ends the calling session's claim on the named pull requests, until the session changes one of their branches again, for a session that holds a claim                                                                                                                                                            |
| `sessions:rescue`                 | Pushes the unpushed commits of a branch's idle worktree and snapshots its uncommitted work to a rescue ref, or lists the rescue refs, for a session that must keep that work from being lost                                                                                                                    |
| `pr-rebasing:scope`               | Prints whether a rebased branch is verified or left to CI, from the base's change and the branch's import closure, for the `pr-rebasing` skill                                                                                                                                                                  |
| `pr-rebasing:streams`             | Selects open pull requests, groups them into streams and prints the session outcome for each stream, for the `pr-rebasing` skill                                                                                                                                                                                |
| `pr-reviewing:base-change`        | Prints the verdict for a review whose head or base moved before it posted, with the facts that decided it and the files of the delta, for the `pr-reviewing` skill                                                                                                                                              |
| `pr-reviewing:prepare-review`     | Prepares one pull request's review in one call and prints each reader's prompt ready to launch, for the `pr-reviewing` skill                                                                                                                                                                                    |
| `pr-reviewing:reader-drafts`      | Writes a review's rules and lens sets from the drafts block that ends the report of each reader named with `--reader <name>=<agentId>`, numbering and rating each draft, and refuses to write when a named agent is unknown or a block is missing or invalid, for the `pr-reviewing` skill                      |
| `pr-reviewing:stale-definitions`  | Prints each review agent whose definition the session loaded differs from the checkout's, with the kind of difference and the path of the current file, for the `pr-reviewing` skill                                                                                                                            |
| `pr-reviewing:resume-review`      | Reads a stopped review's record, refuses where its pinned head moved or a plan file is gone, records the resumption and prints each reported reader, each owed reader's prompt file and the coverage call to run, for the `pr-reviewing` skill                                                                  |
| `pr-reviewing:stop-review`        | Writes a review's stop notice, record, reader files and handoff where a reader is still owed, records the stop and prints the `pr-feedback` call that posts the notice, for the `pr-reviewing` skill                                                                                                            |
| `pr-surveying:rereviews`          | Prints the re-review queue: the open pull requests of other authors the signed-in user reviewed, as a table with each commit's subject, each verdict and each answered thread, or as one JSON document with `--json`, and writes that document to a file with `--document <path>`, for the `pr-surveying` skill |
| `pr-watching-ci:policy`           | Prints whether a push to an open pull request is followed by a CI watch, as `auto`, `ask` or `never`, from the `afterPush.ci` setting of `pr-workflow.config.mts`, for the `pr-fixing-ci` skill                                                                                                                 |
| `pr-watching-ci:watch`            | Prints one line per event of the watched pull requests' CI runs until every one settles, for the `pr-watching-ci` skill                                                                                                                                                                                         |
| `prose:sweep`                     | Cuts a scope's markdown pages into `prose-rewriter` shards and briefs, pairing each rule with its wiki twin, for the `rewriting-prose` skill                                                                                                                                                                    |
| `refactor:sweep`                  | Records the base commit, runs a codemod once, and cuts a scope's files into area shards under the code profile, for the `refactoring-at-scale` skill                                                                                                                                                            |
| `root-scope`                      | Answers whether the branch moved a root lint input, for the lint hook                                                                                                                                                                                                                                           |
| `rules:build`                     | Generates both corpora's mirrors; `--check` fails on committed drift, warns on local                                                                                                                                                                                                                            |
| `rules:bundle`                    | Bundles the rules a set of changed paths, or a `--classification` file's reader, attaches, for the `pr-reviewing` skill                                                                                                                                                                                         |
| `rules:check`                     | Validates the library, index, wiki twins and mirror; a local rule only warns                                                                                                                                                                                                                                    |
| `rules:reach:check`               | Fails on a rule a file read attaches that the context budget's file types never reach                                                                                                                                                                                                                           |
| `rules:mirror-ceiling:check`      | Fails on a tracked path whose matched Copilot mirrors total more than `CopilotMirrorCeilingBytes`                                                                                                                                                                                                               |
| `rules:cost`                      | Lists every committed rule largest first, with its tokens, tier, operations and reviews                                                                                                                                                                                                                         |
| `rules:coverage`                  | Checks from the session's transcripts that each reviewer read its rule chunks, and records a pass, for the `pr-reviewing` skill                                                                                                                                                                                 |
| `rules:diff:dismiss`              | Dismisses a rule-diff finding until the file is committed, in the dismissal log kept apart from the verdict cache                                                                                                                                                                                               |
| `rules:doc-debt`                  | Prints the session's doc-debt ledger grouped by file, or clears an agent's lines                                                                                                                                                                                                                                |
| `rules:governing`                 | Lists the rules a write can be held or advised on, and with `--held` the whole-file holds                                                                                                                                                                                                                       |
| `rules:loading`                   | Measures what the rules cost to attach, hold and read from the session transcripts                                                                                                                                                                                                                              |
| `rules:preserve`                  | Lists the fences, code spans, numbers, headings and limiting words a rule lost against a ref                                                                                                                                                                                                                    |
| `rules:repin`                     | Sets a rule's wiki page Rule-sync marker to the digest of the rule's current body                                                                                                                                                                                                                               |
| `rules:scaffold`                  | Creates every face of a new rule, or audits the existing set                                                                                                                                                                                                                                                    |
| `sessions`                        | Lists the session ledger: which session is working in which checkout                                                                                                                                                                                                                                            |
| `settings:check`                  | Holds the committed Claude settings to the hook-override registry and the workspaces                                                                                                                                                                                                                            |
| `skills:packaging:check`          | Holds every committed skill to its packaging invariants                                                                                                                                                                                                                                                         |
| `skills:pr-reviewing:check`       | Holds the `pr-reviewing` skill's steps and focus corpus to the repository                                                                                                                                                                                                                                       |
| `split:branches`                  | Splits one branch into several through git's object store: classify, build and verify                                                                                                                                                                                                                           |
| `strings:reflow`                  | Splits and packs the strings and test titles past 100 columns into `+` chains with a proven-identical value, for the `wrapping-strings` skill                                                                                                                                                                   |
| `sweeps:ledger-merge`             | Merges each shard's `ledger.tsv` under a sweep's `--out` directory into the top-level ledger                                                                                                                                                                                                                    |
| `sweeps:prove`                    | Proves the working tree's changed files against a base (syntax tree, strings, YAML and markdown invariants), for a sweep's check after each shard                                                                                                                                                               |
| `validators`                      | Runs every repository validator; the schedule's `validators` check runs it                                                                                                                                                                                                                                      |
| `workspaces:globs:check`          | Holds each rule bound by sub-type, framework or dependency to the workspaces its basis names                                                                                                                                                                                                                    |
| `worktrees:prune`                 | Reports the worktrees whose branch has merged; `--remove` removes them, and `--discard-ignored` beside it removes one holding ignored files nothing restores                                                                                                                                                    |

## Classifying a Review's Files

`classify-review-files` decides what each reader of a review reads, and `rules:bundle` and
`write-review-selection` take its output through `--classification` in place of a changed-file list.
Three subjects follow:

1. **`classify-review-files`**: classifies the changed files and writes the files the readers read
2. **`rules:bundle` flags**: bundle a reader's rules from a classification
3. **`write-review-selection` flags**: record the selection from a classification, or the empty
   selection with `--none`

### `classify-review-files`

A review runs three checks: the rules check, the lenses and the correctness check. Each is on or off
for one review, and each has its own test scope, `none`, `triggered` or `all`, which says which
changed test files it reads. The lenses also have a mode, `inline` or `agents`, and refutation is on
or off. The review config, the `review` key of `pr-workflow.config.mts` overridden by a machine's
`pr-workflow.config.local.mts`, gives each setting a value or leaves it as `'ask'`.

The script classifies the files a review's commit range changed under the resolved checks, writes
the classification files and the diffs to `--out`, prints the summary, and exits. The flags are:

| Flag                                 | Required | What it sets                                                                                         |
| ------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------- |
| `--base <sha>`                       | Yes      | The base commit of the range the review reads                                                        |
| `--head <sha>`                       | Yes      | The head commit of the range the review reads                                                        |
| `--out <dir>`                        | Yes      | The directory the classification files are written to                                                |
| `--checks <list>`                    | No       | The checks this review runs, a comma list of `rules`, `lenses` and `correctness`; the others are off |
| `--tests <spec>`                     | No       | One test scope for every check, or comma-separated `<check>:<scope>` pairs                           |
| `--lenses <mode>`                    | No       | How the lenses are read, `inline` or `agents`                                                        |
| `--refutation <on\|off>`             | No       | Whether the findings are put through refutation                                                      |
| `--cut-file <path>`                  | No       | A file of paths, one per line, that the review leaves out to fit its size ceiling                    |
| `--delta-file <path>`                | No       | A file of paths, one per line, naming the only changed files in scope; the rest are left out         |
| `--propose-cut <path>`               | No       | The file a proposed cut is written to, one path per line, lowest risk first                          |
| `--fit-bytes <bytes>`                | No       | The diff size the proposed cut fits under in place of the reader ceiling; only with `--propose-cut`  |
| `--pass-file <path>`                 | No       | The record of the review's passes, which the run reads and appends a pass to                         |
| `--include`, `--exclude`, `--preset` | No       | The rule selection a cut proposal is sized against, as the bundler takes them                        |
| `--fall-back`                        | No       | Gives each setting the config leaves as `'ask'` that no flag answers a fallback value                |

A flag settles its setting over the config. Where the config leaves a setting as `'ask'` and no flag
answers it, the script exits with status 2 and names each such setting with the flag that answers
it. With `--fall-back`, each such setting takes the committed config's value, or the built-in
default where that is `'ask'` too, and the script prints one line per setting that fell back.

The script writes every output file on every successful run, including for a check that reads no
test file, whose list and diff are then empty:

| File                                                        | Holds                                                                                              |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `classification.json`                                       | The classification and the resolved checks, which `rules:bundle` and `write-review-selection` read |
| `checks.json`                                               | The resolved checks, never holding `'ask'`, and the settings that fell back                        |
| `files.txt`                                                 | The code files, every reviewed file that is not a test file, one per line                          |
| `diff.patch`                                                | The diff of the code files                                                                         |
| `rules-test-files.txt`, `rules-test-diff.patch`             | The test files the rules check reads, and their diff                                               |
| `lenses-test-files.txt`, `lenses-test-diff.patch`           | The test files the lenses read, and their diff                                                     |
| `correctness-test-files.txt`, `correctness-test-diff.patch` | The test files the correctness check reads, and their diff                                         |
| `left-out.txt`                                              | The lines naming the files the review leaves out, each with its reason                             |
| `summary.txt`                                               | The summary, which the script also prints                                                          |

A left-out file that an earlier pass covered carries the reason `reviewed in an earlier pass`, in
the group `earlier-pass`, and is not a skipped review.

### The Cut Proposal and the Review Passes

`--propose-cut` aims its proposal at the reader ceiling, which is the rules fit of the main reader's
plan, and `--fit-bytes` overrides that target with a diff size. The script prints
`cut proposal: no cut fits the reader ceiling` where no cut fits.

`--pass-file` records a review's passes in the file the caller names. The record holds the head and,
for each pass, its `covered` paths and its `cut` paths. The record holds at most
`ReviewCorpusBudgets.maxPasses` passes. A missing record is a first pass, and a later pass
classifies only the paths the last pass cut. A finished or capped record starts no pass, and the
script prints that every path is covered or names each uncovered path on a `not reviewed: <path>`
line.

The script exits with status 0 once every file is written. It exits with status 1, naming the cause,
where the review config fails to load, the cut or delta file cannot be read, the passes record
cannot be read or was recorded at another head, the rule selection for a cut proposal does not
resolve, the classification fails, or a file cannot be written. A usage error exits with status 2
through the shared command-line handler, and a setting left as `'ask'` that no flag answers is one.
Warnings the review config reports are printed before the run continues.

### `rules:bundle` Flags

Two flags take the classification the script above wrote, and a third replans a bundle already
written:

- **`--classification <path>`**: reads the reviewed files from that `classification.json`, in place
  of paths or `-`. Naming paths beside it is refused, and so is a classification that gives the
  chosen reader no file.
- **`--reader main|tests`**: names the reader whose rules or lenses are bundled, `main` by default.
  `main` bundles for the code files alone, and `tests` bundles for the test reviewer and requires
  `--classification`. Its rules call selects against the test files the rules check reads, and its
  `--focus` call against the test files the lenses read, and each is refused where that list is
  empty.
- **`--split <readers>`**: replaces each named reader of the plan the same flags write. A slice
  reader becomes two that each read half its rules, and a lead reader keeps its own rules and gives
  every other rule it held to slice readers. A lead that holds nothing more is refused, and a kept
  reader keeps its chunk files, so chunk numbers can have gaps, as
  [rule-bundle.md](./rule-bundle.md#splitting-readers-with---split) sets out.

The call below writes the test reviewer's rules into a directory of their own, where `<dir>` is the
directory `classify-review-files` wrote to:

```bash
yarn rules:bundle --classification <dir>/classification.json --reader tests --write <dir>/tests
```

A rules plan is held to the reader ceiling the classification sets for the reader, and to the full
ceiling where no classification is named. The test reviewer's rules plan may take up to
`testReviewerReaders` readers, named `tests` and `tests-slice-<n>`, and the main plan is held to
what is left of `maxReaders` where the classification gives the test reviewer files. Where a
classification and a diff are both given, the bundler passes the plan the diff sizes' cut order, so
a refusal for the reader ceiling proposes a cut.

### `write-review-selection` Flags

`--classification <path>` names the `classification.json` the review bundled its rules for, in place
of `--changed-files`. The two are alternatives, and the command refuses a call that names both and a
call that names neither, unless it names `--none`.

`--none` writes the empty selection of a review whose rules check is off: no rule is loaded, so the
selection records zero loaded rules and skips every classification tag. It takes no changed-file
list, classification, `--include`, `--exclude` or `--preset`, and the command refuses a call that
names one beside it. A review that loaded rules never passes `--none`. `submit-review` takes the
file either call wrote as its required `--selection-file`, so the ledger records exactly the rules
the review loaded, and zero for a review whose rules check was off.

## What the Scripts Reach Into

`docs:hook-overrides` and `docs:rule-scope` write their pages through
`@tooling/docs/generated-page`, the writer the codebase index uses too, and `rules:build` lays each
mirror out through `@tooling/prettier/format-markdown`. `workspaces:globs:check` reads the manifests
through `@tooling/monorepo/workspaces` and the rule library through `@tooling/monorepo/model`; it
sits here because its subject is the rules.

`jsdoc:changed` and `jsdoc:inventory --base` find a branch's changed blocks through one module,
`src/jsdoc/changes.mts`: each takes the ref to measure from as `--base`, `jsdoc:changed` defaulting
to the branch the pull request targets, else `origin/main`, and every block of an untracked checked
file counts as changed. CI's `static` job runs `yarn jsdoc:changed` against the pull request's base.

## Which Scripts Run in CI

The lint, `test:cov` and `typecheck` run in CI's `tooling-lint`, `tooling-tests` and
`tooling-typecheck` jobs, which the affected derivation selects whenever a tooling workspace, or one
it depends on, changes. CI's `static` job runs a set of the validators and generators above on every
change, among them `rules:check`, `settings:check`, `agents:check` and `skills:packaging:check`, and
runs `context-budget:report` and `context-budget:compare` where a pull request touches the rule
corpus. The `integration` job runs `integration:affected` over the integration legs and then
`test:integration` in each leg the plan keeps.
