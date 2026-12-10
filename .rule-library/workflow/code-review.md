---
description:
  'A review takes its path by whether the work is on a pull request; a finding meets a refutation
  only where one is asked for; a proposal is written only on request; every finding formed posts
  unless the developer confirms leaving it out, on its line, its file or the review body as the diff
  places it; and the body, the issue, CI, conflicts and scope never decide the verdict'
paths:
  - '**/*'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['process']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/code-review.md -->

# Code Review

This rule sets how a review runs and publishes: which path applies, the refutation a finding meets
where one is asked for, the proposal item, the findings a review posts, and where each one posts. It
binds every review path: the interactive skill at `.claude/skills/pr-reviewing/SKILL.md`, an
automated pass, or a diff read by hand.

What a reader applies when it forms a finding (the finding's shape, the severity ladder and the
ladder's carve-outs) is `.rule-library/workflow/code-review/review-findings.md`.

<!-- only: claude -->

Four parts of this subject sit in `.rule-library/workflow/code-review/`, and the session that posts
reads them. A reader that forms findings reads `review-findings.md`, and reads this file only for
the sections its agent definition names, such as _A Lens Is Applied by Filling a Table_.

| Part                                                           | What it holds                                                                                                                                      |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.rule-library/workflow/code-review/review-findings.md`        | The finding's shape, the severity ladder with its badges and floors, and the ladder's carve-outs                                                   |
| `.rule-library/workflow/code-review/review-submission.md`      | A draft's pending review, the named actions, the verdict a review submits with, a later review under a standing approval, and the selectable close |
| `.rule-library/workflow/code-review/re-review-rounds.md`       | The comments already left, the delta a round reviews, the developer's pending notes, another reviewer's finding, and who resolves a thread         |
| `.rule-library/workflow/code-review/review-finding-answers.md` | The test an answer to a finding runs, with feedback as evidence and never authority                                                                |

## Which Review Path Applies

Two review paths exist, divided by **whether the work is on a pull request yet**, not by whose work
it is:

| The work is                                                      | Use                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| Not on a pull request (uncommitted, unpushed, or a branch alone) | The built-in `/code-review`                                        |
| On a pull request, yours or another author's                     | The `pr-reviewing` skill at `.claude/skills/pr-reviewing/SKILL.md` |

- A pull request gets the exhaustive corpus load, the authority ceiling, the refutation pass where
  it is asked for, and the posting discipline, whoever opened it. A diff not yet on one gets
  `/code-review`.
- `pr-reviewing` hands each pull request to one of two modes once its findings are formed:
  `pr-peer-reviewing` for another author's, and `pr-self-reviewing` for your own or one whose
  takeover the request names. Both names are on the routing hook's allow-list below.
- **Self mode never runs on another author's pull request because the request said "self review" or
  `--self`.** The review says whose pull request it is and runs in peer mode, unless the request
  names the takeover for that pull request (`--takeover <n>`, or words that name it), since self
  mode fixes the findings and pushes to the branch.
- **A takeover names its pull request and is never carried from one pull request to another.** A
  bare `--takeover` covers the single target another author opened, and with more than one such
  target the session asks which.
- `/code-review` reviews for correctness alone, and nothing hands it a rule selection. The
  `pr-reviewing` skill runs it on every pull request beside the passes that hold the corpus.
- A review of conventions on work not yet on a pull request reads the selection itself, in chunks:
  `yarn rules:bundle --manifest` over the changed files, one `--chunk` call per chunk it lists, and
  a check that the rule headings received match the manifest's total count. It reads the review
  lenses the same way with `yarn rules:bundle --focus`.
- Where the manifest splits the rules between readers, a review of work not yet on a pull request
  runs the chunks listed under every reader.
- A review skill other than `/code-review` and `pr-reviewing` has its findings captured for one
  composed review, by `tooling/agents/src/skills/pr-reviewing/hooks/review-routing/hook.mts`:
  - It opens a capture for Claude's call to any skill named plain `review`, or naming a pull request
    (`pr`, `pull-request`) and a review action (`review`, `audit`, `critique`, `inspect`) as whole
    words, and for the same skill typed as a command, with a reason naming `pr-reviewing`.
  - Outside a `pr-reviewing` review, either built-in (`/code-review` or `/security-review`) opens a
    capture only where its arguments name a pull request.
  - Inside one, `/security-review` opens a capture whatever its arguments, and `/code-review` opens
    none.
  - The skill's findings fill the correctness part of the composed review.
  - The capture holds until the developer types a new prompt, and stays composable until it is
    discarded. While it holds, the review-write gate refuses each review or review comment on the
    captured pull request (every pull request, where the capture names none) that the review ledger
    has not recorded, so the skill's posts do not reach GitHub on their own. A review the developer
    asks for in that new prompt goes through.
  - `REVIEW_ROUTING_MODE` defaults to `deny`, which refuses a call that names no session to record
    the capture in, and `warn` lets the call through with that reason as context.
  - A skill that reviews something else, such as `accessibility-review`, is not routed, and a plugin
    prefix is part of the name.
  - The names `AllowedReviewSkills` declares in the hook pass, apart from the built-in captures
    above, and so do the local review skills a machine lists in `REVIEW_ROUTING_ALLOW` in its
    `.claude/settings.local.json`.
- A review any other skill runs gets the selection, once per pull request for each agent in a
  session, when it reads the diff through `gh pr diff` or `pull_request_read` at `get_diff` or
  `get_files`. `tooling/agents/src/skills/pr-reviewing/hooks/review-scope/hook.mts` appends it,
  write-only rules and lenses included. A session with a `pr-reviewing` review open gets none, since
  the checks that review runs decide what it loads, and neither does a pull request with an open
  capture.

### Reviewing Your Own Pull Request

Self-review gets the same exhaustive pass as any other. These things differ, and only these:

- **GitHub returns 422 on approve or request changes on your own pull request.** Only a comment
  review is accepted. Say so when the action is named, and offer the comment review instead.
- **A `comment` named on your own draft submits.** The draft hold in
  `.rule-library/workflow/code-review/review-submission.md` protects an author from feedback on code
  they were about to change, and here you are that author. Nothing else about the hold changes.
- **The preference ceiling lifts.** A preference finding is presented on the ordinary ladder, still
  labeled for what grounds it.
- **The findings post as one comment review by default.** A self-review posts every finding about
  code as an inline comment at once, so other reviewers can read it, and the same session then
  answers them. `--no-comment` keeps the output a fix list, with comments offered rather than
  assumed.
- **A self-review carries no proposal.** A larger rethink the review turns up goes to the developer
  as discussion, per _A Proposal Is Its Own Kind of Item_.
- **In a self-review that addresses, the developer's own pending notes are feedback to address.**
  They are saved, addressed and the pending review discarded without a question, per _The
  Developer's Pending Notes Are Feedback in Self Mode_ in
  `.rule-library/workflow/code-review/re-review-rounds.md`. A self-review that does not address
  weaves the notes into the review instead, per _A Self-Review That Does Not Address_ in the same
  file.
- **In a self-review that addresses, the fixing starts as each reader reports, and the push waits
  for the post.** Each finding that survives the session's vetting goes to the pull request's one
  writer, which commits the fix and pushes nothing until the review has posted, so the review's
  anchors hold at the pinned head. None of this runs under `--no-address` or `--no-comment`, or on a
  pull request another author opened.
- **A self-review posts every finding, the fixed ones included.** Each fixed thread's reply names
  its commit.

## An Emphasis Named Once Stands for the Session

- An emphasis added to a review invocation applies to every later review in that session. Open the
  report to the requester by naming the emphases in force, in that report and never in a posted
  review body, which carries findings rather than an account of how the review was run.
- The session is the boundary: nothing records emphases beyond it, so none carries into a later
  session. An emphasis meant to bind every review is a rule, and is written as one.
- A focus area is not an emphasis. `.rule-library/review-focus/README.md` defines one as a lens
  selected for a matching diff; it belongs in that review's considered table and is not carried to
  the next review, even within a session.
- **Fact-check the prose** means the argument the document makes: verify whether the stated
  justification holds and whether the constraint it names is real, then the facts under it. It does
  not mean reconciling every enumerable claim against the tree.

<!-- /only -->

## Refutation

Refutation is one independent attempt to kill a correctness finding (a claim that the code produces
wrong behavior). The context that formed a finding already believes the mechanism, so its own
re-reading confirms rather than tests.

### No Refutation by Default

Refutation is off unless the invocation, or a reply once the findings are presented, asks for it:

- **No refuter runs unasked.**
- **`--refute` turns refutation on for every correctness finding the review forms.**
- **Without a refuter, a correctness finding keeps its rung, `blocking` included, and says plainly
  that it was not refuted.**
- **None of the grounds a `blocking` finding rests on needs a refuter**: a concrete failing path the
  reviewer cites, the developer's request in the invocation, or any other serious defect (a
  regression, a bug or a defect).

### The Refutation Suggestion

- **Where findings would benefit from refutation, the report or the close says so**, naming each by
  the id the presentation gives it (`f1`, `f2` and on), in words such as "type `refute` if you want
  refutation for these items, or `refute` with the ids of just some of them, such as
  `refute f2 f5`".
- **The findings that benefit are those that would be `blocking`, and in peer mode the correctness
  and performance findings at `fix` as well.**
- **A nit, a convention finding or a style finding is never named.**
- **The note never blocks submission or posting, and never starts a refuter.**
- **A reply to that note turns refutation on after the presentation**: `refute` for every finding
  the note named, and `refute` with ids for those findings alone. The reply refutes those findings,
  presents them again with their verdicts, and changes nothing else.

### Which Findings a Refuter Attempts

- **Every correctness finding the request reaches gets one attempt, with no cap**: `--refute`
  reaches every correctness finding, and a `refute` reply the findings it names.
- **Convention and preference findings skip refutation.** Their grounding is a quoted rule rather
  than a mechanism, and quoting the rule is the check.

### The Two Questions of a Refutation

The refutation asks two questions, in order:

1. **Is the failure reachable now?** Construct the concrete input, state or timing some caller can
   take to produce it, or show that none exists. Default to unreachable: a failure nobody can
   construct a path to is unreachable, not uncertain, and the second question decides whether it is
   refuted or latent.
2. **If it is not reachable, what holds it that way?** Name the invariant the code depends on, where
   it lives, and what enforces it: a type, the compiler, a failing test, a lint rule, a runtime
   check, or nothing.

### What Refutes a Finding

- **A finding is refuted only where an enforcer (a type, the compiler, a failing test, a lint rule
  or a runtime check) holds the failure off.**
- **An invariant local to the code under review, or held inside the pull request, never refutes a
  finding.**
- **Correctness held by an invariant that nothing enforces is latent**: not broken, and raised,
  because the person who breaks it will see no sign that they did.

```text
Refuted: an enforcer holds the failure off. The claim is that the list renders before `items`
loads and reads it as undefined, and the `items` prop is typed `Item[]` with no optional, so the
compiler rejects every caller that renders the list without it.

Not refuted: the invariant is held inside the pull request. The handler reads `order.total` before
its null check, and the one caller the pull request adds always passes an order. Nothing enforces
that, so the finding stands as latent.

Latent: the invariant is elsewhere, and nothing enforces it. The child runs an effect keyed on its
`onChange` prop, which settles only because the parent wraps `onChange` in `useCallback`. A parent
passing an inline arrow gives the child an effect that fires every render, and whoever writes that
arrow never opened the child.
```

The bare possibility of a future edit is never latent. A latent finding names the invariant, the
file it lives in, and the edit that would break it.

### What a Verdict Does to the Finding

What the refutation returns decides what the finding becomes:

| The refutation returns                                   | The finding becomes                                              |
| -------------------------------------------------------- | ---------------------------------------------------------------- |
| A reachable path to the failure                          | **confirmed**: presented on the ordinary ladder                  |
| No path, and an enforcer holds the failure off           | **refuted**: proposed for leaving out, posted unless confirmed   |
| No path, and only an invariant nothing enforces holds it | **latent**: presented as fragility, on the ordinary ladder       |
| The defect is real, the failure scenario is not          | **confirmed**, carrying the corrected scenario and rated from it |
| Undecided, with a concrete blocker named                 | **contested**: presented and labeled, on the ordinary ladder     |

- The refutation decides whether a finding is proposed for leaving out, never its rung. A refuted
  finding is put to the developer as _A Review Posts Every Finding It Formed_ sets out, and posts
  unless the developer confirms leaving it out.
- No verdict caps the rung: a finding it does not refute is rated as any other finding is, the
  floors included, and so is an unrefuted one.
- A refuter's note that the finding's cost is small is reported beside the finding as a fact and
  never moves its rung, per _A Small Present Cost Never Lowers a Rung_ in
  `.rule-library/workflow/code-review/review-findings.md`.
- Where the refutation finds the claim partly wrong, or correct with caveats, the finding's body is
  revised to what the refutation established, its impact and likelihood are assessed again against
  the revised claim, and its rung follows from them.
- A latent finding is never presented as a bug, and its likelihood is assessed for a path no caller
  takes today. It states what the code depends on, who can break it without knowing, and what would
  make it enforce itself.

### Reporting a Refutation

- Where a refuter ran, report the arithmetic when presenting: raised, confirmed, latent, refuted,
  contested, unrefuted.
- A finding nothing tried to break is **unrefuted**, never confirmed, and says so.
- Where refutation was asked for and ran in a weaker form, the report says so too.

## A Proposal Is Its Own Kind of Item

A proposal is a kind of item beside a finding, a question and a `note`. It suggests doing something
a different way, and it is usually a larger change or a rethink that reaches code the diff did not
touch and is explained with code examples.

- **A proposal is written only where the developer asks for one**: in words that frame an item as a
  proposal, or by asking for a suggested change that reaches well outside the diff to be put that
  way. A review never produces one on its own initiative.
- **No review agent, lens or triager emits a proposal, and the severity ladder never yields one.**
- **A proposal exists on a peer review only, and a self-review carries none.** Where the session's
  own review of the developer's pull request turns up a larger rethink, it goes to the developer as
  discussion, never as a posted item.
- **A proposal on another author's draft is held like any other item of that review**: it sits in
  the pending review and posts when the review is submitted.
- **A proposal carries no rung and no authority.** It is never rated, never counts toward the
  verdict and never holds the pull request, and the author may take it, decline it with a reason, or
  leave it.
- **A proposal is published inline at the line it starts from where that line is in the diff, and
  opens with `[⚪ proposal]`.** It shows what is there and what would replace it, by the snippet
  requirements of _How a Review Reads_ in `.rule-library/workflow/code-review/review-findings.md`,
  and because it usually spans more than one place, it shows each place it would change, with
  unchanged code elided.
- **A larger rethink the review notices unasked is presented to the developer in the review's
  discussion as a candidate**, saying what it would change and roughly how far it reaches, and it is
  posted only on the developer's word.

```text
Disallowed: a rethink the review noticed on its own, posted as a proposal nobody asked for.
  "[⚪ proposal] The three loaders read more directly behind one cached client: <snippets>"

Correct: the rethink is put to the developer as a candidate, and nothing is posted.
  "Proposal candidate: the three loaders would read more directly behind one cached client. It
   would change the two loaders in this diff and the one in the orders module beside them. Say
   the word and it is posted as a proposal."
```

## A Lens Is Applied by Filling a Table

A review lens, whether a focus area the diff selected or a sweep the review procedure names, is
applied by building its inventory from the diff and ruling on every row: one row per item the lens
covers, such as an added component, an added `useState`, an added dependency edge, an added
declaration or a changed doc block. Every row is filled before a finding is written from it. A lens
that states its own table uses that one; a lens that states none takes one row per site its body
tells the reviewer to look at, with the verdict beside it.

```text
Correct: the lens's rows exist, so its mark reports what was looked at.
  | Component design | ✅ 2 components, 3 findings |

Disallowed: the mark stands for lenses whose inventories were never built, sharing one row.
  | Hooks, derived state, refs | ✅ |
```

A lens with no table built is recorded `❌ not run` in the body's closing table, never `✅`, and its
row never shares a line with another lens's.

## A Review Posts Every Finding It Formed

A review posts every finding it formed, whatever its rung, by default. Leaving one out is the
developer's decision, asked before anything posts.

- **Before anything posts, show the developer each finding the session proposes to leave out**: its
  `file:line`, its badge, the comment text (or a one-line claim where the text is long), and why it
  would be left out.
- **The developer's answer for each finding decides it.** An answer that names no finding, or no
  answer, leaves the finding in.
- **Where nobody can be asked, the finding posts flagged**, with the reason it would have been left
  out.
- **A finding the review doubts may post flagged in place of being left out**: its item carries a
  `questionable` line saying why the review doubts it, rendered under its badge. Flagging is never
  leaving out, so it needs the developer's word only as an answer to the leave-out question or where
  nobody can be asked.
- **The leave-out question takes three answers per finding**: leave it out, post it as it is, or
  post it flagged. An answer to post everything and flag the questionable ones flags every finding
  on the list.
- **The question covers every reason for leaving a finding out**: a severity floor, a vetting drop,
  a duplicate of another finding, a duplicate of another reviewer's comment, a refutation, a cap on
  the number of comments, nits withheld under a standing approval, and a finding judged to be noise.
- **Folding duplicates into one item that keeps every point and every source is not leaving one
  out**, and neither is a reply on an existing thread in place of a new comment.
- **The reply that posts names each finding the developer confirmed leaving out, and each finding
  that posted flagged**, by `file:line` and claim.
- **A reply after the post that counts and names what was left out is never the way to leave one
  out.**
- **The bar for forming a finding is unchanged**, the later-round `nit` bar of
  `.rule-library/workflow/code-review/re-review-rounds.md` included, and an earlier finding scored
  applied is not raised again.

```text
Disallowed: the findings are left out on the session's own judgment, and counted after the post.
  "Posted 3 findings: 1 blocking, 2 fix. 6 further convention nits were formed and not posted."

Correct: the leave-outs are put to the developer before the post, each shown whole.
  "Before posting: I propose leaving out these 2, as duplicates of Copilot's comments. Say which
   to leave out, which to post as they are and which to post flagged; anything you do not name
   posts as it is.
   - `orders.ts:42` [🔵 nit] `total` restates `sum(lines)`; read it from the helper.
   - `orders.ts:88` [🔵 nit] The cast to `Order` hides a missing `status`; narrow it instead."
```

### A Convention Finding Is Never Held Back as Noise

- **A violation of a landed rule on a line the change added is a finding, rated as _The Rung an Item
  Takes_ in `.rule-library/workflow/feedback-classification.md` sets.**
- **A review never drops findings because it has enough.** A convention finding judged to be noise
  is put to the developer like any other leave-out, and posts unless they confirm leaving it out.

## Comment Posture

- **Never approve, request changes, or submit a review** unless asked for that action by name.
  Agreement in conversation is not that instruction. The posture is
  `docs/wiki/practices/workflow/agent-behavior.md`, under Outward Actions; the bullets below set how
  comments are drafted and posted.
- **A review or an inline review comment the developer asks for directly, outside a review
  invocation, follows Outward Actions in `docs/wiki/practices/workflow/agent-behavior.md` alone.**
  The pending default and the draft hold the bullets below set govern the reviews the review skills
  post.
- **Where no action was named, comments are drafted, shown, and posted only after an explicit yes**,
  never on initiative. They go into a **pending** review by default, invisible to the PR author, and
  submission waits for a separate instruction. The exceptions: updating an already-submitted
  comment, or an explicit instruction to submit.
- **Where an action was named, that naming is the yes.** It authorizes the event and the drafts
  written to carry it, so the review is drafted, posted and submitted in the same turn, per _A Named
  Action Is the Last Instruction Needed_ in
  `.rule-library/workflow/code-review/review-submission.md`.
- **Invoking a review on an open (non-draft) pull request names "submit"**, with the event the
  review's findings derive, and a draft's review stays pending, per _Invoking a Review on an Open
  Pull Request Names Submit_ in `.rule-library/workflow/code-review/review-submission.md`.
- GitHub allows one pending review per user per PR. Check for an existing one before creating
  another; the mechanics are at
  `.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`. One holding the
  developer's own notes is cleared in self mode, and on another author's pull request its notes are
  woven into the review unasked and each is deleted just before the post, per _The Developer's
  Pending Notes_ in `.rule-library/workflow/code-review/re-review-rounds.md`.
- A finding raised at the preference ceiling is drafted as a proposal, on whatever rung its
  consequence earns, however categorically the convention itself is stated. The convention's force
  binds the reviewer's own code; toward an author it is a proposal.

## What Never Decides the Verdict

Five observations are true of a pull request without being findings about its code. None is a reason
to request changes or to withhold an approval, none carries a severity badge, and none enters the
review's arithmetic. The table sets out whether the review may mention each:

| The observation                             | The review may                                         |
| ------------------------------------------- | ------------------------------------------------------ |
| The body no longer describes the change     | Remind the author to update it                         |
| The change departs from its issue's wording | Remind the author to update the issue                  |
| The change reaches past its issue's scope   | Mention it, only where the reach is significant        |
| A CI check is failing                       | Say nothing, unless it knows a cause the author cannot |
| The branch has merge conflicts              | Say nothing, and hold the review only if they are deep |

### A Reminder Is Not a Finding

A reminder carries no badge, not `nit`: a badge prices a cost to the code, and a stale description
costs the code nothing. Write it as a plain heads-up in the body of whichever verdict the findings
earn, or, where the reviewer is not reviewing the code, in a comment on the pull request, never a
comment review. It never becomes the reason for a request-changes, and a reviewer who did review the
code submits the verdict the code earned with the reminder inside it, never a comment review in its
place.

```text
Correct: the reminder is plain, and rides on the verdict the code earned.
  APPROVE — "The body still describes the retry as per-request; it is per-session now, so the body
  may be worth a line before merge."

Disallowed: the reminder is badged and made a condition of the merge.
  REQUEST_CHANGES — "[🔵 nit] The PR body is out of date."
```

### An Unmet Acceptance Criterion Is the Exception

A pull request that deliberately leaves an acceptance criterion of its linked issue undone is a
finding, rated on what the missing criterion costs, and it may be why the review requests changes.
Three cases stay reminders:

- **A different route**: the change meets the criteria by a different route than the issue's
  description, and the ask is to update the issue body
- **A design choice decided otherwise**: the criterion names a design choice the change decided
  otherwise, and the ask is to amend the issue's criterion, per
  `.rule-library/workflow/issue-details-follow-decisions.md`
- **Documentation alone**: the missing criterion is documentation alone

An issue is not a journal entry. Asking for an issue's body to be updated is allowed, where _Never
Flag a Deviation From a Journal Entry_ in `.rule-library/workflow/code-review/review-findings.md`
forbids the same ask of a plan.

### A Failing Check Is the Author's to See

Never mention a failing CI check, in a finding, a reminder or the body. The author sees it on the
pull request without the review's help, and the fix is usually a line. An approval with checks
failing is correct. The one exception is context the author cannot see (a job failing on the base
branch too, a suite known to flake), written as a plain comment with no verdict attached to it.

A review runs no check, test suite, typecheck or linter, and never says which it did not run: CI
runs them and the author sees the result. A finding only a run could settle is stated as traced by
reading, or not raised.

```text
Correct: context the author lacks, attached to nothing.
  "The e2e job is failing on main as well, so it is not this change. A re-run in Actions should
  clear it."

Disallowed: the red check becomes the blocker.
  "Requesting changes: three nits, and the Prettier check is red."
```

### Merge Conflicts Are Never Mentioned

Never mention merge conflicts, never request changes over them, and never withhold an approval over
them. They are the one observation that may delay the review itself: where the conflicts are deep
enough that the diff cannot be read through them (dozens of conflicted files, or a diff carrying
another branch's substantive changes), claim the review with `/reviewing` and hold it, unstarted or
not yet submitted, until the branch is clean. A conflicted lockfile, or conflicts a few edits or a
file move resolve, delays nothing: review and submit as usual.

<!-- only: claude -->

A held review submits nothing, so it is not a comment review and _Every Review Is Submitted With a
Verdict_ in `.rule-library/workflow/code-review/review-submission.md` is untouched.

<!-- /only -->

### Significant Scope Creep Is Mentioned, Never Enforced

A change that reaches significantly past its issue (an unrelated feature, a refactor across code the
issue never named, a second concern large enough to deserve a review of its own) earns a plain
mention, with no badge, in the body or a comment. A small adjacent fix riding along earns nothing.
Whatever the reach, the review proceeds and submits as usual: scope never holds a review, and never
becomes a finding, a badge, or the reason for a request-changes.

```text
Correct: the reach is significant, and the mention asks for nothing.
  "Heads-up: the billing retry rewrite is a second change beside the roster fix this issue names,
  and would have been easier to review as its own pull request."

Disallowed: a one-line fix beside the change, called out as scope creep.
  "The typo fix in `SessionCard.tsx` is outside this issue's scope."
```

## The Body Reports Findings, Not Process

A review body opens on what the author has to do. It never opens on what the review did to reach it:
which corpus was loaded, how many rules attached, which passes ran.

**Anything that produced no finding stays out of the prose entirely.** A sweep that came back clean,
a lens that found nothing, a source that was read and confirmed the code earn no paragraph.

Those outcomes go in **one compact table at the foot of the body**, a row per thing considered and a
mark for how it went:

```markdown
| Considered           |                      |
| -------------------- | -------------------- |
| Rule corpus          | ✅                   |
| React docs — effects | ✅                   |
| Effect misuse sweep  | ✅ none found        |
| Refutation           | ✅ 2 raised, 2 stand |
```

A ✅ means the lens was applied, which for a lens that sweeps the diff means its table was built per
_A Lens Is Applied by Filling a Table_; a ❌ means it was not, and says why in three words. Keep the
rows to a handful of words each. Findings never appear in the table.

## Inline Comments and the Review Body

A review publishes in two places: review threads, each anchored to a line or to a whole file, and
one review body.

### A Finding Posts on Its Line, Its File or the Review Body

Every finding, question, note and proposal takes one of three routes, whatever its rung, decided by
where its path and line sit in the pull request's diff:

| Where the finding sits                                                       | Where it posts                                                   |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| On a line the diff shows                                                     | An inline comment on that line                                   |
| On a file the pull request changes, on a line outside the diff or on no line | A file-level review thread on that file                          |
| On a file the pull request does not change                                   | A row of the review body's `Other feedback` table, never dropped |

- **A finding on a line or a file is a thread of its own**, which the author answers and the
  reviewer resolves per _The Reviewer Resolves the Thread_ in
  `.rule-library/workflow/code-review/re-review-rounds.md`.
- **A row of the `Other feedback` table is a feedback item with its own id.** The table gives the
  row's place and its summary, and a reply answers the row by naming its id, in its text or in the
  agent reply marker.
- **A reply that names one row answers that row alone**, and every other row in the table stays
  unanswered until a reply names it.
- **A proposal that posts as a row also takes a block of its own below the body's tables**, which
  carries its snippets.

### A Suggestion Is the Code That Replaces the Anchored Lines

- **A draft's `suggestion` field is the exact text that replaces the lines its inline comment is
  anchored to**, and the review posts it in a GitHub `suggestion` fence whose Apply button writes it
  over those lines.
- **The field holds code, markup or configuration that is valid in place of those lines, and never
  prose.** A description of the change, an instruction, a reason or a sentence about the code goes
  in the comment's body.
- **Omit the field where the fix is not a replacement of exactly the anchored lines**: a fix that
  spans other lines or files, needs a new file or is a change of design. The body describes it, and
  a snippet the author may adapt rides in the body as a plain code fence, never a `suggestion`
  fence.
- **A thread anchored to a whole file carries its snippet in a plain code fence, never a
  `suggestion` fence**, because no lines exist for Apply to replace.

```text
Disallowed: the field holds a sentence, so Apply would write the sentence over the anchored line.
  suggestion: "Read the cursor after the null check instead."

Correct: the field holds the replacement line, and the body says why.
  suggestion: "  const cursor = page === null ? undefined : page.cursor;"
```

### The Three Parts of a Review Body

A review body is written whenever more than two inline comments post, and always alongside an
approve or a request-changes. It has **three parts**, in this order, and a direction-setting finding
opens the body above all three, per _A Direction-Setting Finding Leads the Review_ below:

1. **The prose** carries what no single line can: a theme running across files, an architectural
   concern, the reasoning behind the event. It never restates what an inline comment argues.
2. **The index** abbreviates every finding into one row: severity badge, a link to the line at the
   head commit (`https://github.com/<owner>/<repo>/blob/<head_sha>/<path>#L<line>`), and a label of
   a few words:
   - Rows are grouped by severity in ladder order and, within a severity, by topic.
   - A blob link resolves before the inline comments exist, so the body and the comments post in one
     call.
   - An index row naming an inline finding is not restatement.
3. **The considered table** from _The Body Reports Findings, Not Process_ comes last.

A severity with no findings is omitted rather than printed as an empty heading.

### A Direction-Setting Finding Leads the Review

A direction-setting finding is one whose adoption would change the direction of most of the pull
request or require reworking large portions of it, whatever its rung: a `blocking` finding, a `fix`,
or a question the developer asked the review to put, such as whether a hand-rolled limiter should be
a third-party package instead.

- **A direction-setting finding is the first thing in the review body**, above the prose, the index
  and the considered table, stated in full with its evidence and the options it leaves the author.
- **Where it is about specific code it still carries its inline comment**, and the lead section is
  the one place the body states a finding in full.
- **The rest of the pull request is still reviewed in full as it stands, and every finding still
  posts.** A direction-setting finding never stands in for the review of the code it would replace.
- **Each finding that would no longer apply once the lead ask is adopted is marked
  moot-if-adopted.** The lead section lists those findings by id, and each one's inline comment says
  in one line that it is moot if the lead ask is adopted.
- **The lead section names the findings that hold either way**, so the author can act on them
  whichever option they take.
- **A question or study the developer asked the review to answer about the pull request's approach
  is carried into the review**: as the lead section where it is direction-setting, and as an
  ordinary finding where it is not, never only in the session's reply to the developer.

```markdown
<!-- Correct: the developer asked whether the limiter should be a package, so the answer opens the
     body, the findings it would make moot are listed by id, and each moot comment says so. -->

**Should the limiter be a package?** A maintained concurrency package covers the cap, the queue and
the cancellation `limiter.ts` hand-rolls. Adopting it removes the module; keeping it keeps f2, f3
and f5 to fix.

- Moot if adopted: f2, f3, f5
- Hold either way: f1, f4

[🟠 fix] `limiter.ts:88`: the queue never drains a cancelled task. Moot if the lead ask is adopted.

<!-- Disallowed: the developer asked the same question, the answer stays in the session's reply, and
     the posted body opens on line fixes to a module the answer would delete. -->

[🟠 fix] `limiter.ts:88`: the queue never drains a cancelled task.
```

### A Nit Repeated at Three or More Places May Be Listed Once

A `nit` whose one concept applies at three or more places is the one finding the body may carry
without an inline comment at each place:

- The body's prose describes the concept once, with every place it applies to listed beneath it as a
  link to the line.
- At least one and at most two of those places also carry an inline comment, so the concept still
  has a thread.
- A nit at two places or fewer gets an inline comment at every place.
- A `blocking` or `fix` finding gets an inline comment at every place, however many there are.
- The body may still summarize a theme as it summarizes any finding.

```markdown
<!-- Correct: seven places share one nit, so the body describes it once and lists every place, and
     one place carries the thread. -->

Seven props types declare an array member as `Item[]` though no component writes to it, so each can
be `readonly Item[]`. The inline comment on `OrderList.tsx:12` carries the worked fix:

- [`OrderList.tsx:12`](https://github.com/<owner>/<repo>/blob/<head_sha>/app/orders/OrderList.tsx#L12)
- ... the six other places, each linked the same way

<!-- Disallowed: the body lists every place and no place carries an inline comment, so the nit has
     no thread to answer or resolve. -->

Seven props types declare an array member as `Item[]`: `OrderList.tsx:12`, `ItemGrid.tsx:8`, ...

<!-- Disallowed: two places, so each needs its own thread, and the body lists them instead. -->

Two props types declare an array member as `Item[]`: `OrderList.tsx:12`, `ItemGrid.tsx:8`.
```

### Inline Comments That Share One Concept

Where several inline comments carry one concept, the first carries the explanation and the worked
fix, and each of the others says in a line what applies at its place and links back to the first
rather than repeating the argument:

```text
Correct: the first comment carries the argument, and the second points to it.
  [🔵 nit] `larder.tsx:42` — the assertion exists only so the destructure compiles; `in` narrows
    natively, so it comes out: (the worked fix)
  [🔵 nit] `rooms.tsx:18` — the same assertion as
    https://github.com/<owner>/<repo>/pull/<n>#discussion_r<id>; `in` narrows `roomId` here too.

Disallowed: the argument written out again at the second place, for the author to read twice.
  [🔵 nit] `rooms.tsx:18` — the assertion exists only so the destructure compiles; `in` narrows
    natively, so it comes out: (the same worked fix again)
```
