---
description:
  "A re-review audits the comments already left, reviews the delta since the last reviewed head and
  scores the earlier feedback, never raises a finding another reviewer raised, and leaves a thread
  to the reviewer who opened it to resolve; the developer's pending notes are saved and handled
  unasked, addressed as feedback in a self-review that addresses and woven into the review otherwise"
paths:
  - '.claude/skills/pr-addressing/**'
  - '.claude/skills/pr-reviewing/**'
  - '.claude/skills/pr-peer-reviewing/**'
  - '.claude/skills/pr-self-reviewing/**'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/code-review.md -->

# Re-Review Rounds

This rule sets what a review of a pull request the reviewer already reviewed does with what is
already there: the comments already left, the delta the round reviews, the developer's pending
notes, another reviewer's finding, and who resolves a thread. It binds the session that posts, which
`.claude/skills/pr-reviewing/SKILL.md` names it for, and the addressing pass of
`.claude/skills/pr-addressing/SKILL.md`. `.rule-library/workflow/code-review/review-findings.md`
holds what a finding carries and how a review reads, and
`.rule-library/workflow/code-review/review-submission.md` holds what a round submits.

## Comments Already Left Are Maintained, Not Accumulated

Re-reviewing a pull request includes auditing the reviewer's own earlier comments and proposing what
to do about each. Audit **after** forming the current review, never before, because reading last
time's comments first anchors this review to them. Each is judged against the bar the new findings
just passed:

| What the comment now is                                                | Proposal                                     |
| ---------------------------------------------------------------------- | -------------------------------------------- |
| **Outdated**: its anchor line is gone                                  | Delete, or re-anchor to where the code moved |
| **Addressed**: the code it asked for changed in a later commit         | Delete if pending; resolve if submitted      |
| **Wrong**: it fails the reachable-harm bar, or refutation kills it     | Delete if pending; correct it if submitted   |
| **Over-stated**: a preference-only finding phrased as a requirement    | Reword to the ceiling its authority allows   |
| **Duplicated**: this round produced the same finding                   | Fold into one that keeps every point of both |
| **Under-written**: correct, but thin, unclear, or not standing alone   | Propose a clearer, self-contained rewrite    |
| **Absorbed**: its substance belongs in a comment this round is writing | Weave it in; propose deleting the original   |
| **Still correct and still reachable**                                  | Leave it alone, and say so                   |

An audit that proposes an edit to everything it looks at is churning. Report what was inspected and
what was left alone beside the proposals.

A pending comment and a submitted one are maintained differently:

- A **pending** comment has never been seen, so editing or dropping one is a draft change.
- A **submitted** comment is a turn in a conversation the author may have read, replied to or acted
  on: correct it with a follow-up rather than by rewriting what they saw, and edit or delete one
  only on an explicit choice made with that difference stated.
- A comment that is correct but thin, unclear, or leaning on context it does not carry is proposed
  for a clearer rewrite. One whose substance belongs inside a comment the current round is writing
  may be woven in, with the original's deletion proposed alongside.
- A deletion is always its own question, shown with exactly what would be removed, never part of a
  blanket yes. A comment that is wrong or confusing is never deleted on initiative: it is presented
  with its options (delete, refine, correct with a follow-up, leave) and the reviewer chooses.
- A deletion is asked as its own question with two exceptions, where a session deletes without a
  question:
  - The developer's pending notes: in a self-review that addresses once they are addressed, per _The
    Developer's Pending Notes Are Feedback in Self Mode_ below, and in a self-review that does not
    address and on another author's pull request immediately before the review posts, per _A
    Self-Review That Does Not Address_ and _Pending Notes on Another Author's Pull Request_ below.
  - A duplicate of the session account's own write, removed through `repair-duplicates`, or by
    `submit-review` after its own post, per `.rule-library/workflow/duplicate-posts.md`.

## A Re-Review Round Reviews the Delta and Scores the Last One

A pull request the reviewer already reviewed gets a **re-review round**, not a second first read:

- The new findings come from the delta, the commits landed since the head the reviewer's last
  submitted review covered.
- The round scores the earlier feedback, the reviewer's and other reviewers' alike, as **applied**,
  **partial** or **open** against the delta (the scoring table that follows). A resolved checkbox is
  not the score: a thread resolved with no code change scores open and is flagged
  resolved-without-change.
- An applied finding is never re-raised, and an open one is not re-argued in a fresh comment; the
  thread that already holds the argument is where a reminder belongs.

A finding this round raises about code an earlier comment already addresses is a **reply on that
comment's thread**, never a new comment beside it, whichever round left the earlier one and however
it scored.

```text
Correct: round 2 has more to say about the cursor round 1 flagged, so it says it on that thread.
  ↳ reply on "[🔴 blocking] `cursor` is read before the null check": "The null check moved, but
    the second read on line 94 still runs first."

Disallowed: the same point as a fresh comment on the same lines, a second thread for one finding.
  [🔴 blocking] `access.service.ts:94` — `cursor` is still read before the null check.
```

Round detection reads review metadata only (which reviews exist, what head each covered, whether a
pending review stands), never comment bodies, which wait for the audit. Two sets of bodies are the
exception, read when the review starts:

- The developer's pending notes on another author's pull request, and in a self-review that does not
  address, per _Pending Notes on Another Author's Pull Request_ and _A Self-Review That Does Not
  Address_ below.
- In a self-review that does not address, the comments the author already submitted on their own
  pull request, per _The Author's Submitted Comments in a Self-Review That Does Not Address_ below.

A rewritten history is read through the interdiff. Where a rebase, a squash or any force-push leaves
the last reviewed head outside the current head's history:

- **A rebase alone starts no review round.** Where no file's patch changed, nothing is reviewed.
- **Otherwise the delta is the interdiff of the files whose patches changed**, and the round reviews
  and scores against it as it does any other delta.

Each earlier finding scores on what the delta did to the code it flagged:

| The delta since that round…                               | Scored  |
| --------------------------------------------------------- | ------- |
| Changes the flagged code as the finding asked             | applied |
| Changes some of its sites, or in a weaker form than asked | partial |
| Leaves the flagged code untouched                         | open    |

One finding reaches past the delta: a serious bug the earlier round missed. A presented `blocking`
finding, with its reachable path to the failure, is raised on code the delta left alone. A `fix` or
a `nit` never is.

A later round raises `nit` findings under a higher bar:

- Code an earlier round of the same reviewer already covered (a file unchanged since that review, or
  a line the delta left alone) takes none, whether that review approved or requested changes, and
  whether or not its approval was since dismissed.
- On the delta itself, a `nit` is raised only where its cost is concrete rather than a preference
  the first round would have let pass.
- The narrowing is per reviewer: another reviewer's rounds do not narrow this one, so a reviewer new
  to the pull request reviews it as a first round whoever reviewed it before.

GitHub holds one pending review per user per pull request and rejects a second POST while one
stands. A pass that finds its own pending review absorbs it, folding the surviving draft comments
into the current round on the reviewer's choice. A pending review holding the developer's own notes
is never absorbed: in a self-review that addresses the session clears it, and in a self-review that
does not address and on another author's pull request the session weaves the notes into the review
and deletes each once it is woven, per _The Developer's Pending Notes_ below.

## The Developer's Pending Notes

The developer's pending notes are the comments and the body of their own pending review that the
review pipeline did not write. What a session does with the notes follows whose pull request holds
them.

- **A pending comment the review ledger cannot attribute is handled as a note.** One the ledger
  claims is the pipeline's, and is left to `submit-review`.

### The Developer's Pending Notes Are Feedback in Self Mode

- **This section binds a pull request the developer opened, or one they named a takeover of**,
  whatever mode the review runs in: authorship decides, so a `--peer` review of the developer's own
  pull request takes these steps for its notes, and a note carried by step 3 rides in the review the
  peer close posts.
- **There the notes are feedback to address**, handled the first time the session notices them, in a
  self-review that addresses or an addressing pass. Notes the state check finds beside any other
  work follow the `own-notes` policy of `.rule-library/workflow/after-push.md`.
- **A self-review that does not address weaves the notes in instead**, per _A Self-Review That Does
  Not Address_ below.
- **In a self-review or an addressing pass, the session never stops to ask about a note.**

Where the work addresses, the session takes these steps, in order:

1. **Save every note before anything is deleted**: the full text of each note with its path and
   line, and the review body, written to a file under `.store/.data.local/`. On a taken-over pull
   request, read the notes from the pending review itself, because the feedback collector lists them
   only where the developer opened the pull request.
2. **Address each note**: fix it, confirm it is already addressed at the head, answer it where it is
   a question, or decline it with a reason.
3. **Carry a note only the developer's decision can settle**: its text goes verbatim into the
   session's own posted review as an open inline item, with its question, and its thread is left
   unresolved, so it blocks nothing.
4. **Discard the pending review once every note is addressed or carried**, with the gated
   `deletePullRequestReview` mutation. Where the review also holds a comment the ledger claims,
   delete the notes one by one with `deletePullRequestReviewComment` instead, and leave the review
   to `submit-review`. Neither deletion needs a separate approval.
5. **Post the session's own review, then fix and reply as usual.** Where the work posts no review
   otherwise, a comment review carries the notes step 3 carried, and none is posted where nothing is
   carried.
6. **The final report lists every note** with what was done, or its answer.

- **The fixes made for the notes are committed locally and pushed only after the review posts**, so
  the review's line anchors stay valid at the pinned head.
- **`submit-review` still refuses to absorb the notes**, and reports `own-notes-stand` while they
  stand. The session clears them before it runs the command, by these steps where the work addresses
  and by the weave of _A Self-Review That Does Not Address_ where it does not.
- **On a pull request the developer opened, that report is the signal to clear the standing notes by
  whichever of the two applies, and to run the command again.**

#### A Self-Review That Does Not Address

A self-review does not address where any of these holds:

- `--no-address` was given
- The developer's request said not to address, fix or change anything

In such a run the notes are woven into the review and never addressed:

- **Read, save and classify the notes as on another author's pull request**: the session reads them
  when the review starts, saves every note first, writes the notes file and names it on the lead
  `pr-reviewer`'s `Notes:` line, per _When the Session Reads the Pending Notes_ and _How the Pending
  Notes Guide the Review_ below. The lead investigates each and holds it to the bar of its own
  findings.
- **Every note posts.** None is dropped and none is asked about, so the left-out outcome and the
  questions of _What Becomes of Each Pending Note_ below do not reach this run.
- **Each note ends in exactly one of five outcomes**, none of which waits on the developer:

| Outcome      | The note                                       | What the session does                                                                                                                                                      |
| ------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **carried**  | Stands as an item of its own                   | Formalizes it (badge, rung, mechanism, wording cleaned up), writes it as a typed draft and passes it to `compose-review` as `--requested-file`                             |
| **merged**   | Is covered by a finding the review already has | Adds to that finding's body whatever the note adds                                                                                                                         |
| **amended**  | Is partly wrong                                | Carries or merges its corrected version, and the item says what the review corrected and why                                                                               |
| **answered** | Is a question the review investigated          | Carries it as an item that states the question and the answer found                                                                                                        |
| **doubted**  | Could not be established, or was found wrong   | Carries it with its `questionable` field set to the reason, per _A Review Posts Every Finding It Formed_ in `.rule-library/workflow/code-review.md`, so no note is dropped |

- **Delete each note on its own immediately before `submit-review` runs**, with the
  `deletePullRequestReviewComment` mutation, then discard the emptied pending review with
  `deletePullRequestReview`, as _When a Pending Note Is Deleted_ below sets out. Where the review
  also holds a comment the review ledger claims, leave it to `submit-review`.
- **No deletion needs approval, and the session never stops or asks about a note.**
- **`submit-review` therefore never ends at `own-notes-stand` in such a run.** A report of
  `own-notes-stand` there is the signal to weave the standing notes by these steps and run the
  command again.
- **The saved file records each note's kind and outcome, and the final report lists every note**
  with its outcome and the item that carries it.
- **Under `--no-comment` nothing posts, so no note is deleted.** The notes are still read,
  investigated and shown in the fix list with their outcomes, and they stay standing.

#### The Author's Submitted Comments in a Self-Review That Does Not Address

In a self-review that does not address, the comments the author already submitted on their own pull
request and the review pipeline did not write (their review comments, review bodies and conversation
comments) are the author's direction for the review:

- **The hidden agent-reply marker and the review ledger tell the pipeline's comments from the
  author's.**
- **List each in the notes file with its kind, marked as submitted.** The lead `pr-reviewer`
  investigates it as a focus area held to the bar of its own findings.
- **The session never edits, deletes or resolves one in such a run.**
- **Where `--no-address` was given or the developer said not to address, fix or change anything, put
  no proposal of the audit in Step 3.6 of `pr-reviewing` to the developer, and apply none.** Nothing
  already submitted on GitHub changes, and the report lists each proposal for the developer to act
  on later.
- **What the review finds about one posts as the review's rules already say**: a finding about code
  a submitted comment addresses is a reply on that comment's thread, never a new comment beside it,
  and one whose point the review confirms with nothing to add needs no item.
- **`submit-review` posts over unanswered feedback on the developer's own pull request and reports
  the unanswered items.** In such a run those items are reported, and never a reason to stop.
- **The review always completes and posts with such comments present.**

### Pending Notes on Another Author's Pull Request

This section binds peer mode: a pull request another author opened, with no takeover named. There
the notes are the developer's freeform review of that pull request.

- **The subsections on when the notes are read, how they guide the review, when a note is deleted
  and what the report says also bind a self-review that does not address**, per _A Self-Review That
  Does Not Address_ above. Its own outcomes replace _What Becomes of Each Pending Note_ there.

- **Every review flow weaves the notes into the review it prepares, by default**: a first review, a
  re-review round, the preparation of a review, and a submission through `pr-submitting-review`.
- **The weave starts the first time the session sees the notes**, with no request and no question
  about whether to weave them or delete them.
- **`submit-review` still never absorbs, submits, edits or deletes a note itself.**

```text
Correct: nobody asked for the weave, and the session weaves the notes and puts only the changed
ones to the developer.
  "Review the retry-budget pull request."
  -> Saved 3 notes. Carried the ask on `retry.ts:40` as a fix, and merged the remark on `cache.ts`
     into f2; both notes are deleted. The question on `index.ts` is answered: the guard is
     reachable only from tests, so nothing posts for it. That note stands until you confirm.

Disallowed: the session leaves the notes standing, or asks whether to weave or delete them.
  "Review the retry-budget pull request."
  -> "Your pending review holds 3 notes and blocks the post. Weave them in, or delete them?"
```

#### When the Session Reads the Pending Notes

- **The session reads the pending review afresh at three points, on another author's pull request
  and in a self-review that does not address alike**, each through the GraphQL query in section 4 of
  `.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`, because the feedback
  collector lists notes only where the developer opened the pull request:
  1. when the review starts, in Step 1d of `pr-reviewing`, which reads the notes' bodies while every
     earlier comment stays metadata alone, the author's submitted comments in a self-review that
     does not address excepted;
  2. after the review is composed, in Steps 3.5a and 3.6, to account for every note and to catch a
     note added while the reviewers ran;
  3. immediately before `submit-review` runs.
- **`submit-review`'s `human-notes-pending` refusal is the signal to weave the standing notes by
  these steps and run the command again**, never to leave them and never to ask whether to delete
  them.
- **Save every note before anything is deleted**, as step 1 of the self-mode steps sets out. The
  same file records each note's kind and what was done with it.

#### How the Pending Notes Guide the Review

- **Classify each note as one kind**:
  - an **ask**: a definite statement that something should change ("why are we doing it this way, we
    should be doing X");
  - a **question**: a request for the review to look into something ("can you look into whether this
    is necessary");
  - a **remark**: anything else.
- **Write the notes to `<scratchpad>/review-<n>/notes.md`, and name that file on a `Notes:` line of
  the lead `pr-reviewer`'s prompt.** The line reads `Notes: none` where there are none.
- **The `pr-reviewer` treats each note as an additional focus area**: it reads the code the note
  names, investigates each question, and holds each note to the same bar as a finding of its own, so
  a note is never taken as established.
- **Its report carries a `## Notes` section** giving, for each note, the note's id, its kind, a
  ruling (holds, partly holds, does not hold, or answered), the evidence, and either the finding of
  the review that already covers it or a drafted finding for it.
- **Slice reviewers and lens reviewers are not given the notes.**
- **The notes reach the lead reviewer before the review forms.** The audit-after order of _Comments
  Already Left Are Maintained, Not Accumulated_ does not reach them.

#### What Becomes of Each Pending Note

Every note ends in exactly one outcome:

| Outcome      | The note                                                         | What the session does                                                                                                                                                 |
| ------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **carried**  | Stands as an item of its own                                     | Formalizes it (badge, rung, mechanism, wording cleaned up, clarified or extended), writes it as a typed draft and passes it to `compose-review` as `--requested-file` |
| **merged**   | Is covered by a finding the review already has                   | Adds to that finding's body whatever the note adds                                                                                                                    |
| **amended**  | Is partly wrong                                                  | Carries or merges a corrected version                                                                                                                                 |
| **answered** | Is a question the review investigated, and the answer posts none | Posts nothing for it                                                                                                                                                  |
| **left out** | Is wrong, or should not be posted                                | Posts nothing for it                                                                                                                                                  |

- **An amended, answered or left-out note goes to the developer**, because it changes or drops the
  developer's words. The presentation raises each (Step 4 of `pr-reviewing` and the discussion in
  `pr-peer-reviewing`) with the evidence, the investigation's findings and a recommendation, and the
  developer's answer settles it.
- **A finding the developer leaves out of the post in the peer close makes the note it carried left
  out**, on the developer's word.

#### When a Pending Note Is Deleted

- **Delete each note on its own, with the `deletePullRequestReviewComment` mutation, immediately
  before `submit-review` runs, once the close has settled what posts**: a carried or merged note
  whose finding posts, and an amended, answered or left-out note the developer has answered.
- **Never delete a note earlier.** The composed items file is local scratch, so a close that posts
  nothing leaves every note standing, and a finding the developer leaves out makes its note left
  out, which is then deleted with the rest.
- **A note still waiting on the developer stands.**
- **Once no note is left, discard the empty pending review with `deletePullRequestReview`**, its
  body included, since the body is a note too. The body cannot be deleted apart from the review, so
  a body note still waiting on the developer keeps the review in place, its comments deleted, until
  the answer settles it. Where the review also holds a comment the review ledger claims, leave it to
  `submit-review` instead.
- **No deletion needs a separate approval.**
- **Before `submit-review` runs, no note stands unaccounted.** A note found at that point goes
  through the same steps, and a note waiting on the developer's answer holds the post while its
  question is put.

#### What the Report Says of the Pending Notes

- **The presentation carries a notes section.**
- **The final report lists every note** with its kind, its outcome, the finding that carries it or
  why none does, and the path of the saved file.

## Another Reviewer's Finding Is Not Raised Twice

Other reviewers' comments are read on the same pass and never edited. A finding another reviewer
already raised, inline or in their summary, is not rewritten:

- Where this review has nothing to add, it becomes a reply on their thread, unless the developer
  confirms leaving it out, per _A Review Posts Every Finding It Formed_ in
  `.rule-library/workflow/code-review.md`.
- Where it adds a mechanism, a fix or more affected sites, it becomes a reply on their thread
  ("Elaborating on this point: ...").
- Where it is wrong, it earns a refutation reply held to the same reachable-harm bar as a finding of
  our own.

## The Reviewer Resolves the Thread

A review thread is closed by the reviewer who opened it. The states an answered thread moves through
(open, addressed as fixed, declined or deferred, and resolved) and how each answer is replied to are
`docs/wiki/practices/workflow/feedback-classification.md`.

- Once the code a thread asked for has changed, its reviewer resolves it, on the re-review round
  that scores it applied and in the same pass that posts that round's comments.
- A thread scored partial or open stays unresolved, and so does one the author declined until the
  reviewer accepts the decline in a reply.
- The author never resolves a human reviewer's thread, including one they fixed. The reply naming
  the commit is the author's half; resolving is the reviewer's judgment that the commit answers the
  point.
- A thread from an automated reviewer (Copilot, or another bot or agent) is the exception: the
  author resolves it once it is addressed.
- A self-review's thread has one person as reviewer and author. Its session resolves a fixed thread
  after the reply naming the commit, and leaves a declined one open beside its reply, so another
  reviewer can still argue the decline.

```text
Correct: the author answers, and the reviewer closes the thread on the next round.
  Author:   "Fixed in 4f2c1ab — the cursor is read after the null check now."
  Reviewer: resolves the thread on round 2, which scores it applied.

Disallowed: the author resolves the reviewer's thread, so nobody has judged whether the fix answers
it.
  Author:   "Fixed in 4f2c1ab." — then resolves the thread.
```
