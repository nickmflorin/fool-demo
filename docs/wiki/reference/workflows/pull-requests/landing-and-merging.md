<!-- cspell:ignore watchq watchci -->

# Pull Request Landing and Merging

This page describes how a pull request goes from open to merged through the committed skills:
`pr-watching-ci` watches its CI, `pr-merging` merges it through a gate, `pr-landing` sequences the
two with the answering and rebasing skills, and `pr-managing` runs `pr-landing` over several pull
requests. How open pull requests group into streams and how a rebase runs is
[Pull Request Stacking and Rebasing](stacking-and-rebasing.md).

## Which Skill Takes Which Request

Each request names one skill, and a skill never takes work that another owns:

| The request                                             | Skill            | What it never does                                        |
| ------------------------------------------------------- | ---------------- | --------------------------------------------------------- |
| Fix a pull request's failing CI jobs and push the fix   | `pr-fixing-ci`   | Waits on a run, which is `pr-watching-ci`                 |
| Watch a pull request's CI to green, fixing each failure | `pr-watching-ci` | Answers feedback, rebases, merges or touches a draft      |
| Merge one pull request that the merge gate clears       | `pr-merging`     | Fixes, rebases or answers anything to clear a hold        |
| Take one pull request from where it stands to merged    | `pr-landing`     | Merges past the gate, approves or reviews                 |
| Land several pull requests, `land`                      | `pr-managing`    | Merges outside the `land` action, or opens a pull request |

Each skill's own `SKILL.md` carries its steps, and this page carries the flow between them.

## How the Skills Delegate

Each skill owns one behavior and calls the skill that owns the next, so a step is written in one
place. The diagram shows which skill invokes which, with each arrow pointing at the skill invoked:

```text
pr-managing (land, from the orchestrating session)
    │
    ▼
pr-landing ──▶ pr-addressing     answers feedback
    │     ──▶ pr-rebasing        rebases where the pull request conflicts
    │     ──▶ pr-watching-ci ──▶ pr-fixing-ci     fixes each failure the watch reads
    │     ──▶ pr-merging         merges where the gate clears
```

No skill restates another's steps. `pr-landing` invokes a skill and takes its report, `pr-merging`
lists no hold because every hold line the gate prints says what clears it, and `pr-fixing-ci` keeps
the steps that fix a failure while `pr-watching-ci` keeps the loop that waits on a run. The
developer's words decide what a skill may do on its own: `--approve-fixes` and `--admin` reach
`pr-landing` only where the developer gave them, and a watch starts only on the developer's words or
inside `pr-landing`.

Landing one pull request is the loop `pr-landing` runs: it takes the claim, reads the merge gate,
takes the step the first hold names, and reads the gate again until the pull request merges or a
hold stops it:

<!-- generated: flow pr.land -->

```mermaid
---
title: "Landing one pull request"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_pr_land["pr-landing"]
    pr_land_start["Resolve the pull request and its checkout; record ownership"]
    pr_land_gate["Read pr-merging:gate again"]
    pr_land_q{{"Which step does the first hold name?<br/><i>script decides</i>"}}
    pr_land_wait["Wait for the other checks, or for the --after pull request to close"]
    pr_leaf_landreport("Reported: the squash commit, what was answered, rebased and fixed, or the hold it stopped on")
  end
  pr_e_land(["Get this pull request in"])
  ghost_pr_merge["Merging when asked"]
  pr_e_land --> pr_land_start
  pr_land_start -->|"a draft, closed, or another author's with no takeover"| ghost_pr_merge
  pr_land_start --> pr_land_gate
  pr_land_gate --> pr_land_q
  pr_land_q -->|"reread"| pr_land_gate
  pr_land_q -->|"settle, or wait on --after"| pr_land_wait
  pr_land_wait --> pr_land_gate
  pr_land_q -->|"merge, or ask under --admin"| ghost_pr_merge
  pr_land_q -->|"stop"| pr_leaf_landreport
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  class pr_e_land entry
  class pr_land_start,pr_land_gate,pr_land_wait step
  class pr_land_q decision
  class pr_leaf_landreport leaf
  class ghost_pr_merge ghost
  style flow_pr_land fill:#eff6ff,stroke:#93c5fd,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Merging when asked](#the-merge-gate)
- **Reached from**: [Watching the run](#the-ci-watch-loop), [Merging when asked](#the-merge-gate),
  [Managing and watching](skill-map.md#several-pull-requests)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership),
  [Addressing feedback](skill-map.md#the-addressing-flow),
  [Rebasing a pull request or a stack](stacking-and-rebasing.md#the-rebase-flow),
  [Watching the run](#the-ci-watch-loop)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## The CI Watch Loop

`pr-watching-ci` watches one open pull request's CI run to green. A pull request's runs are grouped
by ref with `cancel-in-progress` in `.github/workflows/ci.yml`, so the loop holds every push until a
run has concluded and pushes once per round.

Watching the run starts from a push or a request to watch, checks that the pull request is open,
ready and on a base CI runs on, takes the claim, and runs the rounds until the watch ends in its
report:

<!-- generated: flow ci.watch -->

```mermaid
---
title: "Watching the run"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_ci_watch["pr-watching-ci"]
    ci_watchq("Watch the run this push starts?")
    ci_wait["pr-watching-ci fixes each failing job as it fails, holds the push until the run ends, pushes once; three rounds"]
    ci_leaf_pushed("Reports the commit it pushed, and that CI was not read after it")
    ci_result{{"Red or green?<br/><i>github decides</i>"}}
    ci_watch_pre["Preflight: open, ready, a base CI runs on; record ownership"]
    ci_leaf_watchend("The watch ends in its report: green, budget, a stop, a change, a conflict or new feedback")
  end
  ci_leaf_nothing("Nothing notices a result until the developer asks or a watch polls")
  ci_e_watchci(["Watch CI on this pull request"])
  ghost_pr_land["Landing one pull request"]
  ci_watchq -->|"no"| ci_leaf_pushed
  ci_wait --> ci_result
  ci_wait -->|"inside pr-landing: green, new feedback or a conflict"| ghost_pr_land
  ci_watchq -->|"Watch CI, or the request said watch"| ci_watch_pre
  ci_e_watchci --> ci_watch_pre
  ci_watch_pre -->|"open, ready, on a CI base"| ci_wait
  ci_watch_pre -->|"closed, a draft, or a base CI ignores"| ci_leaf_watchend
  ci_result -->|"red, under three rounds: push the round, watch the next run"| ci_wait
  ci_result -->|"green, or the third round"| ci_leaf_watchend
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  class ci_watchq ask
  class ci_wait,ci_watch_pre step
  class ci_leaf_pushed,ci_leaf_nothing,ci_leaf_watchend leaf
  class ci_result decision
  class ci_e_watchci entry
  class ghost_pr_land ghost
  style flow_ci_watch fill:#fff7ed,stroke:#fdba74,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Landing one pull request](#how-the-skills-delegate)
- **Reached from**: [Landing one pull request](#how-the-skills-delegate),
  [Rebasing a pull request or a stack](stacking-and-rebasing.md#the-rebase-flow),
  [Fixing CI](skill-map.md#fixing-ci)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership),
  [Fixing CI](skill-map.md#fixing-ci)
- **Outside events**: CI finishes on the head: noticed by [Watching the run](#the-ci-watch-loop),
  [Addressing feedback](skill-map.md#the-addressing-flow) · the CI review gate posts its review
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Why a Push Is Held

A push cancels the run in progress, and a push made early hides every error the unfinished jobs
would have reported until a later round. The hold binds every skill the session runs during the
watch, `pr-addressing` included: a change committed during the run is pushed with the round. The
force push of a rebase is the one exception, since a conflicting pull request has no run to
preserve.

### One Round

A round fixes each failure as its job fails and pushes once the run has finished. The loop, drawn
for one round:

```text
  watch the run (pr-watching-ci:watch, under Monitor)
        │
        ├── a job fails ──▶ read its log ──▶ fix it, check it locally, commit locally
        │                                    (disjoint failures in parallel, one agent each)
        │
        ▼
  every job concluded? ── no ──▶ keep watching, never push
        │
       yes
        ▼
  read the remaining failures ──▶ finish every fix ──▶ one scoped local pass ──▶ push once
        │
        ▼
  next round, watched the same way
```

### When the Watch Ends

The loop ends in a report when a run concludes green, when the run of the third round's push
concludes, or when the 90 minute time budget runs out. It also ends on a stop of `pr-fixing-ci`, on
a decision only the developer makes, on a pull request that is no longer open, on a conflict, and on
new feedback after the round in flight has been pushed. Run on its own, the watch records each
`NEW FEEDBACK` line and answers none; inside `pr-landing` the reaction is `pr-landing`'s. A flaky
job is never re-run without asking.

## The Watch's Lines

`pr-watching-ci:watch` polls the pull request's status and prints one line per event, which the
`Monitor` tool delivers to the session as it is printed. A session that cannot load `Monitor` runs
the command in the background with `--first-event`, which exits at the first poll that printed an
event. The lines the command prints are:

<!-- generated: watch-events -->

| Event            | Line                                         | Meaning                                                                                    |
| ---------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `base-moved`     | `base-moved=<base>@<short sha>`              | The base branch's head differs from the read before                                        |
| `conflicts`      | `conflicts=<clean\|conflicting>`             | The first local read, or a trial merge onto the base flipped between clean and conflicting |
| `failing-job`    | `FAILING JOB <name>`                         | A workflow's job is failing that the read before, on the same head, did not hold           |
| `mergeable`      | `mergeable=<VALUE>`                          | The first read, or the pull request is mergeable in a way it was not before                |
| `new-feedback`   | `NEW FEEDBACK from <login> (<STATE>): <url>` | An activity is newer than the watch's start, from neither the viewer nor a noise login     |
| `new-head`       | `new head <short commit id>`                 | The head differs from the read before                                                      |
| `required-check` | `ci-success=<VERDICT>, then failing=[...]`   | The rollup is terminal, and the verdict or the head changed since the read before          |
| `state`          | `state=<STATE>`                              | The first read, or the pull request changed state                                          |

<!-- /generated -->

## The Merge Gate

`pr-merging:gate` decides whether a pull request may merge, from the pull request's status, its
feedback inventory, the base's latest CI run and the flags of the invocation. It prints `ready` or
`held` on the first line, the head it read on the second, and one line per hold after them, and it
exits `0` for either verdict because a held pull request is an answer and not a failure. Each hold
line says what clears it and names the step that does, so `pr-landing` takes the step the first hold
names and no skill restates the set.

Merging when asked is the flow `pr-merging` runs: it takes the claim, reads the gate, and merges by
squash, pinned to the head the gate printed, only where the gate finds the pull request ready:

<!-- generated: flow pr.merge -->

```mermaid
---
title: "Merging when asked"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_pr_merge["pr-merging"]
    pr_merge_gate["pr-merging records ownership; pr-merging:gate reads draft, feedback, base CI, conflicts, checks, reviews and --after"]
    pr_merge_q{{"What does the merge gate find?<br/><i>script decides</i>"}}
    pr_leaf_refuse("Refused: a draft or a closed pull request is never merged")
    pr_leaf_held("Held, and the report names why")
    pr_ask_merge("Under --admin, a standing request for changes is the only hold: merge anyway?")
    pr_w_merge[/"Squash merge pinned to the head the gate printed<br/><i>via github</i>"/]
    pr_merge_after["Confirm the merge and each closed issue; report the squash commit and the last head"]
    pr_leaf_merged("Merged, and the report names the squash commit")
  end
  pr_e_merge(["Merge this pull request"])
  pr_leaf_unseen("Nothing notices until the developer asks, a watch runs or a grooming run reads it")
  ghost_pr_land["Landing one pull request"]
  pr_e_merge --> pr_merge_gate
  pr_merge_gate --> pr_merge_q
  pr_merge_q -->|"a draft"| pr_leaf_refuse
  pr_merge_q -->|"any other hold: each line names what clears it"| pr_leaf_held
  pr_merge_q -->|"under --admin, only changes requested"| pr_ask_merge
  pr_merge_q -->|"ready"| pr_w_merge
  pr_ask_merge -->|"yes"| pr_w_merge
  pr_ask_merge -->|"no"| pr_leaf_held
  pr_w_merge --> pr_merge_after
  pr_merge_after --> pr_leaf_merged
  pr_merge_after -->|"inside pr-landing"| ghost_pr_land
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  class pr_e_merge entry
  class pr_merge_gate,pr_merge_after step
  class pr_merge_q decision
  class pr_leaf_refuse,pr_leaf_held,pr_leaf_unseen,pr_leaf_merged leaf
  class pr_ask_merge ask
  class pr_w_merge write
  class ghost_pr_land ghost
  style flow_pr_merge fill:#eff6ff,stroke:#93c5fd,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Landing one pull request](#how-the-skills-delegate)
- **Reached from**: [Managing and watching](skill-map.md#several-pull-requests),
  [Landing one pull request](#how-the-skills-delegate)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership)
- **Outside events**: The pull request is merged: in the GitHub UI, with gh, or by pr-merging:
  noticed by [Filing](../issues/index.md#filing) · GitHub, at once,
  [Managing and watching](skill-map.md#several-pull-requests) · a watch on it switches to the
  follow-up, [Where the developer is needed](skill-map.md#where-the-developer-is-needed) · listed
  while leftovers or a stale ruling remain,
  [The grooming run and its checks](../issues/index.md#the-grooming-run-and-its-checks) (planned) ·
  the next grooming run: its ruling marker missing or stale,
  [The grooming run and its checks](../issues/index.md#the-grooming-run-and-its-checks) (planned) ·
  the next grooming run: an issue still open,
  [Rebasing a pull request or a stack](stacking-and-rebasing.md#the-rebase-flow) · pull requests
  stacked above are retargeted, [Merging when asked](#the-merge-gate) · leftover feedback, when none
  of these runs; The pull request is closed without merging: noticed by
  [Merging when asked](#the-merge-gate) · the comment on the issue and the marker stay
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### What the Gate Lifts

The gate takes two flags, and each lifts at most one thing:

| Flag                  | What it does                                                                      |
| --------------------- | --------------------------------------------------------------------------------- |
| `--admin`             | Lifts the `review-required` hold, and admits the question a standing request asks |
| `--after <pr-number>` | Holds the merge until the named pull request has merged or closed                 |

`--admin` never lifts a pending or failing check, an unanswered item, a conflict or a failing base.
A standing request for changes holds a merge whatever the flags: where it is the only hold and the
invocation carries `--admin`, `pr-merging` asks the developer once, and a yes merges.

### The Holds

The gate's holds, in the order the gate prints them, are:

<!-- generated: merge-holds -->

| Hold                    | Cleared by                                                                                | Step      | Meaning                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------- |
| `not-open`              | nothing: there is no pull request to merge                                                | `stop`    | The pull request is closed or already merged                                    |
| `draft`                 | marking it ready for review                                                               | `stop`    | The pull request is a draft                                                     |
| `unanswered-feedback`   | a reply on each item, through pr-addressing                                               | `address` | Feedback from anyone has no reply, and its reviewer has not resolved it         |
| `unreplied-own-threads` | a reply on each thread, through pr-addressing                                             | `address` | A thread opened by the pull request's author has no reply                       |
| `pending-notes`         | applying each note, or submitting or discarding the pending review, through pr-addressing | `address` | A pending review of the author holds comments                                   |
| `base-ci-failing`       | a passing CI run on the base                                                              | `stop`    | The base branch's own CI run is failing, so a merge would land on a broken base |
| `conflicting`           | a rebase onto the base, through pr-rebasing                                               | `rebase`  | The head conflicts with the base                                                |
| `mergeability-unknown`  | reading the gate again                                                                    | `reread`  | GitHub has not computed whether the head merges cleanly                         |
| `ci-missing`            | a CI run on the head                                                                      | `watch`   | No CI run exists on the head                                                    |
| `ci-pending`            | the run concluding                                                                        | `watch`   | A CI run on the head has not concluded                                          |
| `ci-failing`            | a fix and a passing run, through pr-watching-ci                                           | `watch`   | The required check concluded as a failure on the head                           |
| `check-failing`         | a passing run of the check                                                                | `stop`    | A check other than ci-success concluded without passing                         |
| `check-pending`         | the check concluding within the wait budget, then another read of the gate                | `settle`  | A check other than ci-success has not concluded                                 |
| `review-required`       | an approval, or `--admin` where the developer gives it                                    | `stop`    | The base branch requires an approval the pull request does not have             |
| `changes-requested`     | the reviewer's approval, a dismissal, or the developer's yes under `--admin`              | `ask`     | A reviewer asked for changes that no later approval has replaced                |
| `waiting-on`            | the named pull request merging or closing                                                 | `wait`    | The pull request declares another pull request that has not merged or closed    |

<!-- /generated -->

#### The Feedback That Holds a Merge

The `unanswered-feedback` hold counts every piece of feedback on the pull request that still waits
on a reply, whoever wrote it: an inline thread, a review's body and a conversation comment. A thread
that holds only the author's own opening message is named once, by the `unreplied-own-threads` hold.
An item waits on a reply unless one of these is true of it:

- **Answered**: the signed-in user or the pull request's author has the last word. A bare
  acknowledgment answers an item only where the signed-in user wrote it.
- **Owing no reply**: it is a bot notice or a bare acknowledgment.
- **Resolved by its reviewer**: the reviewer who opened the thread resolved it, which says its point
  is answered whatever its last message is. A thread the author or anyone else resolved still waits.
- **Dismissed**: it is a dismissed review, which no longer stands as feedback. A reply that mentions
  no one answers the latest standing message before it, never a dismissed review.

The `merge-feedback-gate` hook (PreToolUse, switched by `MERGE_FEEDBACK_GATE_MODE`) holds the same
requirement for a merge an agent session makes outside the gate, such as a member's squash into the
integration branch. It refuses a merge call while the gate's feedback holds stand, and also where it
cannot name the pull request or read its feedback, since a merge cannot be undone.

The `pending-notes` hold counts every comment in the signed-in user's own pending review on their
own pull request, whether the user typed it or a review skill created it. Neither the gate nor the
hook reads the review ledger, so the hold stands on what GitHub reports.

### The Wait on a Pending Check

A check other than `ci-success` can still be running after `ci-success` passes. The gate prints
`check-pending` with the step `settle`, and `pr-landing` runs
`pr-watching-ci:watch <number> --until-checks-concluded` before it reads the gate again. The command
ends when no check of the pull request is still running, or when the time budget
`CheckWaitBudgetMinutes` runs out. The gate prints a `check-failing` hold ahead of `check-pending`,
so a failed check stops `pr-landing` without a wait.

### The Merge Itself

On `ready`, `pr-merging` merges by squash with the expected head set to the head the gate printed
and no step between the gate and the call. A merge refused because the head moved reads the gate
once more and never merges unpinned. While the base's newest completed CI run is failing, the gate
holds every merge, so a session that lands one stream stops when another stream's squash commit
turned the base red.

## Following Up What a Pull Request Left

Following up what a merged pull request left open is (planned), and the diagram draws the flow as
planned:

<!-- generated: flow pr.follow -->

```mermaid
---
title: "Following up what a pull request left (planned)"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_pr_follow["pr-following-up"]
    pr_follow_inventory["leftovers.mts lists what the pull request left, each item with its origin (planned)"]
    pr_follow_any{{"Is anything left? (planned)<br/><i>script decides</i>"}}
    pr_leaf_nofollow("Nothing left: no follow-up opens (planned)")
    pr_follow_route{{"What kind of leftover? (planned)<br/><i>script decides</i>"}}
    pr_follow_test{{"Does the point hold against the code and the rules? (planned)<br/><i>skill decides</i>"}}
    pr_follow_mech{{"Is the fix mechanical? (planned)<br/><i>skill decides</i>"}}
    pr_ask_followfix("Approve each fix that is not mechanical (planned)")
    pr_follow_fix["A fresh branch from the updated base; forks fix only the files the leftovers name; verify (planned)"]
    pr_follow_answer[/"Reply on every thread of the original (planned)<br/><i>via the feedback pipeline</i>"/]
  end
  pr_e_followup(["Follow up what pull request N left (planned)"])
  ghost_review_answer["Replying, and the answered check"]
  ghost_pr_create["Creating a pull request"]
  pr_e_followup -.-> pr_follow_inventory
  pr_follow_inventory -.-> pr_follow_any
  pr_follow_any -.->|"no"| pr_leaf_nofollow
  pr_follow_any -.->|"yes"| pr_follow_route
  pr_follow_route -.->|"a note is dropped with a reply; a question is answered on its thread"| ghost_review_answer
  pr_follow_route -.->|"a nit, a fix or a blocking item"| pr_follow_test
  pr_follow_test -.->|"no: declined, with the mechanism"| ghost_review_answer
  pr_follow_test -.->|"yes"| pr_follow_mech
  pr_follow_mech -.->|"yes"| pr_follow_fix
  pr_follow_mech -.->|"no"| pr_ask_followfix
  pr_ask_followfix -.->|"approved"| pr_follow_fix
  pr_ask_followfix -.->|"declined"| ghost_review_answer
  pr_follow_fix -.->|"opens through pr-creating, with Follows #n"| ghost_pr_create
  pr_follow_answer -.-> ghost_review_answer
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class pr_e_followup entry
  class pr_follow_inventory,pr_follow_fix step
  class pr_follow_any,pr_follow_route,pr_follow_test,pr_follow_mech decision
  class pr_leaf_nofollow leaf
  class pr_ask_followfix ask
  class pr_follow_answer write
  class ghost_review_answer,ghost_pr_create ghost
  class pr_e_followup,pr_follow_inventory,pr_follow_any,pr_leaf_nofollow,pr_follow_route,pr_follow_test,pr_follow_mech,pr_ask_followfix,pr_follow_fix,pr_follow_answer planned
  style flow_pr_follow fill:#eff6ff,stroke:#93c5fd,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,13 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**:
  [Replying, and the answered check](feedback-path.md#a-one-off-reply-comment-or-edit),
  [Creating a pull request](skill-map.md#creating-a-pull-request)
- **Reached from**: [Managing and watching](skill-map.md#several-pull-requests),
  [Creating a pull request](skill-map.md#creating-a-pull-request)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Where the Pieces Live

The skills, the commands they run and the models behind the commands sit at these paths:

| Piece                      | Path                                                       |
| -------------------------- | ---------------------------------------------------------- |
| The watch skill            | `.claude/skills/pr-watching-ci/SKILL.md`                   |
| The merge skill            | `.claude/skills/pr-merging/SKILL.md`                       |
| The landing skill          | `.claude/skills/pr-landing/SKILL.md`                       |
| The `land` action's order  | `.claude/skills/pr-managing/references/landing.md`         |
| The watch command          | `tooling/agents/src/skills/pr-watching-ci/scripts/watch/`  |
| The gate command           | `tooling/agents/src/skills/pr-merging/scripts/merge-gate/` |
| The overlap command        | `tooling/agents/src/skills/pr-managing/scripts/overlap/`   |
| The base CI command        | `tooling/agents/src/skills/pr-managing/scripts/base-ci/`   |
| The gate and status models | `tooling/monorepo/src/model/github/pull-requests/`         |
| The landing configuration  | `tooling/monorepo/src/config/pull-requests/landing.mts`    |
