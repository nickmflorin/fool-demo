---
name: local-verifying
description: >-
  Verify the current branch locally before its pull request checks run: typecheck, every suite, with
  coverage over the change, zero ESLint errors, no new ESLint warning, and the repository validators
  CI runs. It runs the cheapest checks first and the typecheck last, re-running what its fixes left
  stale until the branch passes, and asks before a repeated expensive check and, unless the check
  config says `narrow`, before a wide fan-out; `once` stops after one pass. A corpus review runs
  only when asked for. Use when the developer says "make it green", "get the branch green", "green
  locally", a bare "green", "is this green", "where do I stand", "run everything before I push",
  "include a comprehensive review", or invokes /local-verifying. It never reads or touches CI, and
  never commits, pushes or opens a pull request; a request that names CI or a pull request's checks
  is pr-fixing-ci's, and one that answers a reviewer's feedback is pr-addressing's.
argument-hint:
  '[status] [once] [review | review-only] [all] [build-apps] [exact-lint] [base=<ref>] [since=<sha>]'
---

# Verify a Branch Locally

A session never grants itself the request `.rule-library/workflow/verification-commands.md` requires
before the compiler, the linter or a test suite runs by invoking this skill. The skill runs where
the developer asks for a verification, in words naming this skill's work or its slash command, and
that request covers this invocation only. It also runs where a skill doing one of the check config's
`verification.localVerification` actions starts it, under the order that skill states, and a session
never starts it on its own reading otherwise. The skill is local by contract: it makes no commit, no
push and no pull request, it never reads or touches CI, and nothing wires it into CI. A request to
fix a pull request's failing CI checks is the `pr-fixing-ci` skill's, which runs its local checks
through this skill's script.

## What a Commit and a Push Plan

The check schedule's `typecheck` and `test` cells call this skill's `families` command from
`.husky/pre-commit` and `.husky/pre-push` where the schedule turns them on, so a commit or a push
that runs them runs the same planned checks this skill does. By default a push of a ready pull
request turns on `typecheck` alone, and `test` runs from no git hook unless a machine turns it on in
its own `checks.config.local.mts`. The two hooks differ in the change they plan:

- **A commit** plans the staged change against `HEAD`, because the check runner passes `families`
  the flags `--index --base HEAD`.
- **A push** plans the working tree against its merge base with `origin/main`.

The `reached` and `families` commands accept `--index`; no other command does.

## Who Runs the Loop

The session runs the loop itself, through the script's `loop` command (step 2). One call runs every
tier `next` would list in turn, applies the format and lint fixers, and prints only what needs a
decision, under the final `status`, so a passing branch costs one command and no agent. The
`local-verifier` agent (`.claude/agents/local-verifier.md`), at Sonnet and medium effort, starts
only where `loop` printed a line for it:

1. **Run `loop`** with the request's arguments, as step 2 shows. Where it prints `nothing to decide`
   and the `verdict:` line reads `PASSING`, report it (step 6).
2. **Settle each `decide:` line yourself**:
   - **A fan-out under `ask`**: put it to the developer, naming the narrow set and the workspaces
     `loop` names past it; where the session already knows the importers of a shared library, as
     from `git grep -l "@tooling/lib/shell"`, offer that narrow set as the first option. The answer
     `all` runs `loop --all`, an answer naming workspaces runs `loop` with an `--include` for each
     of their checks, and an answer keeping the narrow set runs `loop --narrow`, which leaves the
     rest to CI as the `narrow` setting does.
   - **A check-in**: put it to the developer, and run the `continue` command the answer names before
     running `loop` again.
   - **The loop's bound**: run `loop` once more, and report the lines it prints where it stops at
     the bound again.
3. **Handle each `for the session:` line** as step 3 says: fix each spec-only failure the tail
   explains in this session, dispatch `test-failure-triage` and `test-writer` on the rest, fix a
   type failure, and put a fix that needs a decision to the developer.
4. **Dispatch the `local-verifier`** where `loop` printed a `for the local-verifier:` line, with the
   checkout, the arguments and every line `loop` printed, and wait for its report. It fixes the
   spelling, the lint findings the fixer left and the validators' findings, runs `loop` again until
   nothing is left for it, and hands back the rest.
5. **Run `loop` again** once the round's fixes are in, and repeat from 2 until the `verdict:` line
   reads `PASSING` or `loop` names a stopping point. A second round that needs the agent starts a
   fresh `local-verifier`, never a `SendMessage` to the first: a resumed agent replays its whole
   context on every call, past the resume ceiling of `.rule-library/workflow/subagent-dispatch.md`.

Step 4, the corpus review, stays with the session.

`verdict: PASSING` never means the pull request checks will pass. It means every check this skill
planned passes at the current state: the checks that catch most of what CI would, in a fraction of
the time CI takes. The skill leaves the rest to CI on purpose:

- A workspace reached only through the dependency graph runs the specs that import the changed
  library files, without coverage, or is left to CI where that run cannot follow the change
- A suite that only a root manifest change or a shared runner module change reaches is left to CI
  (step 1)
- The broad lint and the application builds run only when asked for
- The docker-backed suites never run
- The invalidation that keeps a loop fast occasionally keeps a pass CI would not

CI stays the source of truth, and a PASSING branch with a red check is the occasional, expected cost
of that trade rather than a defect in the verdict. Report it that way.

Every step goes through one script, run from the checkout root:

```bash
yarn workspace @tooling/agents local-verifying status
```

Below the Node floor the root manifest declares, the script re-runs itself under the version
`.nvmrc` pins, installing it through nvm where it is missing, so every check it starts runs on that
Node too. Without nvm it refuses to run.

The script prints warnings and failures to stderr, so a pipe that trims its output merges stderr
first:

```bash
# Correct: the failing checks and the verdict reach the pipe along with the rest.
yarn workspace @tooling/agents local-verifying status 2>&1 | tail -40

# Disallowed: only stdout reaches `tail`, so every failure and the NOT PASSING verdict are dropped.
yarn workspace @tooling/agents local-verifying status | tail -40
```

What each check runs is described in `docs/wiki/reference/ai/skills/local-verifying.md`, which
workspaces it covers in `docs/wiki/reference/ai/skills/local-verifying-planning.md`, and what the
ledger records in `docs/wiki/reference/ai/skills/local-verifying-ledger.md`. This page is the
procedure.

## Procedure

### 1. Read Where the Branch Stands

```bash
git fetch origin main
yarn workspace @tooling/agents local-verifying status
```

`verdict: PASSING` ends the invocation: report it (step 6) and fix nothing.

The arguments map onto flags, and every later call carries the same flags:

| Argument      | Flag or step                                                                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `review`      | `--review`: adds the corpus review, which is off by default                                                                                                                                                         |
| `review-only` | Step 4 alone                                                                                                                                                                                                        |
| `all`         | `--all`: every workspace, whatever the diff affects                                                                                                                                                                 |
| `build-apps`  | `--build-apps`: adds each affected application's build, which is off by default                                                                                                                                     |
| `exact-lint`  | `--exact-lint`: discards the recorded lint results, so every changed file re-lints                                                                                                                                  |
| `base=<ref>`  | `--base <ref>`: measure from the merge base with `<ref>` instead of the pull request's base branch, or `origin/main` where there is no pull request                                                                 |
| `since=<sha>` | `--since <sha>`: plan from the commits after `<sha>`, an ancestor of `HEAD`, instead of the whole branch; a pass records that it covered those commits only, so the push gate never takes it for a whole-branch run |
| `status`      | Stop after this step and report it                                                                                                                                                                                  |
| `once`        | One pass: run each selected check once, fix, and report what the fixes left stale                                                                                                                                   |

A request for "a comprehensive review", "a full review" or "the review too" is the `review`
argument.

The status line reports the changed count, how many of those were set aside as comment-only,
body-only or owner-only, and the workspaces left affected. The plan narrows each kind of change
differently:

- **A comment-only change** selects no workspace, because it compiles to the same program and runs
  the same tests. A comment-only edit to a source file therefore reaches no check.
- **An owner-only change** (a stylesheet, an image, a spec or a modified markdown file) selects the
  typecheck and suite of the workspace holding the file and nothing in the workspaces importing from
  it. A documentation change therefore reaches its owner and the suites that read it, and nothing
  more.
- **A body-only change**, inside functions whose types are written out, selects the same two checks
  in the holding workspace and only the suite in each workspace importing from it, which a
  `suites only:` line names. Never add their typecheck back by hand, because the change moved no
  type they read.

Prettier, the lint delta and the spelling check still read every changed file. `all` overrides the
narrowing along with everything else. Where a check the plan omitted has to run anyway (reproducing
a CI failure, most often), name it with `--include <id>` rather than reaching for `all`.

#### How Much of Each Suite a Run Covers

Coverage is measured over the change too, and a `coverage:` line names where. How far a suite runs
depends on how the change reaches its workspace:

- **A workspace holding a changed file**: runs the specs related to it, with coverage held to the
  bar over the files the change can move
- **A workspace reached only through the dependency graph**: runs the specs that import the changed
  library files, with no coverage, through a generated config that resolves a compiled library to
  its source where the dependent imports its build output
- **A suite that only a root manifest change which moves resolution, or a changed shared runner
  module, reaches**: left to CI
- **`all`, or `--include test:<ws>`**: runs the whole `test:cov`

A dependent that gets no related run runs its whole suite unmeasured or is left to CI, as
`docs/wiki/reference/ai/skills/local-verifying-planning.md` sets out. A workspace holding a change
whose dependency changes cannot be followed runs its own change, and the rest is recorded as left to
CI.

A changed runner config, setup file, `tsconfig`, `.cjs` file or data fixture runs its workspace's
whole suite, and so does a manifest edit other than an additive one outside a tooling workspace. A
deleted source or code test helper is followed, as is an edited helper that specs import, apart from
the cases the same page lists. Such a whole-suite run of a Vitest workspace measures only the files
the branch's change can move, while a workspace whose `test:cov` does not run Vitest runs that
script. A rerun judges these triggers on the workspace's files changed since the check's last run,
where that run is usable, and otherwise since its last pass, where that pass can serve.

CI runs every `test:cov` in full, so coverage an untouched file loses because a changed file stopped
calling it surfaces there rather than here.

#### What a Recorded Result Is Keyed On

Format, spelling and the lint delta keep their results per file. Each file's result is keyed on its
content and its family's configuration, and a lint result also on the changed files its imports
reach, so a type-aware finding cannot outlive an edit to a file whose types it read. A run re-checks
only the files whose key moved, and `status` names how many that is beside the check. The lint delta
lints exactly the files the branch touched, under each file's own workspace configuration, and
always without ESLint's own cache, which could only ever replay a result the ledger has already
judged stale. `--exact-lint` discards the recorded lint results, for a run that has to re-lint every
changed file.

A typecheck or suite that passed is weighed change by change once its fingerprint moves. Any change
to a root input whose fingerprint moved stales both, a comment-only one included, and any change to
`@tooling/testing`'s worker cap, coverage scope or unit test budgets stales every suite. Past those,
the pass still holds where every path that changed since is one of these:

- A comment-only change
- An owner-only change in a dependency
- A body-only change in a dependency, for a typecheck
- A body-only change in a dependency delivered as source, for a suite, at a file the workspace's
  sources never import
- A full change in a dependency delivered as source, at a file the workspace's sources never import,
  unless the file was deleted

In a compiled dependency, a body-only change stales the suite and a full change stales both, because
the import graph cannot map the build output back to the file. A fixer's rewrite is never counted as
a change at all, unless it resolved `no-inferrable-types` or `prefer-const`, whose fixes narrow a
declared type.

### 2. Run the Loop

```bash
yarn workspace @tooling/agents local-verifying loop 2>&1 | tail -80
```

`loop` runs the lowest tier still pending, then the next, until nothing runnable is pending, and
prints the final `status` with only the lines that need a decision under it. It runs no tier `next`
would refuse, and stops before it:

- **The format and lint fixers run inside it.** A failing `prettier:changed` or `lint:<ws>` runs
  `fix` and the loop goes on; findings the fixer leaves print as `for the local-verifier:`, and a
  check still failing after two fixer runs prints as `for the session:`, which is stopping point 5
  of step 3.
- **Every other failure stops it at that tier.** Spelling, a validator and a `prettier` check with
  no fixer print as `for the local-verifier:`; a failing test, a coverage gap, a typecheck, a build
  and every other failure print as `for the session:`, with the failing specs, the uncovered spans
  and the log tail beneath.
- **A warranted fan-out past three workspaces runs only on the fan-out setting.** Under `ask`, a
  tier whose typecheck, bundle or broad lint reaches past the narrow set prints as `decide:` and
  does not run; under `narrow`, or with `--narrow`, those checks print as `left to CI under narrow`
  and the rest of the tier runs. `--all` and an `--include` of the check run it.
- **A check-in stops it**: the expensive check's fourth run, the slow repeat and the time budget of
  step 3 print as `decide:` with their causes.
- **It is bounded**: after 20 passes without settling it stops and says so.
- **The corpus review is left alone**: `review:changed` prints as `awaits the corpus review`.

A line `nothing to decide` means no failure is left for anyone; the `verdict:` line above it is
still the verdict, and a check `loop` left to CI under `narrow` keeps it `NOT PASSING`, as step 5
reports.

`next` and `run` stay for a single tier run by hand:

```bash
yarn workspace @tooling/agents local-verifying next
yarn workspace @tooling/agents local-verifying run <id> [<id>...]
```

`next` prints the checks of the lowest tier still pending. Checks within one tier are independent:
pass them all to one `run`, which starts at most one check per core at a time unless
`LARDER_CHECK_WORKERS` sets another count, plans once and builds each library they share once, and
prints each check's report whole as it finishes. Run it in the background whenever the tier will run
past two minutes: `test` on the larger workspaces, and `bundle` wherever it runs.

- **The narrow set runs unasked.** The narrow set is the workspaces holding the branch's changed
  files, and its checks run whatever their count. Where the plan reaches more than three workspaces,
  `next` has printed a plan rather than granted a licence for the rest, and what happens to a
  workspace outside the narrow set turns on why it is on the plan, per
  `.rule-library/workflow/verification-commands.md`.
- **A workspace on the plan only through the dependency graph runs its related specs unasked.** A
  workspace that depends on a changed library and nothing more runs only the specs that import the
  changed library files (the `related` run of step 1), which is cheap whatever the count, so it is
  neither asked about nor left out.
- **A check marked `left-to-ci` is not run.** The planner marks a suite so, with its reason, where
  its related run cannot follow a deleted file or a missing emitted file, or where only a root or
  shared runner module change of step 1 reaches it. `next` never lists it, `status` names it on its
  `left to CI:` line and counts it as neither pending nor failing, and the mark and the push gate
  carry it as left to CI rather than as a gap; `--include test:<ws>` turns it back into a
  whole-suite run.
- **A part of a suite left to CI is named, and the rest runs.** `status` lists the check on its
  `left to CI:` line beside the check's own state, and the mark the pass records carries it.
- **A warranted fan-out past three workspaces is never assumed.** A root input every workspace reads
  moved (anything under `tooling/`, the root manifest or lockfile, a root ESLint or tsconfig input,
  a suite input), or the change alters a shared library's public surface (a changed or removed
  export, signature or type its consumers use). What happens next is the check config's
  `verification.fanOut` setting, read with
  `yarn workspace @tooling/agents local-verifying fan-out-policy`, which prints `ask` or `narrow`:
  - **`ask`**, the committed default: present the list, name the narrow set, and wait for the answer
    before running past it. No verdict, tier or urgency suspends the ask.
  - **`narrow`**: put no question, run the narrow set's checks and the `related` runs, start nothing
    past them, and name each workspace left to CI in the report, with the edit that put it on the
    plan. The pass is never reported as covering more than ran.
- **A request that named the breadth, such as `all` or named workspaces or suites, runs that breadth
  under either value.** `loop` stops at a fan-out under `ask` whoever runs it, so the session
  settles every one, per "Who Runs the Loop", the ones a fix of the agent's widened included.
  Invoking this skill settles _whether_ the checkers run and nothing about how wide.
- **The repository validators are never presented as a fan-out.** `static:validators` runs them all
  as one check.
- **The ask names the edit that widened it, and under `narrow` the report does.** A count is not a
  reason, so state which files this session changed and why they reach that far: a root manifest
  that moves what resolves widens to every workspace, a change to the public surface of a shared
  workspace such as `tooling/eslint` widens to its dependents, and a root `tsconfig.json` alone
  selects only `static:typecheck-root`.
- **A fan-out that traces to no edit is the signal that something else invalidated the checks.**
  `status` prints the `affected:` line the plan was built from, and the ask or the report says what
  put each workspace on it, so naming the cause is what surfaces it.
- **The Playwright e2e suite and every workspace's `test:integration` are never run.** Both belong
  to CI alone: no plan selects them, `--include` refuses a `cmd:` that runs one, and no session runs
  one by hand as part of this skill.
- **A check is a Bash call inside the loop, never an agent of its own.** `run` is one command whose
  result lands in the ledger, and an agent dispatched for one check re-reads the context the call
  never needed and returns a summary `status` already prints. `loop` runs every check of the loop in
  one call.
- `run` prints `pass`, or `FAIL` with the last 60 lines and the path of the full log. It builds
  every stale library the check reads before running it, so no build is issued by hand. Given
  several ids, it runs every one to its end and exits with the first failing check's code.
- **A background run's completion notice reports the pipeline's exit status, not the check's.** Read
  the result from `status`, never from the notice.
- With `review`, `review:changed` is not runnable; it is step 4. `loop` sets it aside, runs every
  other tier and prints it as `awaits the corpus review`. Until its result is recorded, `next` keeps
  listing it as the lowest tier pending, so a pass by hand names the checks of tiers 4 to 9 that
  `status` lists to `run` directly while it runs, or reaches them through `next` after `record`.
- **Under `once`, `next` and `run` replace `loop`**: run the lowest tier once, apply the fixes, and
  report what they left stale.

#### Judgment Calls in Place of a Full Run

Two commands settle a planned check on your judgment rather than by its full run:

```bash
yarn workspace @tooling/agents local-verifying waive <check id> --reason "<text>"
yarn workspace @tooling/agents local-verifying run test:<ws> --spec <path> [--spec <path> ...] --reason "<text>"
```

`waive` leaves the check unrun, and `run --spec` runs a test check over exactly the named spec
files. A named-spec run is none of the three runs that narrow a suite (the scoped run, the related
run and the narrowed rerun): the plan chooses those, and you choose this one. What each command
requires and refuses, and what the repository's own commit-time and push-time checks still run, is
the Judgment Calls section of `docs/wiki/reference/ai/skills/local-verifying.md`.

Make a judgment call only where the reason names the diff:

- **Waive a check** where you can state from the diff why the change cannot affect it.
- **Run named specs** where you can state from the diff which specs the change can break, and name
  exactly those.

Never make one for any of these:

- A check whose last run failed, which is fixed and run again (the script refuses it)
- A check that is merely slow, which step 3's triggers already bound
- A way round the developer's answer to a fan-out confirmation, or round the `narrow` setting that
  stands for one, either of which settles how wide the run goes
- A reason that does not name the diff, such as "unrelated" or "slow"

### 3. Fix What the Run Reported, Then Run What the Fix Left Stale

Read the log, find the cause, and fix it. Then return to step 2: `loop` starts from the lowest tier
still pending, which is whatever the fix re-staled below the tier that failed, and carries on until
`status` reports `verdict: PASSING`. Under `once`, the invocation ends after the first pass instead,
and the report names what the fixes left stale. `loop` applies the format and lint fixers itself,
the `local-verifier` the other mechanical fixes (`spelling`, `static`, and the lint findings the
fixer left), and a failure neither fixes (a failing test, a coverage gap, a typecheck failure, a fix
that needs a decision) stops the loop at that tier with no later tier run, so the session repairs it
and the next `loop` starts clean. `loop` prints, under each failing test, the failing spec, the log
path and the log's last 60 lines, so the session fixes it without re-reading the log.

The tiers decide the order, and a later tier never runs while an earlier one is failing or stale.
The typecheck is the last tier because `tsc` compiles a workspace's whole program however little of
it changed, so a failing suite or lint finding is iterated until it passes first and the typecheck
runs once, over a tree nothing cheaper is still changing. The same holds for every check that cannot
narrow to the changed files (a build, a bundle, a broad lint, a whole-workspace `test:cov`): none of
them is re-run while a cheaper check below it still fails.

What a fix invalidates is `status`'s answer, never a guess: after the fix, read `status` and name
the checks it lists as stale, with the files each still owes. A fix made through `fix <id>` leaves
the fixed files passing in that family, because the fixer's own report of what remains is recorded
as the result. Only the lint import closures and the typecheck and suite weighing follow the rewrite
back to the blob the fixer read; everything keyed on raw content sees a change. A fix therefore
re-stales the fixed files' records in the other per-file families (a lint fix their
`prettier:changed` and `spelling:changed` records) and through them `prettier:repo`, moves every
whole-tree fingerprint such as `static:validators`, and, inside a compiled library, re-stales its
`build:`. A fix of one of the two type-narrowing rules above is not followed even by the weighing,
and stales what reads the file.

The loop stops and asks, rather than running, before any of these:

1. **A warranted fan-out, under `ask`**: a tier whose run past the narrow set is warranted by step
   2's terms and reaches more than three workspaces, every round it appears. Under `narrow` it stops
   nothing: the narrow set and the `related` runs go ahead, and the rest is left to CI and named.
   Workspaces on the plan only through the dependency graph run their related specs, or are left to
   CI, and stop nothing.
2. **An expensive check's fourth run**: `next` refuses to plan a suite, a typecheck, a build, a
   bundle or a broad lint that has already run three times since the later of the branch's last
   `PASSING` and the moment its `HEAD` first held the newest base commit it carries, naming what
   changed since its last run, because a check that keeps coming back stale is usually a fix loop
   chasing its own edits rather than progress.
   - **Never refused**, because each reruns every round by design:
     - the per-file checks and the validators
     - a narrow suite: one whose last run covered only the specs the change reaches, and whose next
       command has the same scope
   - **A narrow suite the plan now runs whole** is refused like any other.
   - **Triggers 3 and 4** still bound a narrow suite.
3. **A slow check's repeat**: `next` refuses to plan one of those checks whose last run took more
   than 120 seconds and that has run before since the later of the last `PASSING` and the moment
   `HEAD` first held the newest base commit it carries, naming the duration. A first run of a slow
   check never asks.
4. **The time budget**: `next` refuses to plan anything once the runs since the last `PASSING`, or
   since the last `continue --time`, add up to more than 20 minutes, listing each check's runs and
   seconds.
5. **A failure two fixes did not move**: the same check failing for the same reason after two
   different fix attempts. A third attempt is guesswork.

The script enforces 2, 3 and 4 from the ledger, whoever made the fixes in between, so a resumed or
re-dispatched agent cannot restart the count. Only `next` and `loop` apply them: `run <id>` takes
ids the session already chose, so it can reproduce a failure on demand, and `families` is what the
commit and push hooks call, where a refusal would block a commit rather than ask. Each is a check-in
rather than a verdict: a loop that finds a new cause every round still stops at the budget, and the
list of causes is what lets the developer answer in one word. The developer's answer is a command,
never the agent's:

```bash
yarn workspace @tooling/agents local-verifying continue <check id>   # past triggers 2 and 3, once
yarn workspace @tooling/agents local-verifying continue --time       # a new time window
```

A `PASSING` status resets every count. The moment `HEAD` first holds a newer base commit, by a merge
or a rebase, resets the run counts of triggers 2 and 3 and leaves the time window open. `status`
prints the rounds since the later of the two and the seconds spent in the current window.

A fix follows the rules that attach to the file being edited, and no family lowers them:

| Failure         | The fix                                                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prettier`      | `yarn workspace @tooling/agents local-verifying fix prettier:changed`                                                                                                                                   |
| `spelling`      | Resolve each unknown word by the ladder in `.rule-library/code-quality/guardrails/spelling.md`, read before the first one is touched                                                                    |
| `lint`          | `local-verifying fix lint:<ws>` first, then change the code for what it leaves. Never a disable directive, and never an ESLint configuration change without the developer's confirmation                |
| `test` coverage | Dispatch the `test-writer` agent with the uncovered spans. Never lower a threshold; a pragma only for a span unreachable by construction, per `.rule-library/code-quality/guardrails/escape-hatches.md` |
| `typecheck`     | Fix the type. Never `as` or `@ts-expect-error` over a report that is telling the truth                                                                                                                  |
| `test`          | Read the failure tail first, and triage only as the paragraph below sets out; apply the side that is wrong, and where the intent is undecided, stop and ask                                             |
| `static`        | Fix what the validator names; a generated file is regenerated by its own script, never edited to match                                                                                                  |

A failing test is read before it is triaged. The 60-line tail `run` prints names the cause in the
common case: a received value against an expected one, a thrown message, or
`Test timed out in 5000ms`. A triage agent costs 64,000 to 78,000 tokens to say what the tail
already showed, so the session decides from the tail:

- **The tail shows which side is wrong and the fix is a line or two in the spec alone**: a trailing
  newline in a received value, an expected array that is off by one, a `vi.mock` that replaces a
  whole module, or a render with no provider above a component that now reads one. Fix the spec in
  this session, with no agent.
- **The failure is a timeout**: re-run the spec once alone, as
  `yarn workspace <ws> test <spec file>`. A spec that passes alone and times out only beside others
  is a load timeout, and its fix is an explicit timeout on that one test, never a workspace-wide
  `testTimeout`.
- **The tail does not show whether the code or the spec is wrong, or the fix would touch source**:
  dispatch `test-failure-triage`.

Where a round hands back several spec-only failures, fix every one, run their spec files once in a
single call, as `yarn workspace <ws> test <spec files>`, to see they pass, and run `loop` once
afterwards to run what the fixes left stale. No agent is resumed for it: a resumed agent replays its
whole context on every call, so a resume per round costs more than the fix, and one verifier resumed
twice over three such rounds made 32 calls and read 2.70M tokens. The direct run is this session
running a requested check on this skill's authority, and it records nothing, so the `run` inside
`loop` is what records the specs in the ledger. A failure whose cause the tail does not show, whose
fix touches source or whose fix is a decision still goes to `test-failure-triage` or into the
report, as the rest of this step says.

The two test agents are dispatched one per failing workspace and module, all in one message where
there are several. Hand `test-writer` the module, the uncovered spans the `coverage-delta` output
names, the spec beside the module, and the spec paths it will write, with no rules; it writes test
files only and runs nothing. Hand `test-failure-triage` the workspace, the failing spec and test,
and the log `run` printed the path of; it may re-run that one spec file and edits nothing, so its
proposed diff is applied here, after reading it against the code. Read what `test-writer` returns
before trusting it: a test whose behavior line restates the implementation rather than the module's
promise is rewritten or dropped. Then `status` names what the new tests left stale, and the loop
carries on.

Leave a failure unfixed, and carry it into the report, when either of these holds:

- The fix needs a decision: a threshold, an ESLint rule or severity, the public surface of a shared
  library, a migration, auth or the API contract, or removing more than two hundred lines net, the
  lines removed beyond the lines added.
- A check is `unavailable`: a runner missing from `PATH` that `yarn install` does not supply, or a
  suite that needs docker. A checkout with no install is installed and the check resumed, per
  `.rule-library/workflow/verification-commands.md`.

### 4. Review the Diff Against the Corpus: Only When Asked

```bash
yarn workspace @tooling/agents local-verifying review-scope               # the whole branch diff
yarn workspace @tooling/agents local-verifying review-scope --since-last  # only what changed since
```

`review-scope` snapshots the state the review reads and prints the files it covers. The review
itself takes the path `.rule-library/workflow/code-review.md` prescribes:

| The branch is         | Review with                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| Not on a pull request | The rule selection for the files `review-scope` printed, then the built-in `/code-review`               |
| On a pull request     | The `pr-reviewing` skill, as a self-review with `--no-comment --no-address`, whose output is a fix list |

Off a pull request, nothing hands the review its rules. Write the printed files to a list in the
scratchpad, read the selection with `yarn rules:bundle --manifest - < <list>` and one
`yarn rules:bundle --chunk <i> - < <list>` call per chunk the manifest lists, then read the review
lenses with `yarn rules:bundle --focus --chunk 1 - < <list>`, and review the diff against both. Then
run the built-in `/code-review` for correctness, which reads no rules.

Verify every finding against its quoted rule and the code before changing anything, and drop the
ones that do not hold. Fix the confirmed ones, then record:

```bash
yarn workspace @tooling/agents local-verifying record review:changed pass  # nothing confirmed stays open
yarn workspace @tooling/agents local-verifying record review:changed fail  # a confirmed finding stays open
```

`record` pins the result to the state `review-scope` snapshotted, so fixes made after it leave the
review stale. The report names it among what the fixes invalidated, and a later invocation asked for
by the developer routes to `review-scope --since-last`.

### 5. Report a Pass Only From a Status With No Edit After It

A pass is reported only from a `status` run after the last edit, exiting `0`. A check that passed
earlier in the invocation is evidence of nothing once a file has changed since. The loop ends at
such a `status`; an invocation that ends anywhere else (under `once`, or at a stopping point in
step 3) ends `NOT PASSING` with the stale checks named, because the fixes are on disk and
unverified. Checks left to CI count as neither pending nor failing, so a `status` with any can read
`PASSING`: report that verdict as it reads, and name those checks under **Left to CI** rather than
as failures. A waived check counts the same way, and a check that passed on named specs counts as
passing, so name each under **Waived** or **Named specs** with its reason.

### 6. Report

- **Verdict**: the `verdict:` line from the final `status`, never restated as "CI will pass".
- **Checks**: one row per family (which checks ran, and their final state).
- **Fixed**: each file changed, with one line on why.
- **Rounds**: the `rounds since the last pass or base update` line from the final `status`, and each
  trigger or stopping point the loop asked at, with the `continue` command that answered it.
- **Left stale by the fixes**, where the invocation ended short of passing: each check that passed
  earlier and the edits since have invalidated.
- **Left to CI**: each workspace outside the narrow set that was not run, and each entry on the
  `left to CI:` line of the final `status`, a part of a suite that did run included, with the edit
  that put it on the plan and why it was left.
- **Waived**: each check on the `waived:` line of the final `status`, with its reason.
- **Named specs**: each check on the `named specs:` line of the final `status`, with its spec count
  and its reason.
- **Unresolved**: each item, why it was left, and its `reproduce:` command from `status`.
- **Not covered and skipped**: verbatim from `status`.
- **Never the e2e or integration suites**: the report names neither the Playwright e2e suite nor a
  `test:integration` suite, as run, skipped, not covered or left to CI, because neither is part of
  local verification.
- **Local findings**: each line a passing check printed under its local-files heading, which never
  enters the verdict and is fixed in the main checkout.
- **Review**, when it ran: raised, confirmed, fixed, dropped.

Nothing is staged or committed. The changed files are listed so the developer reviews and commits
them.
