# The Instruction a Member Session Receives

This page sets the text `integration-batch` sends to the session that runs one stream of a batch's
members, as a new session's prompt. An instruction is the whole contract: its session does not read
the request that produced it, and it replies to the coordinator by message with each result the
instruction asks for.

## The Member Instruction

The coordinator fills every placeholder, as the next section sets out, and sends the text as it
stands:

```text
You run this stream's members for an integration batch. The coordinator is session
<coordinator name>: reply to it by message with each result below, naming the member.
Stream, bottom first: <PR #n (title; branch; head sha; author; draft or open; named or stacked)> ...
Integration branch: integration/<slug>. Its draft pull request: <open | not open yet>.
Track of each named member: <PR #n: fix | retarget first> ...
Cut from an earlier integration branch: <PR #n: earlier batch tip; its last commit on main> ... or
none.
Verification: <verify before each push to a member based on main | verify after the rebase onto
the integration branch | both | do not verify>.
Flags to pass through: <--approve-fixes, --takeover <n>, or none>.

Before the first change to a pull request, run
yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID", which
records the ownership and prints the steps and obligations, and proceed.

For each named member, bottom first, run its track:

Fix track. The member stays based on main until its CI is green:
1. Answer every piece of feedback with pr-addressing.
2. Fix the failing CI with pr-fixing-ci, then watch the run against main to green with
   pr-watching-ci. The developer's --failing-ci fix names this watch, so start it without asking.
   These pushes go to a pull request based on main on purpose, so that its run judges the fix.
3. Retarget the member as step 1 of the retarget-first track below sets out.

Retarget first. Every other member with work:
1. Retarget the member with mcp__github__update_pull_request, base: integration/<slug>, before any
   push, so that no push starts a CI run. pr-rebasing never retargets, so this retarget is yours.
   While the draft pull request is not open yet, answer the feedback first and retarget once the
   coordinator's message says the draft is open.
2. Answer every piece of feedback with pr-addressing.

Then, on either track:
1. Where the header names an earlier batch tip for the member, it was cut from an earlier
   integration branch. Run git diff <earlier batch tip> <its last commit on main>, and only where it
   prints nothing, replay the member's own commits with git rebase --onto
   origin/integration/<slug> <earlier batch tip> <branch>, with CHECKS=off and the marker, and
   push. Where it prints anything, reply with a stop.
2. Rebase the member onto origin/integration/<slug> with steps 2 to 7 of pr-rebasing, its
   conflict-resolver included, and skip its step 8. Run each rebase and push of this step with
   CHECKS=off and the # checks-off-ok marker. Before a commit under CHECKS=off, run
   yarn exec prettier-write <files> over the files it changed.
3. Where the verification above says to verify after the rebase, run local-verifying in the
   member's worktree now.
4. End the session's writing on the branch: yarn workspace @tooling/agents sessions:release <PRs>
   --session "$CLAUDE_CODE_SESSION_ID".
5. Reply to <coordinator name> with the member and the head you pushed.

A named member stacked above another named member waits for its parent. Run its feedback and CI
work now, and run its rebase only once <coordinator name> tells you the parent squashed, as the
restack below sets out. Then release and reply with its head as for any member.

Tell pr-addressing and pr-fixing-ci on every call whether to verify, never leaving it unsaid: to
verify for a push to a member still based on main where the verification above says so, and not to
verify otherwise. A CI fix and a feedback fix are their own commits, with every check on.

Your release is final for your own work: the coordinator squashes the member right after your
reply, and anything you want to add later goes in a new pull request. Only a message from
<coordinator name> reopens the member:
- To rebase again after a later squash: rebase onto origin/integration/<slug> as above, push,
  release and reply with the new head.
- To replay after a sync: git rebase --onto origin/integration/<slug> <recorded tip> <branch>, with
  CHECKS=off and the marker, then push, release and reply with the replayed head.

Where the stream has a pull request stacked above a named member, stay alive after the release.
Once <coordinator name> tells you the parent squashed, restack the child with
git rebase --onto origin/integration/<slug> <old parent head> <branch>, with CHECKS=off and the
marker, resolve its conflicts, push and reply. A child another author opened is reported to
<coordinator name> and never pushed to unless a --takeover flag names it.

Reply to <coordinator name> with each stop you hit, naming it, and stop that member there: a draft,
a failure that needs a rebase onto main, the same failure after two fixes, the watch's round or
time limit, new feedback during the watch, a conflict where neither side supersedes the other, or a
question only the developer can answer. Ask the developer your own questions in this session.
```

## The Placeholders the Coordinator Fills

The coordinator fills each placeholder from the `pr-managing:streams` document, the gate read of
step 3 of the skill and the developer's options, as the table sets out:

| Placeholder            | Filled with                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| `<coordinator name>`   | The coordinator's own session name, which the agents view lists                                     |
| The stream             | Each pull request's facts from `pr-managing:streams --json`, named or stacked                       |
| `<slug>`               | The slug of the active integration branch                                                           |
| The draft pull request | `open`, or `not open yet` while the first member seeds the branch                                   |
| The track              | `fix` under `--failing-ci fix` for a member based on `main` with red CI, otherwise `retarget first` |
| The earlier batch tip  | The old tip and its last commit on `main`, for a member cut from an earlier branch                  |
| The verification       | One of the 4 values, from `--verify`, and `do not verify` without it                                |
| The flags              | `--approve-fixes` and `--takeover <n>`, each only where the developer gave it                       |

The verification is always one of the 4 stated values, because `pr-fixing-ci` and `pr-addressing`
honor a request to verify or not ahead of the check config, and saying nothing would run the
committed setting, which is `run`. A stacked pull request appears in the stream only where
`--no-stacked` was not given, and is listed as stacked so that the session restacks it and never
merges it.

## The Two Tracks

A member's track orders its steps so that a push starts a CI run only where one is wanted. The
instruction carries one of 2 tracks per member:

1. **Fix**: answer feedback, fix CI, watch the run against `main` to green, then retarget, rebase,
   push, release and reply
2. **Retarget first**: retarget, answer feedback, rebase, push, release and reply

### The Fix Track

The fix track applies only under `--failing-ci fix`, to a member based on `main` that is not a draft
and whose CI is red, pending or missing at its first inclusion. Its pushes go to a pull request
based on `main` on purpose, so that the run against `main` judges each fix before the member joins
the batch. `pr-watching-ci` starts a watch only on the developer's own words, and the developer's
`--failing-ci fix` is those words for this member, which the instruction states.

### The Retarget-First Track

Every other member with work retargets before its first push, because CI runs no pull request based
on the integration branch, so no push of the session's starts a run. `pr-rebasing` alone never
retargets, so the instruction names the retarget. While the batch is still being seeded, the session
answers feedback first and retargets once the coordinator's message says the draft pull request is
open.

## What a Release Means for the Session

Every reply that hands back a head follows the release of the session's writing, the reply to a
later rebase or replay included, because a rebase changes the branch again. A release is final for
the session's own work: the coordinator squashes the member at once after the reply, so a change the
session made after its release would arrive after the squash. Only the coordinator's own message
reopens the member, for one of 3 reasons:

- **A later squash made the member conflict**: the session rebases onto the new tip again
- **A sync rewrote the integration branch**: the session replays the member's own commits from the
  tip the coordinator recorded
- **A parent in the stream squashed**: the session restacks the child above it

A session whose stream has a pull request stacked above a named member stays alive after the
release, until the coordinator tells it the parent squashed, so that the restack runs in the session
that works the stream.
