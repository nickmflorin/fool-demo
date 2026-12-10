# The `pr-fixing-ci` Skill

`pr-fixing-ci` fixes a pull request's failing CI checks. It reads the failing jobs, fixes them,
verifies only the checks the fix affects where the verification setting has it verify, commits and
pushes, then reports the pushed commit. It is the verification skill that commits and pushes:
[local-verifying](./local-verifying.md) verifies a branch before its checks run and never reads or
touches CI.

On an open pull request that is not a draft, where the `afterPush.ci` policy of
`pr-workflow.config.mts` is `auto`, the committed default, it watches the run that push started with
no question. Under `ask` it asks once before it starts the watch, and under `never`, or on a draft,
it asks whether to watch that run. Asked to watch, it hands the run to `pr-watching-ci`, which fixes
each failure while the rest of the run is still going and pushes once the run has finished, as
[Pull Request Landing and Merging](../../workflows/pull-requests/landing-and-merging.md#the-ci-watch-loop)
describes.

## When to Use It

A request that names CI or a pull request's checks takes this skill, and every other request to
verify a branch takes `local-verifying`:

| The request                                           | Invoke                                              |
| ----------------------------------------------------- | --------------------------------------------------- |
| Fix a pull request's failing CI jobs and push the fix | `/pr-fixing-ci`, or "fix the PR's CI"               |
| Fix CI and keep watching it until it passes           | `/pr-fixing-ci`, or "fix the ci and watch it"       |
| Make every affected check pass before pushing         | `/local-verifying`, or "verify this branch locally" |

The skill reads the pull request of the branch the checkout is on. Its only arguments are the three
parallel flags every pull request skill takes, `--parallel`, `--max-subagents` and `--max-sessions`,
which outrank the review config's `parallel` group for that run and reach `pr-managing:plan`, as
[The Parallel Flags](./pr-managing.md#the-parallel-flags) sets out.

## When It Verifies

Asking to fix a pull request's CI is neither a request to verify nor a request not to, so whether
its fix is verified follows one order, whoever invoked the skill and however the session reached it.
A request not to verify, in the developer's own words ("don't verify", "skip verification" or the
like), pushes with no local check whatever the setting, and a request to verify ("verify", "make it
green" or the like) verifies whatever the setting. A request carrying both is put to the developer
once. Otherwise the skill reads the `fixing-ci` value of the check config's
`verification.localVerification` key, which the committed `checks.config.mts` sets to `run`:

- **`run`**: verifies with no question, by default and as a developer's standing request
- **`ask`**: asks the developer before any checker runs
- **`off`**: fixes what the CI log names and pushes with no local check

The setting, its other values and how a machine overrides it are
[What Starts a Local Verification](../../workflows/checks/schedule/index.md#what-starts-a-local-verification),
and `yarn workspace @tooling/agents local-verifying start-policy fixing-ci` prints the resolved
value. Step 4 below describes the verified path and is skipped under `off`, where step 5 pushes with
no status to wait on.

## The Steps

The skill runs these steps in order:

1. **Reads the pull request's CI** with `local-verifying/exec.mts ci`: each failing job, the steps
   that failed, and the command that prints their log. It stops without changing anything on a draft
   pull request, since CI runs no job on one, or when the local branch is behind its remote. It also
   stops when nothing has failed, unless the request asked it to watch, in which case the loop of
   `pr-watching-ci` waits on the pending jobs.
2. **Reads every failing job's log in full** before the first edit, through the GitHub API while the
   run is still in progress, since `gh run view --log-failed` refuses until every job has concluded,
   and names the local check that reproduces each, `cmd:<command>` for a step the plan does not
   model. A failure with no local form (an image build, the docker-backed e2e suite, the issue-link
   check, a runner outage) is reported, and a flaky job is never re-run without asking. A check that
   reads the pull request, such as the issue-link check, runs again by itself when the body, the
   title or the labels change, so the skill says which edit clears it rather than asking for a
   re-run.
3. **Fixes the cause**, under the same discipline as a `local-verifying` run. A failure that needs a
   rebase onto `main` stops and asks, since a rebase rewrites history.
4. **Verifies only what the fix affects**, where the setting above has it verify, measuring from the
   branch's remote tip instead of the fork point and forcing each failing step's local check into
   the plan with `--include`. It loops the way a `local-verifying` run does over that scoped plan
   until it passes, and a check failing for the same reason after two different fix attempts stops
   the verification and is reported rather than pushed. `local-verifying`'s `once` does not reach
   it, because the tree it pushes has to be verified as it stands.
5. **Commits and pushes** once that scoped status passes, or at once where step 4 did not run or its
   own process broke and could not run fully: only the files it changed, with the git hooks running,
   and a plain `git push -u origin <branch>`. While a watch is in flight, the push waits until that
   run has concluded, per the hold of `pr-watching-ci`.
6. **Reports, then watches or asks whether to watch**: each failing job's cause, fix and commit,
   what it could not fix and why, and the pushed commit. The watch then has three cases:
   - Where the pull request is open and not a draft and
     `yarn workspace @tooling/agents pr-watching-ci:policy` prints `watch`, the committed default,
     the skill watches the run the push started with no question, as `pr-watching-ci` describes for
     a watch started by a push
   - Where the value is `off`, or the pull request is a draft, and the request did not ask it to
     watch, the skill never watches or polls the run on its own initiative, and the report says CI
     was not read after the push. It then asks the developer whether to watch that run: a yes hands
     the run to `pr-watching-ci` at its step 2, and a no leaves a further failure to a new
     invocation of the skill
   - Where the request already asked it to watch, such as "fix the ci and watch it", that is the
     answer to the question under either value, so the skill asks nothing and hands the run over.
     Words in the session that named watching CI for the pull request after every push count as such
     a request

## Watching the Run

This skill never waits on a run. Where the developer asks it to watch, step 6 hands the run to
`pr-watching-ci`, which owns the loop: it fixes each failure as its job fails through this skill's
steps 2 to 4, holds every push until the run has concluded, and pushes once per round for at most
three rounds. The loop, the hold and the conditions that end a watch are described in
[The CI Watch Loop](../../workflows/pull-requests/landing-and-merging.md#the-ci-watch-loop).

## One Script for Both Skills

Every local check this skill runs goes through `local-verifying`'s script, so the two skills share
one ledger and one set of check definitions, and a check this skill fixes is recorded for a later
`local-verifying` run:

```bash
yarn workspace @tooling/agents local-verifying ci                          # the PR's failing CI jobs
yarn workspace @tooling/agents local-verifying status --base origin/<branch> \
  --include test:api                                              # the plan, scoped to the fix
```

What each check runs, and the flags `status`, `next` and `run` accept, are
[The `local-verifying` Skill](./local-verifying.md#running-the-script-directly).

## Where the Pieces Live

The skill's procedure and the script its local checks run under live at these paths:

| Piece                                 | Path                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| The procedure a session follows       | `.claude/skills/pr-fixing-ci/SKILL.md`                                       |
| The script its local checks run under | `tooling/agents/src/skills/local-verifying/scripts/local-verifying/exec.mts` |
