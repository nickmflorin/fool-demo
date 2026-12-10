# The Audit of Comments Already on the Pull Request

This page sets how Step 3.6 audits the comments its fresh inventory returned (the reviewing user's,
every other reviewer's and the developer's pending notes) and how it accounts for every note the
review weaves in. The skill opens it from Step 3.6 where that inventory returns any comment, a
pending note of the developer's included, and runs it only in the main context, after Steps 3 and
3.5.

## Audit What the Inventory Returned

With `.rule-library/workflow/code-review/re-review-rounds.md` read in full (Step 1d did, and a
session that skipped that step reads it now), apply its _Comments Already Left Are Maintained, Not
Accumulated_ to what came back:

- **Other reviewers' comments** gate how this review publishes and are never proposed for edit.
  - A point already raised, with nothing added, joins the leave-out list with the comment's author
    and link, and posts as a reply on their thread unless the developer confirms leaving it out.
  - One this review extends becomes a reply on their thread, and one it disagrees with earns a
    refutation reply.
  - Report alongside Step 4's arithmetic how many findings were already raised, and by whom.
- **On a re-review round**, every earlier finding is scored applied, partial or open against Step
  1d's delta. Thread resolution state comes from
  [gh-pending-reviews.md](../../pr-submitting-review/references/gh-pending-reviews.md), and a thread
  resolved with no code change scores open and is flagged resolved-without-change. Each of the
  reviewing user's own threads that scores applied is resolved with the round's post, per
  `re-review-rounds.md`'s _The Reviewer Resolves the Thread_; partial and open ones stay unresolved.
- **A new finding about code an earlier comment already addresses** becomes a reply on that
  comment's thread rather than a comment of its own, whichever round left it and however it scored.
- **The reviewing user's own comments** each land on one row of the audit table in
  `re-review-rounds.md`'s _Comments Already Left Are Maintained, Not Accumulated_, and the row
  decides the proposal. This step produces proposals for Step 4, never edits.
- **The user's own pending notes** take no audit row and no proposal. Authorship decides which of
  these applies, so a `--peer` review of the developer's own pull request takes the self-mode steps
  for its notes:
  - In a self-review that addresses they are feedback `pr-self-reviewing` addresses, per
    `re-review-rounds.md`'s _The Developer's Pending Notes Are Feedback in Self Mode_.
  - In peer mode and in a self-review that does not address they are woven into the review, per its
    _Pending Notes on Another Author's Pull Request_ and _A Self-Review That Does Not Address_, and
    _Account for every note_ below settles each.
- **In a self-review that does not address because of `--no-address`, or because the user said not
  to address, fix or change anything, no proposal is put to the user or applied.** Nothing already
  submitted on GitHub changes, the author's submitted comments included, and the report lists each
  proposal for the developer to act on later, per `re-review-rounds.md`'s _The Author's Submitted
  Comments in a Self-Review That Does Not Address_.

Where the rules check is off, audit for outdated and addressed alone: every remaining row is a
convention judgment, and this run did not load the conventions to make them.

## Account for every note

In peer mode and in a self-review that does not address, once Steps 3.5a and 3.6 have run, read the
developer's pending review again through the GraphQL query in section 4 of
[gh-pending-reviews.md](../../pr-submitting-review/references/gh-pending-reviews.md). The read
accounts for every note Step 1d saved, and catches a note the developer added while the reviewers
ran. Then settle the notes in this order:

1. **Take a new note through Step 1d's steps**: save it and classify it, then investigate it in the
   main context against the code at the pinned head, hold it to Step 3's vetting bar, give it its
   outcome, and run Step 3.5a again where it is carried or merged.
2. **Check that every saved note has exactly one outcome** in the saved notes file, and that the
   composed items file carries each carried and merged note.
3. **Delete each carried or merged note immediately before `submit-review` runs**, once the close
   has settled what posts, on its own, with the `deletePullRequestReviewComment` mutation in section
   4 of the same reference. A finding the developer leaves out makes its note left out, and an
   amended, answered or left-out note is deleted the same way once the developer's answer settles
   it. A `Post nothing` close deletes nothing, since the composed items file is local scratch, and a
   note still waiting on the developer stands.
4. **Discard the pending review once no note is left on it**, the body included, with the
   `deletePullRequestReview` mutation in section 5 of the same reference. The body cannot be deleted
   apart from the review, so a body note still waiting on the developer keeps the review in place,
   its comments deleted, until the answer settles it. Where it also holds a comment the review
   ledger claims, leave it to `submit-review` instead.

Steps 3 and 4 run in the mode skill's post, immediately before `submit-review`.

In a self-review that does not address, no outcome waits on the developer, so the order runs without
a question:

- **Every note posts**, by the five outcomes of Step 3.5a's weave, and none joins the leave-out
  list: a note the review doubts posts flagged instead.
- **Step 3 deletes every note** immediately before `submit-review` runs, and step 4 discards the
  emptied pending review.
- **Under `--no-comment` nothing posts, so nothing is deleted**, and the notes stay standing with
  their outcomes shown in the fix list.

No deletion needs a separate approval, and the session never asks whether to delete a note.
`submit-review` refuses a run with `human-notes-pending` on another author's pull request while a
note stands, and reports `own-notes-stand` on the developer's own. Either is the signal to take the
standing notes through these steps and run the command again.
