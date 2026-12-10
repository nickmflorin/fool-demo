---
name: pr-self-reviewing
description: >-
  The self mode of pr-reviewing, for the user's own pull request in the larder repo, or one they
  named a takeover of with --takeover: post the review's findings at once as one inline comment
  review, then answer them through pr-addressing --self, which fixes or declines each, pushes and
  replies on every thread, resolving the fixed ones. --no-comment presents a fix list instead of
  posting, --no-address stops after posting, --verify runs local-verifying before the push and
  --no-verify skips it, and the check config's setting decides otherwise. pr-reviewing hands a pull
  request here after its review; invoked directly, as /pr-self-reviewing, it is pr-reviewing with
  --self. Use when the user says "self review", "review my PR and fix it", or reviews their own PR.
  It refuses a pull request another author opened, even where the request says "self review", and
  hands it to pr-peer-reviewing unless the takeover is named.
argument-hint:
  '[targets] [--takeover [n]] [--no-comment] [--no-address] [--verify | --no-verify] [options]'
---

# Self-Review a Pull Request

The self mode of `.claude/skills/pr-reviewing/SKILL.md`: what happens to the user's own pull request
once the review has formed its findings. Nobody else has looked at it yet, so the review is the same
exhaustive pass a teammate's gets, and what follows it is automated: the findings post as inline
comments other reviewers can read, the same session answers them, and the branch is pushed with
every thread replied to. This session owns the pull request for the whole pass: it posts the review
and answers it.

```text
findings from pr-reviewing
  ├── post one COMMENT review, inline-first                   unless --no-comment
  └── pr-addressing --self                                    unless --no-address
        fix or decline each self-review thread
        local-verifying                                        per --verify, --no-verify or the setting
        push, correct the body, reply on every thread, resolve the fixed ones
```

Invoked directly, it is `pr-reviewing` with `--self`: compare authorship first, as the next section
sets out, then run that skill's Steps 0 to 4 with the mode fixed, stopping before Step 4's _Handing
off_, since the skill it hands to is this one, then continue here. Handed a pull request by
`pr-reviewing`, it starts here, with the findings, tables and audit proposals that skill formed, and
the flags Step 0 resolved.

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

## Another Author's Pull Request Without a Named Takeover

On a direct invocation, compare the pull request's author, from Step 0's `get` call, with the
viewer, from `mcp__github__get_me`, at Step 0 and before the mode is fixed. Where they differ and
the request names no takeover for that pull request, self mode does not run, however the skill was
reached and whatever the request called the review, and `pr-reviewing` runs in peer mode. A takeover
names its pull request: `--takeover <n>` names pull request n, words that name the pull request
count too ("I took 1427 over"), and a number directly after `--takeover` is always its argument. A
`--takeover` with no number directly after it covers the single target another author opened, with
the developer asked which target it covers where more than one is another author's.

- **Say that the pull request is another author's, and name them.**
- **Hand the pull request to peer mode**, as Step 1c of `pr-reviewing` sets out, with the findings
  already formed where there are any.
- **Never post in self mode and never invoke `pr-addressing --self`** on it. That pass fixes the
  findings and pushes to the author's branch, which no session does without the developer's explicit
  permission.

The words "self review" are not that permission. A takeover is named per pull request and is never
carried over from another one.

## This Session Owns the Pull Request

The session asked for the self-review owns the pull request's work end to end: the review, every
change a Step 3.6 proposal approves, the resolve of a thread Step 3.6 scored applied, and the
addressing pass. Run the attention check once after presenting the fix list, which records the
ownership and prints the steps the pull request's state calls for:

```bash
yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID"
```

A change to the branch goes through a `pr-writer` this session launches, where this session is not
the occupant of the branch's worktree. Where it is the occupant, it makes the change itself. Never
enter the branch's worktree during the review itself. A session already in it that has changed
nothing on the branch is moved out by Step 1c of `pr-reviewing`.

## Present the Fix List

Show the user the findings first, as Step 4 of `pr-reviewing` shapes them, ordered by severity as a
fix list, after a direction-setting finding where the review has one. Preference findings appear on
the ordinary ladder, labeled with what grounds them but not hedged, since the hedging exists for a
colleague's pull request. Then continue without a gate: the invocation is the instruction for what
follows, and the flags are how the user narrows it.

Step 3.6's proposals are the exception. They change comments already on the pull request, so put
them to the user in one AskUserQuestion call before posting, a deletion asked by itself, and apply
only what comes back approved.

### A Self-Review That Does Not Address

A self-review does not address where `--no-address` was given or where the user's request said not
to address, fix or change anything, so this session changes nothing on the pull request. No Step 3.6
question is put in such a run. Nothing already submitted on GitHub changes, the user's own submitted
comments included, and the report lists each proposal for the user to act on later, per _The
Author's Submitted Comments in a Self-Review That Does Not Address_ in
`.rule-library/workflow/code-review/re-review-rounds.md`.

### The User's Own Pending Notes

The user's own pending notes are not among those proposals and are never asked about. What happens
to them depends on whether the run addresses:

- **A self-review that addresses** saves, addresses and clears them before posting, by steps 1 to 4
  of _The Developer's Pending Notes Are Feedback in Self Mode_ in
  `.rule-library/workflow/code-review/re-review-rounds.md`: a note to fix joins the fix list, and a
  note only the user can settle goes to `--requested-file` verbatim, with its question.
- **A self-review that does not address** weaves them into the review, by _A Self-Review That Does
  Not Address_ in the same rule, as `pr-reviewing` already read, investigated and composed them:
  every note posts as a carried, merged, amended, answered or doubted item, and each is deleted on
  its own immediately before `submit-review` runs, with the emptied pending review discarded after.
  No deletion needs approval, and under `--no-comment` nothing is deleted.

## Post the Review

Unless `--no-comment` holds it, post one review with event `COMMENT` through
`.claude/skills/pr-submitting-review/SKILL.md`, never through the GitHub MCP review tools
(`pull_request_review_write`, `add_comment_to_pending_review`) or a hand-run `gh` call. Take the
composed items file that `pr-reviewing`'s Step 3.5a wrote (its `itemsFile`) as the `--items-file`,
and the rules the findings were selected against as the `--selection-file`, and run the command,
which creates the review at the right head, adds each comment and submits it with the stored body.
Where the composition reported `needsDecision` items, put each to the developer before posting,
apply the answer by editing the correctness part file (drop the finding or set its evidence), and
run `compose-review` again, so the items file that posts carries the answer. The edit keeps each
remaining draft's kind, anchor and sources as the `feedback-triager` returned them, because the
rerun proves every correctness draft against the triager's return and refuses one it cannot match. A
note the developer asks to add goes to `--requested-file`, never into the correctness part file.

The selection file is the `selection.json` that `pr-reviewing`'s Step 1a wrote in the checkout that
bundled the corpus, so the ledger records the rules the review loaded. Never write it again from
another checkout. Every review passes its selection file, and a review whose rules check was off
passes the `--none` file Step 1a wrote, which records zero loaded rules:

```bash
# A review that submits
yarn workspace @tooling/agents submit-review --pull-request <n> --mode self --post submit --event COMMENT --items-file <scratchpad>/review-<n>/composed.json --selection-file <scratchpad>/review-<n>/selection.json
# A review that stays pending, which takes no --event
yarn workspace @tooling/agents submit-review --pull-request <n> --mode self --post pending --items-file <scratchpad>/review-<n>/composed.json --selection-file <scratchpad>/review-<n>/selection.json
```

The rule's _Reviewing Your Own Pull Request_ makes posting the default here. On a draft, read the
author from Step 0's `get` call: on a draft the user authored, the comment review submits through
the first `submit-review` form, with `--post submit` passed because a draft's default is pending. On
a draft taken over from another author, run the second form instead, so the review stays pending,
per Step 0's hold, and the report names it, with the replies of `pr-addressing --self` waiting on
it.

- **Every finding about code is an inline comment**, per _A Finding Posts on Its Line, Its File or
  the Review Body_ in `.rule-library/workflow/code-review.md`, drafted to _A Finding Is Grounded in
  the Code, Not in the Citation_ and _How a Review Reads_ in
  `.rule-library/workflow/code-review/review-findings.md`, with the badge for its rung.
- **A self-review posts no proposal**, per the rule's _A Proposal Is Its Own Kind of Item_. A larger
  rethink the agents report as a proposal candidate goes to the user as discussion, never as a
  posted item.
- **The body carries what no line can**: the themes, a nit repeated at three or more places, listed
  once, and the closing considered table, per _The Body Reports Findings, Not Process_.
- **A review that formed no finding posts too**, through the same command with an items file that
  carries no item, and `submit-review` renders a body saying the review found nothing to raise.
  `pr-addressing --self` then has no thread to answer.
- **A pending review of the pipeline's already standing** is absorbed by the command rather than
  duplicated, and a refusal or an unknown outcome is handled as `pr-peer-reviewing`'s _Post_ section
  says. A report of `own-notes-stand` means the user's notes still stand: clear them as _Present the
  Fix List_ says, by addressing them or, in a self-review that does not address, by weaving and
  deleting them, and run the command again. Such a run never stops or asks over the notes.
- **Unanswered feedback never stops a self-review that does not address.** The command posts over it
  on the user's own pull request, and the report lists the items its `unanswered` field names.
- **No fix is pushed before the review posts**, so its anchors hold at the pinned head. A fix
  committed while the readers ran, per _Fix While the Readers Report_, waits in its writer until the
  post lands.
- **The review posts every finding, the ones already fixed included.** Each fixed thread's reply
  names the commit that fixed it, once the push lands.

### Fix While the Readers Report

Where the run addresses, the fixing starts before the review posts. As each reader's report arrives,
`pr-reviewing`'s Step 3 vets it, and each finding that survives goes at once to the pull request's
writer: the one `pr-writer` agent, launched with worktree isolation, that owns the branch's changes
for this run.

- **The writer commits each fix and pushes nothing** until this skill tells it the review has
  posted. Every reader reads at the pinned head through git objects, so a commit made while the
  review runs changes nothing a reader sees.
- **A finding that arrives while the writer works queues for that writer**, so only one writer ever
  works on the pull request at a time.
- **A fix never starts mid-read.** The unit is a reader's whole report, never a partial one.
- **Once the review posts, the writer pushes**, and `pr-addressing --self` takes the remaining
  findings and posts every reply, the fixed threads' included, in one batch.
- **Fixing during the review never runs** under `--no-address`, under `--no-comment`, or on a pull
  request another author opened (a named takeover included). Each of those runs fixes nothing before
  the post, as the rest of this skill sets out.

The reply that reports the post names each finding the user confirmed leaving out in
`pr-reviewing`'s leave-out question, and beside them each that posted flagged, by `file:line` and
claim, and posts each finding already raised by another reviewer as a reply on their thread after
the review submits.

On a re-review round, resolve each of the user's own threads that Step 3.6 scored applied, in the
same pass. Record the submitted review's id from the command's report: it is how
`pr-addressing --self` tells this review's threads from everyone else's.

Under `--no-comment`, nothing posts. The fix list stands as the output, and comments are offered
rather than assumed, as a peer review's would be.

## Answer the Items a Refusal Lists

On a taken-over pull request, which another author opened, `submit-review` still refuses while an
item addressed to the user has no reply. This session answers each item the refusal listed through
`pr-feedback`, then runs the `submit-review` command again with the same composed items file and
selection file, ahead of the addressing pass. Where a pending review of the user's stands there, a
thread reply waits on _Handle a Refusal_ in `.claude/skills/pr-submitting-review/SKILL.md`.

## Address the Findings

This session addresses the findings itself. Unless `--no-address` stops here, invoke `pr-addressing`
through the Skill tool with `--self`, the pull request, the review id this skill recorded,
`--takeover <n>` where Step 0 resolved a takeover for that pull request, and whichever of `--verify`
and `--no-verify` Step 0 resolved. Its _Self Mode_ section takes it from there: the dispositions
without the gate, the fixes, the verification where `--verify` or the `addressing-feedback` setting
of the check config asks for it and `--no-verify` does not, the push, the body update, one reply per
thread and the resolving of the fixed ones.

Under `--no-comment`, the findings have no threads, so `pr-addressing --self` is handed the fix list
instead, and fixes and pushes without replies, verifying on the same terms.

## Report

Close on one report per pull request: the review posted, with its comment count and link, or the fix
list held; each finding fixed, with its commit, or declined, with its reason; the verification
verdict, or that `--no-verify` or the setting skipped the run, and a verification run is the
developer's to ask for (or, where the setting is `ask`, the developer's answer to the question put
to them); whether the body changed; every pending note of the user's, with what was done or its
answer (in a self-review that does not address, its outcome and the item that carries it), and where
its saved text is; in a self-review that does not address, every submitted comment of the user's the
review read as direction, with what the review found, and, where `--no-address` or the user's words
held the proposals back, each Step 3.6 proposal left for the user to act on; and each item left
open, with why. Where another reviewer's feedback was seen and left for later, name it. The report
names each item the `submit-review` report listed under `unanswered` that the addressing pass did
not answer.
