---
name: pr-fixing-ci
description: >-
  Fix a pull request's failing CI checks: read the failing jobs, fix what CI reported, verify
  locally, as the check config allows, only what the fix affects plus the local form of each failing
  CI step, commit and push, then report the pushed commit, watch the run it starts where
  afterPush.ci in pr-workflow.config.mts is auto, and ask otherwise. Asked to watch, it hands the
  run to pr-watching-ci, which fixes each failure as its job fails and pushes once the run ends. Its
  local checks run through local-verifying's script, so the two share one ledger. Use when the
  developer says "make the CI green for this pull request", "get the pull request green in CI",
  "make the PR green", "make CI green", "fix CI", "fix the PR checks", "fix the ci and watch it", or
  any request that names CI or a pull request's checks beside the word green, or invokes
  /pr-fixing-ci. A request for green that names neither CI nor a pull request is local-verifying's.
  The request to fix the pull request's CI is the instruction to commit and push.
---

# Fix a Pull Request's Failing CI

A session never grants itself the request `.rule-library/workflow/verification-commands.md` requires
before the compiler, the linter or a test suite runs by invoking this skill. Asking to fix the CI is
neither a request to verify nor a request not to, so whether a checker runs follows one order:

1. A request not to verify skips it, whatever the setting. That request is the developer's own words
   ("don't verify", "skip verification", "I'll verify it myself" or the like). The skill pushes
   without a checker run.
2. A request to verify verifies, whatever the setting. That request is the developer's own words
   ("verify", "make it green", "run local-verifying" or the like). A request that carries both is
   put to the developer once.
3. Otherwise the skill reads the `fixing-ci` setting, which the check config's
   `verification.localVerification` holds and the developer overrides for their own machine in the
   gitignored `checks.config.local.mts`. The committed value is `run`, and one command prints the
   resolved value as one word, `off`, `ask` or `run`:

   ```bash
   yarn workspace @tooling/agents local-verifying start-policy fixing-ci
   ```

4. `run` runs the checks with no question, because a verification the check config's setting starts
   is the repository's schedule, per `.rule-library/workflow/verification-commands.md`.
5. `ask` asks the developer once before any checker runs.
6. `off` fixes what the CI log names and pushes with no local check, and a verification run is the
   developer's to ask for.

The skill starts from the pull request's failing checks rather than from the whole branch. It fixes
what CI reported, verifies locally, where the order above has it run checks, only what the fix
affects plus the local form of each failing CI step, then commits and pushes. The request to fix the
pull request's CI is the instruction to push. Where the request also names watching, the steps below
run inside the loop of `.claude/skills/pr-watching-ci/SKILL.md`.

Every local check runs through the `local-verifying` skill's script, never a copy of it, so this
skill and `local-verifying` share one ledger and one set of check definitions:

```bash
yarn workspace @tooling/agents local-verifying status
```

The script prints warnings and failures to stderr, so a pipe that trims its output merges stderr
first, as `.claude/skills/local-verifying/SKILL.md` shows. What each check runs is described in
`docs/wiki/reference/ai/skills/local-verifying.md`, and this skill's steps in
`docs/wiki/reference/ai/skills/pr-fixing-ci.md`.

## The Parallel Flags

The skill takes three flags that set how the units of its run are scheduled. Each outranks the
`review.parallel` group of `pr-workflow.config.mts` for that run alone, and the skill passes each
flag the request named to `pr-managing:plan`, which schedules the run's units as
`.claude/skills/pr-managing/references/operation-plan.md` sets out:

| Flag                      | What it sets                                     |
| ------------------------- | ------------------------------------------------ |
| `--parallel <mode>`       | The mode: `auto`, `sessions`, `agents` or `pool` |
| `--max-subagents <count>` | The subagent cap the run's units count against   |
| `--max-sessions <count>`  | The session cap under the `sessions` mode        |

A unit of the run starts a background session only under `--parallel sessions`, or where the review
config's `parallel.mode` is `sessions`.

## Procedure

### 1. Read the Pull Request's CI

```bash
yarn workspace @tooling/agents local-verifying ci
```

`ci` prints the pull request, whether the local branch matches its remote, each failing job with the
steps that failed and the command that prints their log, and the jobs still pending. Stop and
report, changing nothing, when:

- **The branch is a draft.** CI runs no job on a draft pull request, so there is nothing to fix.
- **The local branch is behind its remote.** Someone else pushed, and pulling or rebasing is the
  developer's call.
- **Nothing failed.** Report the pending jobs, if any, and stop rather than waiting on them. A
  request that names watching is the exception: the loop of `.claude/skills/pr-watching-ci/SKILL.md`
  waits on the pending jobs instead.

Local commits that are not pushed yet are fine: CI has not seen them, and they leave with the push.

### 2. Read Each Failure and Name Its Local Check

Read the failing log of every job `ci` listed, in full, before the first edit:

<!-- <--- DEMO ONLY ---> simulated CI reports commit statuses -->

A check `ci` lists as a commit status, as the demo's simulated CI reports one, has no job and no
log. Its description names each failure (the failing test, the lint rule and its line), so take the
failures from it and reproduce them with the local checks the table below names.

```bash
gh run view <run-id> --job <job-id> --log-failed
```

`gh run view --log-failed` refuses until every job of the run has concluded, so a log read while the
run is still in progress, as the watching loop's step 2 does, goes through the API. Name the failed
steps first, then print the log with its color codes stripped:

```bash
gh api repos/{owner}/{repo}/actions/jobs/<job-id> --jq '.steps[] | select(.conclusion=="failure") | .name'
gh api --allow-escape-sequences repos/{owner}/{repo}/actions/jobs/<job-id>/logs | sed 's/\x1b\[[0-9;]*m//g'
```

A fix made from the first failure alone leaves the rest to fail the next run, and a log trimmed with
`tail` can cut off the error above its last lines. A failed step's name often hides what it ran (a
composite action such as `./.github/actions/lint` names no command), so read the log for the command
and the error rather than trusting the step name. Then name the local check that reproduces it:

| The CI step ran                                         | Local check id            |
| ------------------------------------------------------- | ------------------------- |
| `yarn workspace <ws> typecheck`                         | `typecheck:<ws>`          |
| `yarn workspace <ws> test` or `test:cov`                | `test:<ws>`               |
| `yarn workspace <ws> build` or `compile`, a library     | `build:<ws>`              |
| `yarn workspace <ws> build`, an application             | `bundle:<ws>`, opt-in     |
| `yarn workspace <ws> lint` or ESLint over the workspace | `lint-broad:<ws>`, opt-in |
| `yarn eslint:root`, the `static` job's root lint        | `lint-broad:root`         |
| `yarn prettier:root`, the `static` job's format check   | `prettier:repo`           |
| A root validator `RepositoryValidators` lists           | `static:validators`       |
| `yarn workspace api validate:structure`                 | `static:api-structure`    |
| `yarn typecheck:root`                                   | `static:typecheck-root`   |
| The Python suite of a package, or the CMS's yarn suite  | `suite:<dir>`             |
| Anything else that runs locally                         | `cmd:<the exact command>` |

Two of those rows name something the plan never carries on its own. `lint-broad:<ws>` is left out
because a whole-workspace lint is not worth its minutes for a change the `lint` family already
covered file by file. `bundle:<ws>` is left out because the plan compiles only what another
workspace reads: the `build` family covers the libraries whose `dist/` a typecheck and a type-aware
lint resolve imports through, and an application's own build produces an artifact no other check in
the plan consumes. That build stays CI's to run unless a run asks for it: `--build-apps` for every
affected application, `--include bundle:<ws>` for one.

Reproducing either on a CI failure means asking for it by name:

```bash
yarn workspace @tooling/agents local-verifying status --base origin/<branch> \
  --include lint-broad:kitchen --include bundle:kitchen
```

An id that names no check the plan can produce (a family the workspace carries no script for, a
workspace that does not exist) stops `status` with the ids it refused, rather than planning a run
that skips the check and reports a pass.

A failure with no local form, such as an image build, the docker-backed e2e suite, the issue-link
check on the pull request body or an infrastructure error in the runner, is reported rather than
fixed blind. A flaky job is never re-run on initiative: re-running is visible on the pull request,
so say it looks flaky and ask.

A check that reads the pull request itself, such as the issue-link check, runs again by itself when
the body, the title or the labels change, since `pr-issue-link.yml` triggers on each. Say which edit
clears the failure, such as a closing keyword naming a milestoned issue, rather than asking for a
re-run.

### 3. Fix

The session asked to fix the pull request's CI owns its work. Before the first edit, run the
attention check, which records the ownership and prints the steps and obligations the pull request's
state calls for, and proceed:

```bash
yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID"
```

Once the check has run, and before the first edit or push, run "The Automatic Rebase" of
`.claude/skills/pr-rebasing/SKILL.md`, which rebases the developer's own pull request where it
conflicts with its base.

Fix the cause the log names, under the discipline step 3 of
`.claude/skills/local-verifying/SKILL.md` sets: its fix table, its test agents, and the failures it
leaves unfixed. A failure that does not reproduce locally and involves code that landed on `main`
after the branch forked may need a rebase, and a rebase rewrites history: stop and ask.

### 4. Verify Only What the Fix Affects

Where the order above skips verification, or the setting is `off`, skip this step and commit and
push with no local check. Otherwise the plan is scoped to the fix by measuring from the branch's
remote tip instead of the fork point, and every failing step's local check is forced in whatever the
fix touched:

```bash
yarn workspace @tooling/agents local-verifying status --base origin/<branch> \
  --include test:api --include 'cmd:yarn docs:hook-overrides:check'
```

`--since origin/<branch>` plans the same commits and, unlike `--base`, records that the pass covered
them only, so the push gate names the scope rather than taking the pass for a whole-branch one;
prefer it where the branch has a pushed tip. Carry the same scope and `--include` flags on every
`next` and `run`, and loop through steps 2 and 3 of `.claude/skills/local-verifying/SKILL.md`, under
the stopping points its step 3 lists, until that scoped `status` passes. `local-verifying`'s `once`
does not apply here, because the push that follows sends a tree nothing else has verified.

Stop, and carry the item into the report instead of pushing, when a check fails for the same reason
after two different fix attempts. A third attempt at a failure two honest fixes did not move is
guesswork, and step 5 pushes whatever this loop leaves behind.

Checks the fix does not affect are not run; CI runs them again on the push, apart from the heavy
jobs a push to an open pull request leaves out where its last passing run passed them (`e2e`, the
image builds and the pipeline and renderer jobs). Where one of those failed or did not run, the push
after it runs it, and the `ci:full` label runs them on every push. The corpus review stays off
unless the request asks for it.

### 5. Commit and Push

Only once the scoped `status` exits `0`, or where the order skips verification or the setting is
`off`, so step 4 did not run, or where step 4's own process broke and could not run fully, per _A
Local Verification That Breaks Does Not Hold the Push_ in
`.rule-library/workflow/verification-commands.md`:

- **Stage by path.** Commit only the files this invocation changed. A file `git status --short`
  lists that the session did not write is named and asked about, never swept in.
- **Write the message** from what the fix did (`fix`, `test`, `chore` per the commit-type table in
  `.rule-library/workflow/work-attribution.md`) with the scope convention the branch's own commits
  already use.
- **Let the git hooks run.** The procedure neither assumes they are skipped nor relies on them: the
  scoped `status` passes before the commit is made, and a hook that fails is a failure to fix.
- **Push** with `git push -u origin <branch>`. Never force: nothing here rewrites history. While the
  session is watching a run, the push waits until that run has fully concluded, per the hold in
  `.claude/skills/pr-watching-ci/SKILL.md`.

### 6. Report, Then Watch or Ask Whether to Watch

The `afterPush.ci` policy of `pr-workflow.config.mts` decides whether the push's run is watched
without a question, and `yarn workspace @tooling/agents pr-watching-ci:policy` prints the resolved
value:

| The pull request and the value                | What this step does                               |
| --------------------------------------------- | ------------------------------------------------- |
| Open, not a draft, under `auto` (the default) | Watches the run and puts no question              |
| Under `ask` or `never`, or a draft            | Puts the question the rest of this step describes |

Under `auto`, the run is watched as "Watch Started by a Push" in
`.claude/skills/pr-watching-ci/SKILL.md` sets out. Under `ask` or `never`, or on a draft, an
invocation whose request did not ask to watch never watches or polls the run the push started on
initiative: no `gh pr checks --watch`, no loop, no scheduled wake-up. After the report, put the
choice to the developer with `AskUserQuestion`, one question with two answers:

1. **Watch CI**: the run the push started is handed to `.claude/skills/pr-watching-ci/SKILL.md` at
   its step 2.
2. **Stop here**: the developer reads CI themselves, and a further failure is a new invocation of
   this skill.

A request that names watching, such as "fix the ci and watch it", has already answered this
question, so no `AskUserQuestion` is put and the session hands the run to `pr-watching-ci` at its
step 2. Words in the session that named watching CI for the pull request after every push count as a
request that named watching, and so does a member instruction of `integration-batch` that puts the
pull request on the fix track. Otherwise nothing is watched until the developer answers `Watch CI`,
and the answer covers this push only.

Two disciplines hold:

- **Never report CI as passing without having read it passing.** Where the session did not watch the
  run, the report says CI was not read after the push. An inference from "the local checks pass and
  the push succeeded" is not a CI result.
- **Never re-run a job on initiative.** A re-run is visible on the pull request and asserts the
  failure was noise. Where a job looks flaky, or a check that reads the pull request needs a run
  after its body or labels changed, say so and ask, per step 2.

The report carries:

- The failing jobs, and for each: the cause, the fix and the commit that carries it.
- The scoped local checks and their final state.
- Each failure that was not fixed, and why: no local form, flaky, needs a rebase, needs a decision.
- The pushed commit, and that CI was not read after it unless the session watched the run.
