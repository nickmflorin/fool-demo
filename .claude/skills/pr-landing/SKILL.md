---
name: pr-landing
description: >-
  Drive one pull request from wherever it stands to merged: answer its feedback through
  pr-addressing, rebase it through pr-rebasing where it conflicts, watch its CI and fix failures
  through pr-watching-ci, loop back on new feedback, new failures and new conflicts until the merge
  gate is clear, then merge through pr-merging. Use when the developer says "get this PR in", "get
  PR 123 in", "land this PR", "babysit this PR until it merges", or invokes /pr-landing. One pull
  request only: several are pr-managing with the land action. --approve-fixes lets pr-addressing
  make every fix and decline without its gate, and --admin lets the merge through a missing or
  dismissed approval; both are off unless the developer gives them. It never touches a draft, never
  approves or reviews, and never merges past the gate.
argument-hint:
  '[<pr-number>] [--approve-fixes] [--admin] [--after <pr-number>] [for <duration>] [--parallel
  <mode>] [--max-subagents <count>] [--max-sessions <count>]'
---

# Landing a Pull Request

This skill takes one pull request from wherever it stands to merged, and carries only its own
sequencing: every step is another skill's, which it invokes and does not restate. It never touches a
draft, never approves or reviews, and never merges past the gate. Landing several pull requests is
`.claude/skills/pr-managing/SKILL.md` with the `land` action, which runs this skill once per pull
request.

## Arguments

The skill takes eight arguments, and passes each flag only to the skill or command that owns it:

| Argument                  | Meaning                                              | Passed to                         |
| ------------------------- | ---------------------------------------------------- | --------------------------------- |
| `<pr-number>`             | The pull request to land, or the current branch's    | Every skill it invokes            |
| `--approve-fixes`         | The developer's approval of every fix and decline    | `pr-addressing`                   |
| `--admin`                 | Lifts the `review-required` hold                     | `pr-merging` and the gate command |
| `--after <pr-number>`     | Holds the merge until the named pull request is gone | `pr-merging` and the gate command |
| `for <duration>`          | A time budget for the watch, with none by default    | `pr-watching-ci`                  |
| `--parallel <mode>`       | The mode: `auto`, `sessions`, `agents` or `pool`     | `pr-managing:plan`                |
| `--max-subagents <count>` | The subagent cap the run's units count against       | `pr-managing:plan`                |
| `--max-sessions <count>`  | The session cap under the `sessions` mode            | `pr-managing:plan`                |

The last three flags outrank the `review.parallel` group of `pr-workflow.config.mts` for this run
alone, and `pr-managing:plan` schedules the run's units under them, as
`.claude/skills/pr-managing/references/operation-plan.md` sets out. A unit of the run starts a
background session only under `--parallel sessions`, or where the review config's `parallel.mode` is
`sessions`.

## 1. Resolve the Pull Request and Its Checkout

Read the pull request and stop on a draft, on a pull request that is not open, and on another
author's pull request with no takeover named for it, per Outward Actions in
`.rule-library/workflow/agent-behavior.md`. Take the base from `base.ref`, work in the checkout that
holds the head branch. The session asked to land the pull request owns its work, so run the
attention check, which records the ownership and prints the steps and obligations, and proceed:

```bash
yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID"
```

Compare `HEAD` with `origin/<head>` both ways, so the skill never pushes over unpushed work.

## 2. Read the Gate and Take the Step It Names

Run `pr-merging:gate` with the flags the invocation carries, and take the step the first hold line
names, per the table in the section "The Loop of `pr-landing`" below. Read the gate again after
every step.

## 3. Answer the Feedback

Invoke `.claude/skills/pr-addressing/SKILL.md` on the pull request, with `--approve-fixes` where the
developer gave it. Without the flag, that skill's step 3 gate stops as it always does, and an Ask
stops the loop either way.

## 4. Rebase Where It Conflicts

Invoke `.claude/skills/pr-rebasing/SKILL.md` for the one pull request, only on a `conflicting` hold
or after a parent merged. The request to land the pull request is the developer's request for that
rebase and its push, which uses `--force-with-lease=<branch>:<expected-sha> --force-if-includes`.
After the push, correct any statement in the pull request's body that the rebase made false.

## 5. Watch the Run

Enter `.claude/skills/pr-watching-ci/SKILL.md` at its step 3, since step 1 here made the preflight,
and add the two reactions the loop table below names.

## 6. Merge

Enter `.claude/skills/pr-merging/SKILL.md` at its step 2, passing `--admin` and `--after` where the
invocation carried them.

## 7. Report the Outcome

Stop the watch first. The report names:

- the squash commit
- each piece of feedback answered, with the commit that carries it
- each conflict resolved, and how
- each CI failure fixed
- the verdict of `pr-rebasing` step 8 for each rebase
- the flags in force, with every fix and decline made under `--approve-fixes`
- each hold left where the loop stopped

## 8. What the Skill Never Does

The skill never does any of the following:

- touches a draft
- approves or reviews
- merges past the gate
- runs a checker on its own initiative
- re-runs a job without asking
- bypasses a git hook

## The Loop of `pr-landing`

Every hold line the gate prints ends in the step that clears it, and the gate prints its holds in
the order they are worked, so this skill takes the step the first hold names. The skill restates no
hold, and maps only the 9 step words to its own sections:

| Step the first hold names | What `pr-landing` does                                                          |
| ------------------------- | ------------------------------------------------------------------------------- |
| `stop`                    | Step 7: it reports the hold and what the line says clears it                    |
| `address`                 | Step 3, `pr-addressing`                                                         |
| `rebase`                  | Step 4, `pr-rebasing`                                                           |
| `reread`                  | It reads the gate again                                                         |
| `watch`                   | Step 5, `pr-watching-ci`                                                        |
| `ask`                     | Step 6, where `pr-merging` puts its question under `--admin`                    |
| `wait`                    | It waits under `pr-watching-ci:watch <number> --until-closed`, then rereads     |
| `settle`                  | It waits for the other checks, as _Waiting for the Other Checks_ below sets out |
| `merge`, on `ready`       | Step 6, `pr-merging`                                                            |

During step 5 the watch prints lines for more than CI, and this skill reacts to the following ones
without ending the watch:

| Line the watch printed          | Reaction                                                                 |
| ------------------------------- | ------------------------------------------------------------------------ |
| `NEW FEEDBACK`                  | Step 3 at once, with `pr-addressing`'s push held until the run concludes |
| `mergeable=CONFLICTING`         | Step 4 at once, since a conflicting pull request has no run to preserve  |
| `ci-success=SUCCESS`            | Step 2, which reads the gate again                                       |
| Any condition that ends a watch | Step 7, the report                                                       |

### Waiting for the Other Checks

On `settle`, run `pr-watching-ci:watch <number> --until-checks-concluded` in the background and
leave off `--budget-minutes`, so the command applies `CheckWaitBudgetMinutes`. The step 5 reactions
in the table above do not apply to the wait. When the command exits, read the gate again. Where the
command printed `watch budget reached` and the first hold still names `settle`, go to step 7 without
starting a second wait.
