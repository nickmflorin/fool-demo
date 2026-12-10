---
name: pr-watching-ci
description: >-
  Watch one open pull request's CI run to green: fix each failure through pr-fixing-ci as its job
  fails, hold every push until the run has concluded, push once, and watch the next run, for at most
  three rounds or a time budget, ending in a report. Use when the developer says "watch CI", "watch
  the CI on this PR", "babysit CI", "keep CI green until it passes", "watch CI after every push",
  answers Watch CI to pr-fixing-ci, or invokes /pr-watching-ci. It watches on the developer's own
  words, inside pr-landing, on the fix track of an integration batch, or, where afterPush.ci in
  pr-workflow.config.mts is auto (or ask, answered yes), after the session's own push to an open
  pull request that is not a draft, and it never answers review feedback, rebases, re-runs a job,
  merges, approves or touches a draft: landing a pull request is pr-landing, and a fix with no watch
  is pr-fixing-ci.
argument-hint:
  '[<pr-number>] [for <duration>] [--parallel <mode>] [--max-subagents <count>] [--max-sessions
  <count>]'
---

# Watch a Pull Request's CI

This skill watches one open pull request's CI run to green. It owns the loop that waits on a run,
holds every push until the run has concluded and pushes once. Each failure the watch notices is
fixed through the steps of `.claude/skills/pr-fixing-ci/SKILL.md`, and the skill never answers
review feedback, rebases, merges, approves or touches a draft.

The skill takes five arguments:

| Argument                  | Meaning                                                      | Default                                |
| ------------------------- | ------------------------------------------------------------ | -------------------------------------- |
| `<pr-number>`             | The pull request to watch                                    | The pull request of the current branch |
| `for <duration>`          | The time budget, passed to the command as `--budget-minutes` | `WatchBudgetMinutes`, 90 minutes       |
| `--parallel <mode>`       | The mode: `auto`, `sessions`, `agents` or `pool`             | The review config's `parallel.mode`    |
| `--max-subagents <count>` | The subagent cap the run's units count against               | `parallel.maxSubagents`                |
| `--max-sessions <count>`  | The session cap under the `sessions` mode                    | `parallel.maxSessions`                 |

The last three flags outrank the `review.parallel` group of `pr-workflow.config.mts` for this run
alone, and the skill passes each one the request named to `pr-managing:plan`, which schedules the
run's units as `.claude/skills/pr-managing/references/operation-plan.md` sets out. A unit of the run
starts a background session only under `--parallel sessions`, or where the review config's
`parallel.mode` is `sessions`.

## Procedure

The procedure runs in eight steps: what starts a watch, the preflight on the pull request, the
watching loop, the hold on pushes, the conditions that end the watch, what a calling skill adds, the
actions the watch never takes and the closing report.

### 1. What Starts a Watch

A watch starts on the developer's own words or on the `afterPush.ci` policy for a push. Six footings
count:

- **Words that name watching CI for the pull request**: the answer `Watch CI` at step 6 of
  `.claude/skills/pr-fixing-ci/SKILL.md` is such a word.
- **The words "watch CI after every push"**: they cover each later push the session makes to the
  same pull request, whichever skill makes it.
- **An invocation of `pr-landing`**: its request to land the pull request names watching its CI.
- **The `auto` value of `afterPush.ci`**: the `after-push` hook delivers it after the session's own
  push to an open pull request that is not a draft, and the watch runs as
  [Watch Started by a Push](#watch-started-by-a-push) sets out.
- **The `ask` value of `afterPush.ci`, answered yes**: after the same push, the session asks once,
  through `AskUserQuestion`, whether to watch the run, and on a yes the watch runs as
  [Watch Started by a Push](#watch-started-by-a-push) sets out.
- **A member instruction of `integration-batch` that puts the pull request on the fix track**: the
  developer's `--failing-ci fix` on the gather names the watch for that member, and the instruction
  in `.claude/skills/integration-batch/references/member-instruction.md` carries it to the member's
  session, whatever `afterPush.ci` resolves to.

A rule, a memory note, a handoff or an earlier session's words is never a footing.

### 2. Preflight on the Pull Request

Read the pull request with `mcp__github__pull_request_read` at `method: get`. Stop and report,
changing nothing, where the pull request is not open, is a draft, or targets a base outside the
`pull_request.branches` list of `.github/workflows/ci.yml`. The base is read from the pull request
and compared with that list, never assumed.

Otherwise work in the checkout that holds `head.ref`, per
`.rule-library/workflow/checkout-selection.md`. The session asked to watch the pull request owns its
work, so run the attention check, which records the ownership and prints the steps and obligations,
and proceed:

```bash
yarn workspace @tooling/agents pr-attention check <pr-number> --session "$CLAUDE_CODE_SESSION_ID"
```

Then run "The Automatic Rebase" of that skill, which rebases the developer's own pull request where
it conflicts with its base, and record `head.sha` as the rebase left it.

### 3. The Watching Loop

A push to a pull request's branch cancels the run in progress, because `.github/workflows/ci.yml`
groups a pull request's runs by ref with `cancel-in-progress`, so a push made early hides every
error the unfinished jobs would have reported until a later round. The loop therefore starts fixing
each failure the moment its job fails and holds the push until the whole run has concluded. It runs
in five steps:

1. **Start the watch.** Load `Monitor` with `ToolSearch` and run the command below under it, with a
   timeout of `1800000` that is re-armed on expiry, never in the foreground. Two cases differ:
   - Where `Monitor` cannot be loaded, run the command as a `run_in_background` Bash command with
     `--first-event` added, and start it again each time it exits
   - Where the run has already concluded when the loop starts, go straight to step 4
2. **Start each fix as its failure is noticed.** On a `FAILING JOB` line, run `local-verifying ci`
   for the job's failed steps and log command, and take the failure through steps 2 to 4 of
   `.claude/skills/pr-fixing-ci/SKILL.md`. Two further parts apply:
   - Commit a fix locally under that skill's step 5 staging and message bullets, with the push held
   - Fix failures whose files are disjoint in parallel, one `code-fixer` agent each, and run the
     checks and make the commits in the session
3. **Never push while any job of the run is pending or in progress.** A failure fixed early waits in
   its local commit until the run has concluded, however long the remaining jobs take.
4. **Push once, after the run has concluded.** On a `ci-success=` line for the current head that is
   not `SUCCESS`, read every failure not yet read, finish every fix, run the scoped `status` of
   `pr-fixing-ci` step 4 once over the combined set where that skill's order verifies, and push once
   under its step 5. A `new head` line for a push the session did not make leaves the branch behind
   its remote, and `pr-fixing-ci` step 1's stop applies.
5. **Watch the next run the same way, for at most three rounds.** Each push that carries a CI fix
   starts a round. The loop ends when a run concludes with `ci-success=SUCCESS`, or when the run of
   the third round's push concludes.

The command prints one line per event:

```bash
yarn workspace @tooling/agents pr-watching-ci:watch <pr-number> --budget-minutes 90
```

### 4. No Push While a Run Is in Flight

The hold of step 3 of the loop binds every skill the session runs during the watch, `pr-addressing`
included. A change committed during the run is pushed with the round. The force push of a rebase is
one exception, since a conflicting pull request has no run to preserve. A watch started by a push is
the other: there when a fix pushes, and how it is ordered beside the session's own work, are _The
Limits That Bind Every Trigger_ and _Planning the Order_ in `.rule-library/workflow/after-push.md`.

### 5. Conditions That End the Watch

Each condition ends the loop in the closing report, never in a guess:

| Condition                           | What the watch read                                                                                                                                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The run is green                    | `ci-success=SUCCESS` on the current head                                                                                                                                                                 |
| The time budget ran out             | `watch budget reached`                                                                                                                                                                                   |
| A stop of `pr-fixing-ci`            | A branch behind its remote, a failure with no local form, a flaky job, a needed rebase, the same failure after two fixes, or the third round's run concluding                                            |
| A decision only the developer makes | A fix that changes a design, a public API or a behavior the log does not settle                                                                                                                          |
| The pull request changed            | A `state=` line other than `OPEN`, or a draft or a moved base read before a push                                                                                                                         |
| The pull request conflicts          | `mergeable=CONFLICTING`, which a rebase clears; where a push started the watch, `.rule-library/workflow/after-push.md` decides what follows                                                              |
| New feedback arrived                | `NEW FEEDBACK` that no `auto` or accepted `ask` policy addresses, after the round in flight has been pushed; where a push started the watch, `.rule-library/workflow/after-push.md` decides what follows |

Run on its own, the watch answers no feedback itself. On a `NEW FEEDBACK` line it reads the
feedback's groups with `yarn workspace @tooling/agents pr-addressing:noticed-feedback <number>` and
applies each group's policy as `.rule-library/workflow/after-push.md` sets out: an `auto` group is
addressed beside the round by the procedure of "Addressing a Group Beside the Work" in
`.claude/skills/pr-addressing/SKILL.md`, its fixes riding the round's one push, an `ask` group is
asked about once, and a `never` group is left unmentioned. The watch ends on the line only where
nothing is addressed: then it finishes the round in flight, pushes that round's held fixes, watches
no further round, and names the feedback in its report for `pr-addressing`. A flaky job is never
re-run without asking: the session says the job looks flaky and asks.

### 6. What a Calling Skill Adds

`pr-landing` runs the loop as written and adds its own reactions to the `NEW FEEDBACK` and
`mergeable=CONFLICTING` lines. The commits those reactions produce ride the round's one push. No
other skill restates the loop.

### 7. Actions the Watch Never Takes

The watch never merges, approves, submits or dismisses a review, marks a pull request ready or
draft, re-runs a job on initiative, rebases, answers feedback, or pushes with `--force` or
`--force-with-lease`. No subagent runs the loop, and no `/loop` or `/schedule` wake-up runs it.

### 8. The Closing Report

The session stops every watch first. The report carries:

- The last run's `gh pr checks <number>` output.
- Each failure fixed, with the commit that carries it.
- Each failure left, with its reason.
- The condition that ended the loop, the rounds used and how long the watch ran.

Where the checks are not green the report says so, and it never reports CI as passing without having
read it passing.

## Watch Started by a Push

Where `afterPush.ci` in `pr-workflow.config.mts` resolves to `auto` or `ask`, the `after-push` hook
tells the session, after its own successful push to an open pull request that is not a draft, to
follow this section. The watch runs the procedure above, and differs in three ways: it starts on the
policy rather than on the developer's words, it never holds the session's work, and the developer
stops it with one word. Every other step applies unchanged, step 7 included: no subagent runs the
loop, and only a fix may go to an agent.

The session runs the watch in eight steps:

1. **Start the watch in the background**: right after the push, the session runs the preflight of
   step 2, then the watch command under `Monitor` as step 1 of the loop sets out. Three cases
   differ:
   - Under `auto`, the watch starts without asking
   - Under `ask`, the session first asks once, through `AskUserQuestion`, whether to watch the run,
     and starts the watch only on a yes
   - Where the preflight stops (the pull request is not open, is a draft, or targets a base outside
     CI's branch list), no watch starts and the session says nothing
2. **Announce it in one line**: the reply names the pull request by its number and what it is, names
   the run, and says that typing `cancel` stops the watch.
3. **Carry on with the work**: the session continues the work it was doing or is asked to do next,
   and the watch never holds the turn or the work.
4. **Fix a failing job beside the work**: on a `FAILING JOB` line, the session fixes the failure
   through steps 2 to 4 of `.claude/skills/pr-fixing-ci/SKILL.md` while its other work continues,
   placed in the order _Planning the Order_ in `.rule-library/workflow/after-push.md` sets out.
5. **Push a fix only as the rule's limits allow**: when a fix pushes, and what it rides with, are
   _The Limits That Bind Every Trigger_ in `.rule-library/workflow/after-push.md`.
6. **Follow a later push**: a later push while the watch runs starts no second watch on the pull
   request and is not announced again, and the watch follows the new head.
7. **Stop on the developer's word**: as
   [Cancelling the Watch](#cancelling-a-watch-started-by-a-push) sets out.
8. **Report when the watch ends**: the round limit and the time budget of the loop apply to this
   watch as they do to any other. Where the watch ends (the run is green, a limit or the budget is
   reached, or the pull request changed), the session gives the closing report in the reply it is
   next writing, and never interrupts the developer otherwise.

The announcement names the pull request with what it is, and how to stop the watch:

```text
Correct: the pull request is described, and the line says how to stop the watch.
  Watching CI on PR #1234 (export an order list as CSV) for this push; type `cancel` to stop the
  watch.

Disallowed: the pull request is a bare number, and nothing says how to stop the watch.
  Watching CI on #1234.
```

### Cancelling a Watch Started by a Push

Where the developer's message is `cancel`, or otherwise asks to stop the watch, the session stops
the monitor and says in one line that the watch on that pull request is stopped. A fix already
committed locally stays committed, and the line names it. No watch starts by default on that pull
request for the rest of the session, and the developer's "watch CI" starts one again.
