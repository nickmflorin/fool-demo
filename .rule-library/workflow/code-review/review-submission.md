---
description:
  'In the reviews the review skills post, a draft gets no submitted review; a named action
  authorizes its event and its drafts; every review submits with a verdict; a later review reads a
  standing approval by its most severe finding; and a draft with no action named closes on a
  selectable prompt'
paths:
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

# Review Submission

This rule sets how a review whose findings are formed is held, named, submitted and closed: the hold
on a draft, what a named action authorizes, the verdict every review submits with, what a later
review does while the reviewer's approval stands, and the selectable close. It binds the session
that posts, which `.claude/skills/pr-reviewing/SKILL.md` and the two modes it hands a pull request
to name it for. `.rule-library/workflow/code-review/review-findings.md` holds what a finding carries
and how a review reads, and _Comment Posture_ in `.rule-library/workflow/code-review.md` sets how
comments are drafted and posted.

- **This rule governs the reviews the review skills post.** A review the developer asks for by name,
  outside a review invocation, is theirs to choose, a `COMMENT` or request-changes review on a draft
  included, per _Outward Actions_ in `docs/wiki/practices/workflow/agent-behavior.md`.
- **That direct request never covers findings another review skill produced.**

A self-review is the exception to the second and third bullets of _Comment Posture_ in
`.rule-library/workflow/code-review.md`. Invoking `pr-self-reviewing` names the comment review it
posts, so its findings post and submit without a separate yes, per _Reviewing Your Own Pull Request_
in `.rule-library/workflow/code-review.md`, unless `--no-comment` holds them.

## A Draft Pull Request Gets No Submitted Review

While a pull request is a draft, no review skill submits a review on it: not an approval, not a
request for changes, not a comment review, whatever action was named, bar the two exceptions below.
The comments go into a pending review, which only the reviewer can see, and the review is submitted
with the verdict the reviewer chose once the pull request is marked ready for review.

- The hold covers submission alone. A reply on an existing thread and a conversation comment are not
  held by it, though a reply waits while the reviewer's own pending review stands.
- A draft the reviewer authored is the first exception, per _Reviewing Your Own Pull Request_ in
  `.rule-library/workflow/code-review.md`: a `comment` named on it submits.
- **The developer's explicit `submit-review --force` is the second exception, and the hold stays the
  default without it.**
- **`--force` lifts two refusals only: a later round on a draft where the reviewer's verdict already
  stands, and `--post submit` on another author's draft, which submits the named or derived event.**
- **`--force` lifts no other refusal and never skips the answer-first replies**: an event without a
  submit, a verdict on the reviewer's own pull request, a named event that disagrees with the plan
  and a `COMMENT` on another author's pull request still refuse.

```text
Correct: the pull request is a draft and the requester said "approve it", so the review waits.
  "Held: #1234 is a draft, so its 3 comments sit in a pending review only you can see. It submits
   as APPROVE once the pull request is marked ready for review."

Correct: the draft is the requester's own and they said "comment", so the review posts.
  COMMENT submitted on #1234, the requester's own draft.

Disallowed: the named action is honored on another author's draft, and they are handed a review of
unfinished work.
  APPROVE submitted on #1234 while it is a draft.
```

## Named Actions

A named action is the event a requester asks for when a review is requested: approve, request
changes, comment or post it.

### A Named Action Is the Last Instruction Needed

Naming an action is the explicit instruction _Comment Posture_ in
`.rule-library/workflow/code-review.md` requires. It authorizes the **event** and the drafts written
to carry it: present the findings, write the comments, post them, submit with that event, and report
what landed, in one turn. On a draft the submission waits, per _A Draft Pull Request Gets No
Submitted Review_ above, and the report says the review is held.

- No second confirmation of the drafts is asked. Show them afterward, as a record of what went out.
- **Which findings become comments is the review's own call**: every finding posts on its line, its
  file or the review body, whatever its rung, per _A Finding Posts on Its Line, Its File or the
  Review Body_ in `.rule-library/workflow/code-review.md`, and the reasoning behind the event rides
  in the review body. A severity the request names leaves no finding out on its own: each finding
  below it is put to the developer first, per _A Review Posts Every Finding It Formed_ in
  `.rule-library/workflow/code-review.md`. Ask only where the choice genuinely changes what is
  posted and the review cannot settle it.
- An action named for several pull requests applies to each one separately, decided per pull
  request. A confirmation given for one never carries to the next.

### Invoking a Review on an Open Pull Request Names Submit

- **Invoking a review on an open (non-draft) pull request is itself that naming**, with "submit" as
  the action and the event the review's findings derive.
- **The review submits that event without a further instruction, and its report states it.**
- **An event the requester named is never replaced by the derived one**: a named approve that meets
  open findings is put back as a question, per _A Named Approve Over Open Findings Is Put Back as a
  Question_ below.
- **On a draft, the review stays pending and nothing submits until the developer names an event or
  forces the submit.**

### A Named Approve Over Open Findings Is Put Back as a Question

A named verdict is weighed against the event the findings derive, in one direction only.

- **On a first review, a named approve that meets a finding at `blocking` or `fix` that counts
  toward the verdict is put back to the requester as a question.** A presented finding counts where
  its refutation verdict is contested, latent or unrefuted, and a refuted finding never counts, per
  `.rule-library/workflow/feedback-classification.md`.
- **The question names the findings and offers three answers: approve anyway, request changes
  instead, or post nothing.** Nothing is submitted until the requester answers.
- **The derived `REQUEST_CHANGES` never replaces the named approve**, because nothing requests
  changes unless it was asked for by name, per _Outward Actions_ in
  `docs/wiki/practices/workflow/agent-behavior.md`.
- **A review while the reviewer's own approval stands follows _A Later Review While the Reviewer's
  Approval Stands_ below instead.**

### A Stronger Named Verdict Is Honored

- **A named verdict stronger than the findings alone would support is honored as named**: a review
  of eight nits submits as request-changes when that is what was asked for.
- **Offer the recommended verdict with its reasoning once, then submit the one named**, and never
  re-argue the recommendation after the verdict is named.
- **Where the named verdict is stronger than the body's framing, reshape the body so the two
  agree**: name the specific changes being requested up front, and mark the remainder explicitly as
  outside the request.

## Every Review Is Submitted With a Verdict

Submit a review as approve or request-changes, never as a `COMMENT` review: the verdict answers
whether this merges. Uncertainty is a reason to request a change, never a reason to withhold a
verdict. Where a finding turns on something only the author can check, request it and say what would
close it; where nothing does and nothing at `blocking` or `fix` that counts toward the verdict is
open, approve, with the findings inline.

```text
Correct: the verdict names what the author does next, and the fact the review could not establish
is what the request asks for.
  REQUEST_CHANGES — "Roll one take under Time of Day and say what `startTimecode` carries."

Disallowed: the verdict is withheld over a fact the author would have supplied, so the author
learns nothing about whether it merges.
  COMMENT — "Nothing blocks a merge; the verdict is waiting on that fact."
```

- **No review a review skill posts on another author's pull request submits as `COMMENT`, ever**, a
  first review included: no first review is comment-only.
- **Elaborating on a review already submitted is never a `COMMENT` review.** It goes as replies on
  that review's threads, or as an edit of the submitted review's body, which keeps the verdict and
  sends no notification.
- **No window after a submission and no "just submitted" exception admit a `COMMENT` review.**

One exception applies, and two cases that resemble one are not exceptions:

| The case                                               | A `COMMENT` review | What happens                                                                                                                                                           |
| ------------------------------------------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A pull request the reviewer opened                     | The one exception  | GitHub rejects both verdicts with a 422 and a comment review is all that posts, as _Reviewing Your Own Pull Request_ in `.rule-library/workflow/code-review.md` states |
| A reminder from a reviewer who did not review the code | Not an exception   | It goes as a comment on the pull request, per _A Reminder Is Not a Finding_ in `.rule-library/workflow/code-review.md`                                                 |
| A draft                                                | Not an exception   | The verdict is still chosen, and only its submission waits for the pull request to leave draft                                                                         |

## A Review With No Findings Still Posts

Every review the review skills run leaves a record on the pull request, a review that formed no
finding included, in self mode and peer mode, on a first round and on a re-review round.

- **A review that formed no finding is handed off and posted like any other.** The composed items
  file carries no item, and `submit-review` renders the body: one line saying the review found
  nothing to raise.
- **That line reports the outcome, never the process**, per _The Body Reports Findings, Not Process_
  in `.rule-library/workflow/code-review.md`.
- **Its event follows the rules above**: an approval on another author's open pull request, a
  `COMMENT` review on the reviewer's own, and a pending review on another author's draft, which _A
  Draft Pull Request Gets No Submitted Review_ holds until the developer names an event.
- **It waits on the same answer-first replies as any other review**, and `--no-comment` still holds
  it as a fix list with nothing posted.
- **Three cases post nothing**:
  - A later review that finds nothing while the reviewer's approval stands, or whose every nit the
    developer confirms leaving out, per the next section
  - A rebase alone, which starts no round, per
    `.rule-library/workflow/code-review/re-review-rounds.md`
  - A pull request whose classification leaves no reviewed file and no test file, so no reader runs,
    per _Nothing Reviewable_ in `.claude/skills/pr-reviewing/SKILL.md`

## A Later Review While the Reviewer's Approval Stands

A follow-up or additional review that runs while the reviewer's own approval is standing on the pull
request decides what to do from the most severe finding it presents, and its report states what it
did and why:

| What the review presents                               | What the review does                                                             |
| ------------------------------------------------------ | -------------------------------------------------------------------------------- |
| A finding at `blocking`                                | Switches back to request changes automatically, with no question                 |
| Findings at `fix`, with or without nits, no `blocking` | Asks the user how to proceed, and does not change the event on its own           |
| Only nits                                              | Leaves the approval standing, and posts the nits in a review that approves again |
| No finding                                             | Leaves the approval standing, posts nothing                                      |

- **Only a finding that counts toward the verdict reaches the first two rows.** A preference-only
  finding, at any rung, is handled as a nit is.
- **A presented `blocking` finding counts unless its refutation verdict is refuted**: a contested,
  latent or unrefuted one switches the event as a confirmed one does.
- **Withholding a nit is leaving it out**, so each is put to the developer first, per _A Review
  Posts Every Finding It Formed_ in `.rule-library/workflow/code-review.md`, and posts unless the
  developer confirms leaving it out.
- **The nits post in an `APPROVE` review**, because the approval still stands and a `COMMENT` review
  is ruled out, per _Every Review Is Submitted With a Verdict_. Where the developer confirms leaving
  every nit out, nothing posts.
- **A nit the developer confirms leaving out is named in the reply that reports the post.**
- **`submit-review`'s state machine applies this section's table and keeps the review ledger.** The
  approval stands where the reviewer's own latest review that was not dismissed is an approval, read
  from the pull request's reviews.
- **A first review is not covered by this section.** There the event the findings derive applies
  where no verdict was named, and a named approve that meets a finding at `blocking` or `fix` is put
  back to the requester as a question, per _A Named Approve Over Open Findings Is Put Back as a
  Question_ above.

### A Blocking Finding Supersedes the Standing Approval

When the reviewer's standing approval meets a `blocking` finding, the switch back to request changes
is submitted as follows:

- **The review submits `REQUEST_CHANGES` automatically, resting the verdict on the `blocking`
  finding alone.** Its other findings post beside it unless the developer confirms leaving them out,
  per _A Review Posts Every Finding It Formed_ in `.rule-library/workflow/code-review.md`.
- **The review's body says it supersedes the reviewer's approval, and why.**
- **The reviewer's own approval is never dismissed.**
- **On a merged pull request no review is submitted.** The finding goes to an issue or to a reply on
  the pull request.

## The Selectable Close on a Draft With No Action Named

The selectable close is the prompt that ends a review of a draft pull request where no action was
named. Nothing is assumed there: not the event, not which findings post.

- **An open pull request never reaches this close**, because invoking its review names "submit", per
  _Comment Posture_ in `.rule-library/workflow/code-review.md`.
- **Every other question that closes a review, a thread check on an open pull request included, is
  put the same way**: its recommended answer is listed first with `(Recommended)` on its label,
  beside the one-line reason the findings give.
- **Present the review in full first, grouped by severity.**
- **Never ask whether the requester wants to see the findings or wants a summary of them.**
- **The close is a selectable prompt rather than a paragraph, and it asks for the event and for the
  comment set.**

### The Event Question

- **The event is one question whose options carry the review's own recommendation**, the recommended
  one listed first with `(Recommended)` on its label.
- **Approve is recommended only where nothing at `blocking` or `fix` that counts toward the verdict
  is open**; otherwise request changes is the recommended event.
- **Never infer the event from the findings.**
- **The events on offer follow whose pull request it is:**

| The pull request is | The events offered                        | Why                                                         |
| ------------------- | ----------------------------------------- | ----------------------------------------------------------- |
| Another author's    | Approve, request changes and post nothing | A `COMMENT` review is never offered there                   |
| The requester's own | Comment and post nothing                  | GitHub rejects approve and request changes there with a 422 |

```text
header: "Event"
"How should this review be submitted?"
  - "Request changes (Recommended)"  - the give-up timer fix is open; 3 nits post inline beside it
  - "Approve"                        - treats the give-up timer finding as safe to fix after merge
  - "Post nothing"                   - leaves the findings in the conversation
```

Every event the pull request admits stays on offer, and the choice is the requester's. On another
author's pull request a `COMMENT` review is never offered, per _Every Review Is Submitted With a
Verdict_, and the **recommended** event is always approve or request-changes.

### The Comment Question

- **The comment set is a multi-select question whose every option is one finding written as a single
  line**: its badge, its `file:line`, a few words naming the claim, and whether the review
  recommends including it.
- **An option never carries the drafted body.**

### The Limits of the Prompt

Three mechanics of the prompt shape the ask:

- A question takes 2 to 4 options and a call takes at most 4 questions, so one call selects on at
  most twelve findings: the event plus three questions of four, filled in ladder order. Past twelve,
  select on the blocking and fix findings alone and say that the nits post inline too unless the
  requester leaves them out.
- There is no select-all control, so the comment question says that answering **Other** with "all"
  or "none" takes every finding or leaves them all out, and no option slot is spent on "all of
  them".
- There is no indeterminate checkbox: "include this, but let me adjust it first" is a selection
  carrying a free-text note, or the question's own **Other** choice, and a selected finding that
  comes back with a note is redrafted and shown before it posts.

### The Answered Event Question Is the Naming

The answered event question is the naming. It authorizes that event and the drafts carrying the
findings just selected, exactly as an action named up front does. Where the requester holds the
comments back instead, the review stays pending and submission waits for a separate instruction.
