---
description:
  "After each event that runs a pull request's state check (a push, a commit, a post, an agent
  returning, a session starting), the session that owns the pull request handles a failing CI run,
  review feedback, a conflict with or a fall behind the base and the open pull requests stacked on a
  pushed branch, each by its afterPush policy in pr-workflow.config.mts (auto, ask or never), within
  fixed limits on pushes, rebases and replies, in the order the check computes; an auto rebase or
  restack binds the owner as an obligation, and a session that is not the owner gets a notice only"
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/after-push.md -->

# After a Push

A pull request the developer opened, a draft included, is read by a state check after each event
that can change what it needs. The session that owns the pull request acts on what the check found:
a failing CI run, unanswered review feedback, a conflict with the base or a fall behind it, and the
open pull requests stacked on a pushed branch. Each of the four is a trigger, configured the same
way and handled within the same limits, in the one order the check computes.

- **The rule keeps the `after-push` name, the `after-push` hook id and the `afterPush` config key**,
  although a push is one event of several.
- **This rule decides when each trigger is acted on and in what order, never how.** The procedure
  for each trigger lives in its skill, per _Where Each Trigger's Procedure Lives_ below.

## The Events That Run the State Check

The check runs on these events, whatever the work behind the event was for:

| Event                                                                        | What runs the check                             |
| ---------------------------------------------------------------------------- | ----------------------------------------------- |
| The session's push to the pull request's branch                              | The `after-push` hook                           |
| The session's commit, at most once per recheck window                        | The `pr-attention` hook                         |
| A post through `pr-feedback`, `repair-duplicates` or `submit-review`         | The `pr-attention` hook                         |
| An agent returning, as the `Agent` tool's result                             | The `pr-attention` hook                         |
| The session starting                                                         | The `pr-attention` hook                         |
| `yarn workspace @tooling/agents pr-attention check <number>`, run on purpose | The command, which prints the steps it computed |

- **The recheck window is `AttentionRecheckMinutes` in
  `tooling/monorepo/src/config/pull-requests/attention.mts`.**
- **A prompt, and a commit or a push about to run, deliver only the ledger notice**: the events
  other sessions recorded on the branch, never a check.
- **A subagent's own tool calls run no check**, and its return does.
- **A push a subagent makes runs no check of its own**: the agent's return runs it in the session
  that launched the agent.
- **A push the replay script makes runs no hook**, so the session that ran the script runs
  `pr-attention check` for that pull request.

## Which Session Reacts

- **Only the pull request's owner acts on what the check finds.** The owner is the session the
  developer asked for the pull request's work, recorded as `owned` on the branch's coordination
  ledger.
- **The newest `owned` record of a live session decides the owner**, so the session the developer
  asked last owns the work. Ownership lapses once the owner is no longer a live session, and a
  `released` record ends it.
- **A session's check records it as the owner where no live session owns the pull request**, and a
  `pr-managing` plan records its session as the owner of each pull request whose work it starts.
- **The owner releases the pull request with
  `yarn workspace @tooling/agents pr-attention release <number>`** once its work is reported.
- **A session that is not the owner gets a notice only.** The notice names the owner and the command
  that brings this session's work into the pull request, `sessions:rescue <branch>`.
- **A session that is not the owner takes no step, owes no obligation, gets no stop hold and no
  denial, and acts on no `afterPush` reaction.** Every obligation stays with the owner.
- **A push by a session that is not the owner is still recorded as `pushed` on the ledger**, and the
  owner reads it at its next check.
- **A session that cannot read the live sessions counts as not the owner.**

```text
Disallowed: an implementing session that does not own the pull request rebases it after its push.
  "Pushed 3f2a1c9. The branch is behind main, so I rebased it and pushed by force."

Correct: the implementing session reads the notice, and the owner keeps the work.
  "Pushed 3f2a1c9. Session review-export owns the pull request and acts on its rebase, CI and
   feedback, so this session acts on none of them."
```

## The Triggers and Their Configuration

`afterPush` in `pr-workflow.config.mts` holds one policy per trigger, and the state check names,
after each event, what applies to the pull request:

| Trigger     | What it covers                                               | Where it applies                                                    | Committed policy                    |
| ----------- | ------------------------------------------------------------ | ------------------------------------------------------------------- | ----------------------------------- |
| `ci`        | A job of the pull request's CI run that fails                | An open pull request that is not a draft                            | `auto`                              |
| `conflicts` | A conflict with the base, or a branch behind it              | An open pull request, a draft included                              | `auto`                              |
| `feedback`  | Unanswered review feedback, grouped by origin                | An open pull request, a draft included                              | One policy per origin               |
| `stacked`   | The pull requests stacked on the pushed branch, transitively | An open pull request stacked on the pushed branch, a draft included | `rebase` `auto`, `feedback` `never` |

- **Every policy is `auto`, `ask` or `never`.**
- **A machine overrides any policy in `pr-workflow.config.local.mts`.**

### The Stacked Pull Requests

`afterPush.stacked` holds two policies, and each one no config file sets is `never`:

- **`rebase`**: whether each open pull request stacked on the pushed branch is rebased onto it.
- **`feedback`**: whether the base push's notice carries each stacked pull request's unanswered
  feedback. Each origin is capped by the stricter of its own `afterPush.feedback` policy and
  `stacked.feedback`.
- **`stacked` takes no `ci` policy**, because CI runs only on a pull request whose base
  `.github/workflows/ci.yml` lists, `main` alone, so it never runs on a stacked pull request.
- **After the main session's own push, the `after-push` hook lists the open pull requests once,
  takes those stacked on the pushed branch, and names them in its notice**, the lowest with
  `--old-base <previous head>`, the branch's head before the push, read from the push's own output.
- **The hook never sees a push the replay script or a `pr-writer` agent makes.** A `pr-writer` that
  pushed a branch therefore names in its report the open pull requests stacked on that branch, and
  the session rebases them as the trigger would.

### The Feedback Origins

`afterPush.feedback` holds one policy per origin, and the check groups the feedback by origin:

| Origin        | The feedback it covers                                                                                                              | Committed policy |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `self-review` | A submitted review the developer's own account left on their own pull request, such as the one another session's self-review posted | `ask`            |
| `own-notes`   | The developer's own pending review comments on their own pull request                                                               | `ask`            |
| `peer-review` | Any other account's review, thread or comment, a bot's included                                                                     | `never`          |

- **The committed feedback policies ask the developer before anything is addressed, and never touch
  another person's feedback unasked.**
- **The `own-notes` policy governs notes the check finds beside other work.** Inside a self-review
  or an addressing pass the notes are addressed without the ask, per _The Developer's Pending Notes
  Are Feedback in Self Mode_ in `.rule-library/workflow/code-review/re-review-rounds.md`.
- **`yarn workspace @tooling/agents pr-addressing:noticed-feedback <number>` prints every feedback
  group with its policy**, `never` groups included.

## What Each Policy Does

Each policy decides what the owner does with a trigger the check names, or with one feedback group:

1. **`auto`: act on it without asking**, by its trigger's procedure.
2. **`ask`: ask once, and carry on meanwhile.** The question goes through `AskUserQuestion`, one per
   trigger or feedback group, naming the pull request and what was found (for feedback, the origin,
   the count and each item's line), with acting beside the current work as its recommended option. A
   yes acts as `auto` does, and a no keeps the check from naming the same items again this session.
3. **`never`: do nothing, and say nothing.** The check never names it, and the session never reads
   or mentions it.

## Where Each Trigger's Procedure Lives

Each trigger's procedure is a section of the skill that owns it:

- **`ci`**: "Watch Started by a Push" in `.claude/skills/pr-watching-ci/SKILL.md`, with each fix
  made through `pr-fixing-ci`
- **`feedback`**: "Addressing a Group Beside the Work" in `.claude/skills/pr-addressing/SKILL.md`
- **`conflicts`**: "The Automatic Rebase" in `.claude/skills/pr-rebasing/SKILL.md`
- **`stacked`**: "A Stack Under the Automatic Rebase" in `.claude/skills/pr-rebasing/SKILL.md`

## The Limits That Bind Every Trigger

These limits are the only fixed parts of the rule, and no policy and no plan lifts them:

- **The work in progress never stops.** A trigger's work lands at a step boundary of that work, or
  runs in parallel where its files are disjoint from the files the work is writing.
- **A rebase is pushed by itself, from a clean tree, with nothing else in the push.**
- **No push is made between fixes that one CI run should judge together.** CI fixes and feedback
  fixes are each a commit of their own, and they go up in one push.
- **A fix alone never causes a push while a job of the run is pending or running.** It rides the
  next push the work makes, or goes up once the run has concluded.
- **A push the work was going to make anyway is never held.**
- **A reply to feedback goes out only after the push that carries its fix.**
- **An `ask` never blocks the other triggers.**
- **The `stacked` trigger only rebases, unless `stacked.feedback` opts in.** Its rebase pushes start
  no CI watch, no CI fix and no feedback pass on the stacked pull requests, whatever `afterPush.ci`
  and `afterPush.feedback` say, since each member of a stack would otherwise start a pass of its
  own.
- **The owner alone acts, for all four triggers**, per _Which Session Reacts_ above.
- **Feedback this session is already addressing is never taken up twice.** An item an addressing
  pass in this session holds in its ledger, or one a running `code-fixer` agent holds, needs nothing
  more.

## The Order the Check Computes

The check emits the owner's steps in one order, and the owner runs them in it:

| Order | Step      | What it is                                                        | Runs                                    |
| ----- | --------- | ----------------------------------------------------------------- | --------------------------------------- |
| 1     | `rebase`  | The branch rebased onto its base, where it conflicts or is behind | Alone, before any fix is written        |
| 2     | `triage`  | The feedback read and sorted, which changes nothing               | Beside the others, the rebase too       |
| 3     | `restack` | Each stacked pull request rebased onto the pushed branch          | Alone, once the base's rebase is pushed |
| 4     | `address` | The feedback fixes                                                | Beside the CI fixes                     |
| 5     | `ci-fix`  | The CI fixes                                                      | Beside the feedback fixes               |

- **`yarn workspace @tooling/agents pr-attention check <number>` prints the steps**, each with
  whether it runs alone and its policy, and `--json` prints them as JSON.
- **A conflict the check cannot read is never taken as clean.** It calls for no rebase, and the
  notice says to read it again after the recheck window.
- **The stacked pull requests restack bottom-up**, since each one rebases onto the head the branch
  below it reaches, and they are derived again after the base's next fix push.
- **The owner departs from the order only for a dependency, and its reply names the dependency.** A
  comment that removes the code a failing job tests goes before that job's fix, and the fix is
  written for the code that replaces it.
- **A CI fix that settles a comment makes that comment's reply "fixed in" that commit**, so the
  comment needs no commit of its own.
- **Work on files disjoint from the work in flight goes to a `code-fixer` agent at once**, and work
  on overlapping files joins the owner's own queue at its next step boundary.
- **An `ask` is put to the developer first**, so its answer arrives while the rest proceeds.
- **The reply states the order in a few lines, with any departure and its reason.**

```text
Disallowed: the CI fix is written for code a comment then deletes, and a push sits between the two.
  Fixed the failing totals spec in rounding.mts; pushed 3f2a1c9.
  Addressed the self-review comment: removed rounding.mts as asked; pushed 7b4e0d2.

Correct: the reply names the dependency, so the comment goes first and one push carries both.
  "Order: the self-review comment removes rounding.mts, which the failing totals spec tests, so the
   comment goes before the CI fix and the spec is updated to the code that replaces it. No
   conflict with the base, so no rebase. One push carries both commits, then the replies."
```

## Obligations Bind the Owner

- **An `auto` rebase or restack step records an obligation on the owner**: `rebase-<n>` or
  `restack-<n>`, where `<n>` is the pull request's number. An `ask` step, and every `triage`,
  `address` and `ci-fix` step, records none.
- **The obligations are stored per session and branch in the primary checkout's store**, so only the
  owner that recorded one is bound by it.
- **The `pr-attention` hook holds the owner's stop while an obligation is open and not deferred**,
  at most `StopHoldLimit` times per obligation, from
  `tooling/monorepo/src/config/pull-requests/attention.mts`.
- **While a rebase is owed, the hook denies the owner's commit and the owner's write to a file in
  its checkout, once per obligation.** Repeating the call goes ahead.
- **An owed rebase is discharged once a later check no longer calls for it.** A check that cannot
  read the conflict discharges nothing.
- **An obligation the owner will not act on is closed with
  `yarn workspace @tooling/agents pr-attention defer <number> <obligation> --reason <text>`**, and
  the reason is required.
- **`PR_ATTENTION_MODE` takes `hold`, the default, `warn`, which turns the hold and the denial into
  advice, and `off`**, listed in `docs/wiki/reference/ai/settings/hooks/overrides.md`.

```text
Disallowed: the owner stops with the rebase it owes still open and gives no reason.
  "Addressed the three threads and pushed 4c1d2e0." (rebase-4801 still open)

Correct: the owner rebases first, or closes the obligation with its reason.
  yarn workspace @tooling/agents pr-attention defer 4801 rebase-4801 --reason "the base's only new
  commit is a docs change the reviewer asked to land after this pull request"
```
