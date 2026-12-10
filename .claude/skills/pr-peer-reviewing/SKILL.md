---
name: pr-peer-reviewing
description: >-
  The peer mode of pr-reviewing, for a teammate's pull request in the larder repo: present the
  vetted findings as discussion, close with the selectable ask where no action was named, draft the
  severity-badged inline comments, and post them with the event the user named or chose, holding the
  review pending on a draft PR. pr-reviewing hands a pull request here after its review; invoked
  directly, as /pr-peer-reviewing, it is pr-reviewing with --peer. Use when the user asks for a peer
  review, or to review a teammate's PR the normal way. Not for the user's own PR by default, which
  is pr-self-reviewing, and not for answering feedback, which is pr-addressing.
argument-hint: '[targets] [options]'
---

# Peer-Review a Pull Request

The peer mode of `.claude/skills/pr-reviewing/SKILL.md`: what happens to a teammate's pull request
once the review has formed its findings. The user stays in the loop on what is theirs to decide,
which findings survive and what happens to them, and when they have named what to do, this skill
does it in that turn rather than asking again in different words.

Invoked directly, it is `pr-reviewing` with `--peer`: run that skill's Steps 0 to 4 with the mode
fixed, stopping before Step 4's _Handing off_, since the skill it hands to is this one, then
continue here. Handed a pull request by `pr-reviewing`, it starts here, with the findings, tables
and audit proposals that skill formed, and the intended action Step 0 resolved.

## Present the Findings as Discussion

Present the review as discussion, as Step 4 of `pr-reviewing` shapes it, before proposing any
comment: some findings exist to be discussed with the user rather than sent to the author. Say what
the pull request does _well_, since the user is calibrating trust in a teammate's work, not only
hunting defects.

Never present a report as it came back. The review's findings were vetted against the rules they
cite, and the framing decisions are this context's: the agents researched the pull request, they did
not decide what the user sees.

Ask which of Step 3.6's proposals to act on as a separate question from the new-comment selection.
They are different decisions: one adds words to the conversation, the other changes words already in
it. A deletion is asked by itself, showing what would be removed, never bundled into a blanket yes.

### Proposal Candidates Are Presented Apart From the Findings

Present the proposal candidates the agents reported apart from the findings, each with what it would
change and roughly how far it reaches, per the rule's _A Proposal Is Its Own Kind of Item_. A
candidate never posts on its own. Only where the user asks for an item to be framed as a proposal,
or asks for a suggested change that reaches well outside the diff to be put that way, add it to the
composed items as an item of `kind: "proposal"` with its `path`, an optional `line`, a `summary`, a
`body` and its `sources`, written into the composed items file before `submit-review` runs.

### The User's Pending Notes Are Presented as a Section of Their Own

The notes are the comments and the body of the user's own pending review that the review pipeline
did not write, which `pr-reviewing` has saved, classified, investigated and composed by the time the
review is presented. Present them in a section after the findings, listing each note with its kind
(ask, question or remark), its outcome (carried, merged, amended, answered or left out) and the
finding that carries it where one does.

Put each amended, answered or left-out note to the user as discussion rather than a yes-or-no
question: quote the note, state the evidence and what the investigation found, and recommend what to
do with it. Number those notes in the reply's text, and end the presentation on them, since the
selectable close takes its questions for the event and the comments and a dialog covers the text
above it. The user's answer settles each note, and the note is then deleted immediately before the
post with the `deletePullRequestReviewComment` mutation, by the call in section 4 of
`.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`. A note still waiting on an
answer stands, and holds the post, as _One Pending Review per Pull Request_ sets out.

## Close With the Selectable Ask Where No Action Was Named

Present the review in full first, then close with **one AskUserQuestion call**, shaped by
`review-submission.md`'s _The Selectable Close on a Draft With No Action Named_: the event question
first, its recommended option listed first and labelled `(Recommended)`, then the content questions,
`multiSelect: true`, each option one finding written as its badge, its `file:line` and a few words.
On a pull request the user authored that runs in peer mode, the event question offers only
`Comment only` and `Post nothing`. Any other question this skill closes with, a thread check on an
open pull request included, lists its recommended answer first with `(Recommended)` and the
findings' one-line reason. Where a note waits on the user's answer, put the close only once the note
questions the presentation ended on are answered, so the call's four questions stay the event and
the comments.

```text
header: "Comments"    multiSelect: true
"Which findings should post as comments? Answer Other with 'all' or 'none' to take every one or
 leave them all out; select one and add a note to have it redrafted first."
  - "🟠 use-session-recovery.ts:147"  — give-up timer trips on an OS clock step. Include
  - "🔵 larder.tsx:42"               — reads as a named constant. Include
```

The answers to the close decide what posts:

- The answered event question is the naming, and posting runs on it.
- A selected finding that comes back with a note is redrafted and shown before it posts;
  `Post nothing` discards the content selections.
- A comment question left unanswered, or answered with nothing that names a finding, leaves every
  finding in, per _A Review Posts Every Finding It Formed_ in
  `.rule-library/workflow/code-review.md`.

Never end with free text asking which findings to draft. Where an action **was** named, none of this
runs. Holding the comments in a pending review without submitting stays available through the
free-text **Other** choice every question offers.

## Draft the Comments

Draft the bodies for the selected findings, or for whatever the user asked to see, and show them
verbatim, each on the lines it will anchor to. Each is written to
`.rule-library/workflow/code-review/review-findings.md`'s _A Finding Is Grounded in the Code, Not in
the Citation_ and _How a Review Reads_, worded for its authority, and carries the badge for the rung
the user approved. Place each by `.rule-library/workflow/code-review.md`'s _A Finding Posts on Its
Line, Its File or the Review Body_: an inline comment per place, except a nit repeated at three or
more places, which takes one body entry listing the places and an inline comment at one or two of
them, and a link back to the first comment from each later one that shares its concept. Whenever
more than two comments post, draft the review body to the same section. A proposal the user asked
for opens with `[⚪ proposal]`, and its body follows the rule's snippet requirements and shows each
place it would change, with unchanged code elided.

Where the review has a direction-setting finding, the drafts follow the rule's _A Direction-Setting
Finding Leads the Review_:

- The review body opens on the finding, and lists the findings it would make moot and the ones that
  hold either way.
- Each moot comment ends in one line saying it is moot if the lead ask is adopted, which the tooling
  adds from the item's `relationToLead`, so the draft shown to the user carries that line without
  the session typing it into the composed file.
- A moot finding is still recommended for the post.

When an intended action was stated at invocation, restate it here with what it will do: the event,
and how many comments ride with it. If it was `approve` and a blocking finding or a fix finding that
counts toward the verdict exists, ask the user now, naming those findings, whether to approve
anyway, request changes instead, or post nothing, and submit nothing until they answer, per Step 0
of `pr-reviewing`.

## Record the Ownership Before Any Write but the Review

Drafting and presenting change nothing on the pull request, and the session asked for the review
posts it through `submit-review` whoever owns the pull request. Deleting the user's pending notes
once they are woven is part of that post. Immediately before any other write, such as a conversation
comment, a reply, an edit, a deletion or a thread resolve, run the attention check, which records
the ownership and prints the steps and obligations, and proceed:

```bash
yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID"
```

On the user's own pull request a submitted review posts over feedback still awaiting a reply, and
the report names each item the `submit-review` report lists under `unanswered`. A post that would
create a pending review there is refused over that feedback, as the next paragraph covers.

Where `submit-review` refuses the review because an item addressed to the user has no reply, run the
attention check, reply to each listed item and run the command again. Where a pending review of the
user's stands, a thread reply also waits on _Handle a Refusal_ in
`.claude/skills/pr-submitting-review/SKILL.md`.

## Post

Post through `.claude/skills/pr-submitting-review/SKILL.md`, never through the GitHub MCP review
tools (`pull_request_review_write`, `add_comment_to_pending_review`) or a hand-run `gh` call. Write
the composed items file that `pr-reviewing`'s Step 3.5a wrote (its `itemsFile`) as the
`--items-file`, with the findings the user left out removed from it, and the rules they were
selected against as the `--selection-file`, then run the command. A finding the user leaves out that
carried a note makes that note left out on the user's word, and the note is deleted.

The selection file is the `selection.json` that `pr-reviewing`'s Step 1a wrote in the checkout that
bundled the corpus, so the ledger records the rules the review loaded. Never write it again from
another checkout. Every review passes its selection file, and a review whose rules check was off
passes the `--none` file Step 1a wrote, which records zero loaded rules:

```bash
# A review that submits
yarn workspace @tooling/agents submit-review --pull-request <n> --mode peer --post submit --event <event> --items-file <scratchpad>/review-<n>/composed.json --selection-file <scratchpad>/review-<n>/selection.json
# A held review, which takes no --event (--post none takes none either)
yarn workspace @tooling/agents submit-review --pull-request <n> --mode peer --post pending --items-file <scratchpad>/review-<n>/composed.json --selection-file <scratchpad>/review-<n>/selection.json
```

Both `submit-review` forms pass `composed.json` after the findings the user left out are removed
from it. Where the composition has a lead, the file is `{ items, lead }`, and narrowing removes
entries from `items` alone and keeps `lead`. A review that formed no finding runs the same command
with an items file that carries no item: `submit-review` renders a body saying the review found
nothing to raise, and on an open pull request with no event named it submits the approval that
derives, unless the reviewer's own approval already stands, in which case nothing posts.

The command reconciles the ledger, creates or absorbs the pending review, attaches the stored body
as the review's body and submits, so none of those steps is made by hand. Its report names the
outcome and the event a submitted review carried; relay both. The reply that reports the post names
each finding the user confirmed leaving out, by `file:line` and claim, whether in `pr-reviewing`'s
leave-out question or in the comment question. The skill's own report then lists every note with its
kind, its outcome, the finding that carries it or why none does, and the path of the file the notes
were saved to.

### How the Post Runs by Pull Request State and Action

What the command is passed depends on whether the pull request is a draft and whether an action was
named:

- **Action named, pull request not a draft**: posting runs on that instruction alone, and the drafts
  need no separate yes. Pass the named event as `--event`, and `--post submit`.
- **Draft pull request**: Step 0's hold applies, so pass `--post pending` and no submitting event,
  whatever action was named. Report the review as held (its comment count and the event it will
  carry), and that it submits once the PR is marked ready for review. A later invocation finds it in
  Step 1d and absorbs it.
- **Stated action**: submit with that event in the same run. No second confirmation, no re-display
  of the bodies for approval: the instruction already covered them. Report what was submitted, to
  which PR, and where each comment landed, showing the drafts as a **record** of what went out
  rather than as a request.
- **Action confirmed for one PR**: it never carries to another.
- **No action stated**: the closing questions are what ask for one, and the event they return
  carries the same authority as an action named up front. Where the user holds the comments back
  instead, run the command with `--post pending` or `--post none`, so the review stays pending and
  submission waits for a separate explicit instruction.

### One Pending Review per Pull Request

**One pending review holds every approved comment.** The command absorbs a pending review the
pipeline wrote rather than creating a second, which GitHub rejects with a 422. One holding the
user's own notes is never absorbed, and the command refuses the run with `human-notes-pending` while
a note stands. The notes are the user's review of the pull request, so the session weaves each into
the review and deletes it immediately before the post, per `re-review-rounds.md`'s _Pending Notes on
Another Author's Pull Request_: it never leaves them untouched, and never waits for the user to ask.
One review per PR; never batch approvals across PRs into a single run.

Immediately before `submit-review` runs, read the pending review again, with the query in section 4
of `.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`, since a note can be added
while the review is presented:

- **A note found then goes through the same steps**: it is saved, classified and woven, and where
  its outcome is amended, answered or left out, it is put to the user as the notes section sets out.
- **A note still waiting on the user's answer holds the post**: the command does not run until the
  question is put and answered.
- **A `human-notes-pending` refusal is the same signal**: weave the standing notes by these steps
  and run the command again, never asking whether to delete them.

Where the command reports `ask`, `withheld` or `refused`, report that outcome and its reason as it
stands: never answer by dropping comments until a run succeeds, and never report a post as landed
when its outcome says otherwise. An unknown-outcome refusal is settled by checking the pull request
for the earlier post, as the command's refusal table sets out.

### Standalone Comments and Links Back

Post a standalone issue comment only when the user asks for one by name, and then through
`yarn workspace @tooling/agents pr-feedback comment --pull-request <n> --body-file <path>`.

A comment that links back to an earlier one in the same review names it by its `#discussion_r<id>`
URL, which resolves once the review is submitted.

### Maintenance Actions and Resolved Threads

Apply the approved maintenance actions from Step 3.6 in the same pass. Explicit edits of submitted
comments go through `pr-feedback edit`, and land before anything submits. Report each action as it
lands, and never fold a maintenance edit into the count of new comments.

On a re-review round, resolve each of the reviewing user's own threads that Step 3.6 scored applied,
in the same pass, with the reference's resolve call, and report them by count beside the comments.
Never resolve a thread another reviewer opened.

### Thread Replies

Every thread reply, a follow-up correcting a submitted comment as much as a finding extending a
thread, goes through `pr-feedback reply`. When a reply lands depends on whether it answers an item
that is still waiting on the user:

| The reply                                                                                                                              | When it lands                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Answers an unresolved item, addressed to the user, that has no reply, such as the author's reply or question on a thread of the user's | **Before** `submit-review` runs: while such an item has no reply, the command refuses any post on another author's pull request, and a pending post on the user's own |
| Any other reply                                                                                                                        | **After** the pending review submits, so where the user held the comments back or the pull request is a draft, the reply waits with the held review                   |

The other replies wait for the submit because GitHub creates a reply as a review of its own, so
while the round's pending review stands every thread reply is refused with "user_id can only have
one pending review per pull request". Report each reply as it lands.

### Posting on the User's Own Pull Request

On the user's own PR only `COMMENT` is submittable, not `APPROVE` or `REQUEST_CHANGES`, which return
a 422. Step 1c of `pr-reviewing` has already raised the restriction, so never attempt the call to
find out, and never silently substitute `COMMENT` for what was asked.
