# A Head or a Base That Moves Under a Running Review

One review reads one pinned head against one pinned base, and either can move before the review
posts. A pull request beneath it in a stack is pushed, rebased or merged, which moves its base. Its
author or another session pushes to it or rebases it, which moves its head.

This page sets when the session that runs a review checks for a move, what the check returns, and
what the review does with each verdict. It reaches a review that has not posted. Once a review has
posted, a later head is the next round's, which Step 1d detects.

## When the Check Runs

The session that runs the review runs the check at four points:

1. Each time a reader's notification arrives while another reader is still running
2. Once every reader has reported, before Step 3 merges the reports
3. Before Step 4 presents the review, a check that serves the hand-off as well, and again before a
   post that waited on the developer's answer
4. When a message says the pull request's head or base moved

Read the pull request's base branch again where a pull request beneath it may have merged, since
GitHub then moves the base to the branch beneath. Fetch the head into a ref beside the pinned one,
print it, and run the check with the three pinned shas of Step 1a (the head, the merge base and the
base branch's tip) and the reader counts of Step 1b:

```bash
git fetch origin +pull/<n>/head:refs/review/<n>-now <base>
git rev-parse refs/review/<n>-now
yarn workspace @tooling/agents pr-reviewing:base-change --pinned-head <head_sha> --pinned-base <base_sha> --pinned-base-tip <base_tip_sha> --head <current_head_sha> --base origin/<base> --files <scratchpad>/review-<n>/files.txt --launched <readers launched> --reported <readers reported>
```

The check prints the verdict, the facts that decided it, the files of the delta, the files whose
anchors move, and the git range a delta round reads. The session follows the verdict and never picks
a response itself.

## The Verdicts of the Check

A verdict names what the review does next. `finish-then-repoint` and `stop-and-repoint` are the two
responses to a head that moved under readers already launched:

| Verdict               | What moved                                         | What the review does                                               |
| --------------------- | -------------------------------------------------- | ------------------------------------------------------------------ |
| `unchanged`           | Nothing                                            | Goes on                                                            |
| `continue-pinned`     | The base alone                                     | Goes on as pinned, and posts as pinned                             |
| `restart`             | The head, before any reader launched               | Pins again and runs Step 1a again from its start                   |
| `finish-then-repoint` | The head, with readers launched                    | Finishes as pinned, then moves to the new head and reads the delta |
| `stop-and-repoint`    | The head, with readers launched and little to lose | Stops the unreported readers, moves to the new head, and goes on   |

Under `continue-pinned` the pull request's own diff is untouched and the pinned head is still its
head, so nothing is repointed. The check lists the reviewed files the base's change also touches,
and Step 4's opening line names them, since a later restack will change those files under the
review's comments.

### The Rule That Chooses a Verdict

The check reads five facts and takes the first row that fits, so the same facts always give the same
verdict:

| Order | The facts                                                                        | Verdict               |
| ----- | -------------------------------------------------------------------------------- | --------------------- |
| 1     | The head, the merge base and the base branch's tip are the pinned ones           | `unchanged`           |
| 2     | The head is the pinned one                                                       | `continue-pinned`     |
| 3     | No reader has launched                                                           | `restart`             |
| 4     | The history was rewritten and no interdiff can be formed                         | `stop-and-repoint`    |
| 5     | The delta is empty                                                               | `finish-then-repoint` |
| 6     | No reader has reported, and at least half of the reviewed files are in the delta | `stop-and-repoint`    |
| 7     | Anything else                                                                    | `finish-then-repoint` |

The facts are these:

- **Whether the history was rewritten**: the pinned head is no longer an ancestor of the head
- **The delta**: the files whose patch the readers have not read in its current form. Where the
  pinned head is still an ancestor, the delta is the files the commits since it change. Where the
  history was rewritten, it is the files the interdiff of Step 1a names, and it is empty after a
  rebase alone.
- **How far the review has got**: how many readers have launched, and how many have reported
- **The share of the review the delta reaches**: the reviewed files in the delta, over the reviewed
  files
- **The share that stops a review**: `ReviewBaseChangeRestartShare` in
  `tooling/monorepo/src/config/review-base-change.mts`

Stopping discards the reading in flight, so the rule stops a review only where no reader has
reported and at least that share of what the readers hold is already out of date, or where nothing
ties the old head to the new one. Everywhere else the reading in flight is still about code the pull
request holds, so the review finishes it and reads only the delta afterwards.

## Finish, Then Repoint

The review finishes as though the new commits did not exist: every reader reports, and Step 3 runs
through the coverage check, the merge and the vetting with the pinned head and base in every
command. It then runs _Reconcile a Moved Head Before the Presentation_ in Step 4 of
[SKILL.md](../SKILL.md), the one procedure that carries a finished review to the new head. Two
things that procedure takes from this page are set out here: how an anchor moves, and the round its
delta readers are launched as.

An anchor moves this way. For each finding anchored in a file the verdict lists under `remap`, read
`git diff -U0 <pinned_head> <new_head> -- <path>`, and move its line as that diff says:

- A line outside every changed hunk shifts by the hunks above it.
- A line inside a changed hunk is read at the new head: the finding moves to the line that now holds
  the code it names, or is dropped where that code is gone.
- A finding in any other file keeps its line.

The delta round's readers are launched with a `Round:` line that reads
`follow-up since <pinned_head>` where the pinned head is still an ancestor of the new head, and
`rewritten since <pinned_head>` otherwise.

## Stop and Repoint

The review keeps what has been found, moves to the new head, and goes on from there:

1. **Stop the readers that have not reported**, and keep every report that has arrived.
2. **Pin the new head**, and run Step 1a again in full at it.
3. **Launch the readers again.** A reader that was stopped reads the new head's whole range. A
   reader whose report was kept reads the verdict's range alone, or the whole range where the check
   could form no interdiff.
4. **Move the kept findings' anchors**, as _Finish, Then Repoint_ sets out for the files the verdict
   lists under `remap`. Where the check could form no interdiff, read the code each kept finding
   names at the new head, and keep or drop the finding on what is there.
5. **Go on from Step 3**, naming the relaunched readers to the coverage check.

## The Check Under the Review Plan

Reviews of several pull requests, and a review whose readers outnumber the subagent cap, run under
the plan `pr-managing:review-plan` prints. The plan sets the shape the reviews run in, the queue of
what waits for a slot, and the passes of a large review, and the check fits into each.

### The Shape and Who Runs the Check

The plan picks one of three shapes for several reviews, and who runs the check follows who runs the
review:

| Shape      | One review runs as                               | Who runs the check                                   | What a stopped reader's slot does                  |
| ---------- | ------------------------------------------------ | ---------------------------------------------------- | -------------------------------------------------- |
| `sessions` | A background review session                      | The review session                                   | Nothing: the session has its own subagent cap      |
| `agents`   | One review agent, launching its own readers      | The review agent, which reports each verdict it took | Stays reserved for that review's relaunch          |
| `pool`     | Its readers, launched by the dispatching session | The dispatching session, once per pull request       | Goes to that review's relaunch, ahead of the queue |

One pull request reviewed alone runs under the shape `single`, where the review's own session runs
the check.

### The Queue

What the cap cannot hold at once waits in the plan's queue, in the order the pull requests were
given:

- **Under `sessions` and `agents`, whole reviews wait**, listed under `waiting, in order`, and the
  first that fits starts as a running review finishes.
- **Under `pool`, readers wait**, listed under `readers waiting, in order`, and the first starts as
  each running reader reports.

A reader's notification is one of the points the check runs at, so under `pool` the session runs the
check for that reader's pull request before it launches the next waiting reader. The readers a
verdict relaunches start before any waiting reader of a review that has not started, since their
review already holds reading the queue would otherwise leave stranded.

### The Passes of a Large Review

A review whose readers outnumber the cap runs in the passes the plan's `passes:` line lists: the
readers in plan order, cut into groups the size of the cap, the lead and as many slice readers as
fit in the first. Under `pool` the passes are cut from the whole run's readers, so a review can
launch nothing in a pass.

- **The check runs on each notification of every pass**, as it does for any reader, and counts the
  readers of the later passes that have not launched as not launched.
- **A head that moves before a later pass launches** is judged on the readers launched so far.
- **The review is merged once, after its last pass**, so the check before Step 3 runs only once
  every reader of every pass has reported.
