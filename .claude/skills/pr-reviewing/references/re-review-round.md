# A Re-Review Round and the Developer's Pending Notes

This page sets what a review does with what the reviewing user already left on the pull request: the
delta a re-review round reviews, the developer's pending notes and submitted comments the review
weaves in, and what a standing approval does at posting. The skill opens it from Step 1d where that
step's call finds a submitted or a pending review of the reviewing user's, and in a self-review that
does not address. Each section runs at the step it names.

## The Delta of a Re-Review Round

On a re-review round, findings come from the **delta**, the commits landed since the user's last
reviewed head. This is the one read in the skill that stays on `gh`: no enabled toolset exposes the
compare endpoint, and `get_files` answers a different question.

```bash
gh api repos/{owner}/{repo}/compare/<last_reviewed_sha>...<head_sha> \
  --jq '{status: .status, files: [.files[].filename], commits: [.commits[].sha]}'
```

A `status` other than `ahead` or `identical`, or a 404 because the old head no longer exists, means
the history was rewritten (a rebase, a squash, a force-push) and the last reviewed head is no longer
an ancestor of the current one. The commits since it then name nothing real, so the delta is read
through the interdiff, per `re-review-rounds.md`'s _A Re-Review Round Reviews the Delta and Scores
the Last One_:

- **A rebase alone starts no review round.** Where no file's patch changed, nothing is reviewed and
  nothing is posted, and the report says so for that PR.
- **Otherwise the delta is the interdiff of the files whose patches changed.** The round reviews it
  and scores the earlier feedback against it as it does any other delta.

Step 1a computes the interdiff once the head is pinned. Echo it: "round 2 for you: history rewritten
since `<short sha>`, reading the interdiff".

The full diff stays available to the `pr-reviewer` as context, and Step 1a's corpus stays keyed to
the classification of the PR's whole change: a superset never drops a lens. What a re-review round
may raise outside the delta, and the higher bar its nits clear, are `re-review-rounds.md`'s
_Comments Already Left Are Maintained, Not Accumulated_; the bar is set by the user's own earlier
rounds alone.

Echo the round with the resolution: "round 2 for you: last reviewed at `<short sha>`, 4 commits
since, pending review present". A first round says nothing.

## Read the developer's pending notes and submitted comments

The review weaves the developer's pending notes in by default in two cases, per
`re-review-rounds.md`'s _Pending Notes on Another Author's Pull Request_ and _A Self-Review That
Does Not Address_:

- **Peer mode**: on another author's pull request, the notes are the developer's freeform review of
  it
- **A self-review that does not address**: on the developer's own pull request, where `--no-address`
  was given, or the request said not to address, fix or change anything

Nobody asks for the weave, and the session never asks whether to do it. A self-review that addresses
skips this section, because `pr-self-reviewing` handles the notes as feedback.

Where Step 1d found a pending review of the developer's, read it again before the reviewers launch,
through the GraphQL query in section 4 of
[gh-pending-reviews.md](../../pr-submitting-review/references/gh-pending-reviews.md). The feedback
collector lists notes only where the developer opened the pull request, so the query is the read
that finds them here. A comment the review ledger claims is the pipeline's, and every other comment,
with the review's body, is a note. Then take these steps, in order:

1. **Save every note**: write each note's full text, path and line, and the review body, to a file
   under `.store/.data.local/`, before anything is deleted. The same file records each note's kind
   and, as the review settles it, its outcome.
2. **Classify each note** as one of three kinds:
   - **ask**: a definite statement that something should change ("why are we doing it this way, we
     should be doing X")
   - **question**: a request for the review to look into something ("can you look into whether this
     is necessary")
   - **remark**: anything else
3. **Write the notes file** at `<scratchpad>/review-<n>/notes.md`, with one entry per note carrying
   an id (`n1`, `n2` and on), its kind, its path and line, and its text, so Step 1b can name it on
   the lead's `Notes:` line.
4. **In a self-review that does not address, add the author's submitted comments**, whether or not a
   pending review stands, per `re-review-rounds.md`'s _The Author's Submitted Comments in a
   Self-Review That Does Not Address_:
   - List the author's submitted review comments, review bodies and conversation comments through
     the queries of
     [gh-pending-reviews.md](../../pr-submitting-review/references/gh-pending-reviews.md) that Step
     3.6 uses, and leave out each one the hidden agent-reply marker or the review ledger claims as
     the pipeline's.
   - Classify each by step 2, and write it to the notes file by step 3, marked as submitted.
   - Never edit, delete or resolve one.

Reading these bodies now is not the anchoring Step 3.6 guards against. The notes and the author's
submitted comments are the developer's direction for this review, so the lead reviewer reads them as
focus areas and holds each to the bar of its own findings, while every earlier comment still waits
for Step 3.6. Where nothing is read (no pending review stands or it holds no note, and no submitted
comment is listed), no file is written and the `Notes:` line reads `none`.

## A standing approval at posting

Where Step 1d found the reviewing user's approval standing, `submit-review` applies
`review-submission.md`'s _A Later Review While the Reviewer's Approval Stands_ at posting: its state
machine reads the viewer's latest verdict and the tier of the findings, and records withheld items
in the review ledger. The most severe finding the review presents that counts toward the verdict
decides it, and a preference-only finding counts as a nit:

- **A `blocking` finding**: the review submits `REQUEST_CHANGES` with no question, carrying only
  that finding, with a body that says it supersedes the approval and why
- **A `fix` finding, with no `blocking` one**: the command reports the outcome `ask`, and the
  session puts that question to the user and does not change the event on its own
- **Only nits**: the approval stands, and the nits post in a review that approves again, apart from
  any the developer confirms leaving out

Leaving a nit out is asked first, as _Ask Before Leaving a Finding Out_ in Step 4 sets out, and the
reply that reports the post names each nit left out.

A first review, where no approval of the user's stands, takes the event its findings derive instead.

## Weave the developer's pending notes in

In peer mode and in a self-review that does not address, the developer's pending notes enter Step
3.5a's composition by the outcome Step 3 settled for each, so no note is passed as it was written:

- **A carried note** becomes a typed draft of its own, formalized from the lead's drafted finding:
  it takes its badge, its rung and its mechanism, and its wording is cleaned up, clarified or
  extended where the investigation added to it. The draft goes into
  `<scratchpad>/review-<n>/requested.json`, which the command takes as `--requested-file`, so the
  item carries the `request` source kind.
- **A merged note** joins the finding that covers it: that finding's body, in the part file it came
  from, gains what the note adds, and no item is drafted for the note.
- **An amended note** is carried or merged as its corrected version, by the two bullets above. In a
  self-review that does not address, the item also says what the review corrected and why.
- **An answered note** enters no part file in peer mode. In a self-review that does not address it
  is carried as an item that states the question and the answer found.
- **A left-out note**, which only peer mode has, enters no part file.
- **A doubted note**, which only a self-review that does not address has, is carried as a draft in
  `requested.json` with its `questionable` field set to why the review could not establish it or
  found it wrong.

A note of the developer's own pull request takes no outcome that drops it, and none waits on the
developer, per `re-review-rounds.md`'s _A Self-Review That Does Not Address_. The author's submitted
comments enter no part file: what the review finds about one is a reply on its thread, and one whose
point the review confirms with nothing to add needs no item.
