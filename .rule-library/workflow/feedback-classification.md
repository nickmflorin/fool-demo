---
description:
  'A review item is a finding, a question, a note or a proposal; a finding or a question cites its
  property answers with evidence, is attributed to one tag, and takes its rung from the grid, or
  from its authority where it is no defect, and six ordered adjustments; the open items decide the
  event, every finding and question gets a reply, and none merges open'
paths:
  - '**/*'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['process']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/feedback-classification.md -->

# Feedback Classification

This rule sets what a review item is, the property answers it cites, how those answers decide its
rung, how the set of items decides the review's event, and the states a finding or a question moves
through until it closes. It binds every reviewer, human or agent, and every author answering a
review. `docs/wiki/practices/workflow/code-review.md` sets what a finding shows before it is raised,
how it is refuted and worded, and how a review is posted and submitted.

The values the rule names are declared in code, and the rule cites them by file rather than
repeating them:

- `tooling/monorepo/src/config/pull-requests/feedback/rating.mts` declares the rungs and their
  badges, the likelihood and impact answers, the grid, the floor rung, the authorities' starting
  rungs and the `affects` values with their caps.
- `tooling/monorepo/src/config/pull-requests/reviewing.mts` declares the badges a review publishes,
  in ladder order.
- `tooling/monorepo/src/config/classifications.mts` declares the classification tags, and each
  node's band, floor and mode.
- `tooling/monorepo/src/model/github/reviews/feedback/` declares the item kinds, the authorities,
  the verdicts, the rating and the event.

## The Severity Ladder

- **The ladder has three rungs, `blocking` above `fix` above `nit`.** No fourth rung exists, and
  nothing ranks below `nit`.
- **An item's rung decides how it may close:**

| Rung       | The item closes when                                                                                                                                              |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `blocking` | It is fixed, and in no other way                                                                                                                                  |
| `fix`      | It is fixed, or declined on one of the three grounds `.rule-library/workflow/code-review/review-finding-answers.md` sets, with reasoning the reviewer accepts     |
| `nit`      | It is fixed; where it carries a mechanism, declined on one of those three grounds; where its whole content is preference, declined with any reasoning or deferred |

- **The reviewer who raised an item may withdraw it, which closes it at any rung.**

## Review Items

A review item is one thing a reviewer raises on a pull request. Every item has a kind, and a finding
or a question is also attributed to one classification tag.

### Item Kinds

Every item has a `kind`, and the kind decides whether it is rated:

- **`finding`**: a claim about the code, rated on the ladder
- **`question`**: something the reviewer needs answered, rated at the rung its feared answer would
  earn, so a question about a possible data loss never sits below a nit
- **`note`**: an observation that asks for no action; it is off the ladder, carries no rung and no
  badge, and never affects the review's outcome
- **`proposal`**: a suggestion to do something a different way, written only at the developer's
  request on a peer review; it carries no rung and no authority, opens with `[⚪ proposal]`, and
  never affects the review's outcome, per `.rule-library/workflow/code-review.md`

### Classification Tags

- **A classification is a tag naming a type of review that should load a rule**, written as a dotted
  code from the registry in `tooling/monorepo/src/config/classifications.mts`, such as
  `correctness.typing`. It names the review that looks for the problem, never the rule's folder or
  its content.
- **The tags have no order among them.** A tag stands for its node and every descendant.
- **A finding or a question is attributed to exactly one tag of the rule it cites**, chosen from the
  tags the review left active. That tag's node supplies the band and the floor the rating uses.
- **A finding about a plan's or a journal entry's own bookkeeping is attributed to
  `documentation.bookkeeping`, never to `documentation.truth`.** Bookkeeping is a ticked or unticked
  item, a landing note, a status cell, a Files tree, or a rewording that changes no fact about the
  code or the design, and its band is exactly `nit`.
- **`simplicity.complexity` takes a band of exactly `fix`**, so a complexity finding its node's band
  bounds is never a nit, while the other `simplicity` tags keep the root's `nit`.
- **The kind sits beside the tag, never in it.** `question` and `note` are kinds, not review types.

## The Properties an Item Cites

Every finding and question carries the property answers below, likelihood and impact only where it
is a defect. Each property takes one answer from a fixed list, the first answer that applies wins,
apart from `affects`, which takes every value that applies, and the item names the evidence that
selects each answer.

- **A defect is a regression, a bug or unintended behavior.** The model that forms the item judges,
  per item, whether it is one.
- **Only a defect is rated for likelihood and impact.** A convention, style or organization item
  carries neither, and its comment shows a dash for each.

### Likelihood

Likelihood says how likely the failure is to occur, measured against what lies outside the code: the
inputs users send, how developers may use or change the code, timing, latency and concurrency.

| Answer     | Applies when                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `certain`  | The failing input, state or timing is the normal path, so every run of it fails                                                    |
| `likely`   | Real use produces the input, state or timing, or only an assumption holds the failure off and nothing would complain when it broke |
| `possible` | A plausible but unusual input, state or timing produces it                                                                         |
| `rare`     | Only a contrived or coincident case produces it                                                                                    |

- **"Every current call site is safe" is never evidence.** The answer is never read off the current
  state of the code.
- **`likely` holds wherever the assumption lives**, inside the pull request included.
- **A failure that an enforced guarantee holds off is not a finding**: a type, the compiler, a
  failing test, a lint rule or a runtime check.
- **A `latent` finding's likelihood is assessed for the path no caller takes today.**

```text
Disallowed: the current callers are the evidence, so the answer describes the code as it stands.
  likelihood: rare, because "both callers pass a non-empty array today"

Correct: the evidence is what lies outside the code, and nothing enforces the assumption.
  likelihood: likely, because "the array is non-empty only because both callers check first; no
  type or test holds it, and a new caller breaks it without a sign"
```

### Impact

Impact names only a tangible, non-opinionated consequence on an operation, on a developer or user
workflow, or on the product. The consequence is stated as a concrete behavior under named conditions
(load, a slow or dropped network, a race, a retry), and two reviewers who disagree about taste would
still agree that it follows from the code.

- **Complexity, readability, naming, indirection, duplication and a convention broken with no
  failure path are no defect, so they carry no impact.**
- **A finding takes the highest tier either column gives it:**

| Answer     | Users of the product                                                                                                                                                           | Developers and operations                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `critical` | Their data is lost or corrupted, privacy or security is exposed, they are charged wrongly, or the product is unusable                                                          | The build or CI is down for everyone, or a secret leaks                                   |
| `high`     | A main flow fails with no workaround, or silently shows a wrong result                                                                                                         | The build or a CI run breaks with nothing pointing to the cause, or a release cannot ship |
| `medium`   | A recoverable visible error, a flow that works only with a workaround, a repeatable action such as a double submit, or a page measurably slower on a path they use every visit | A frequent command is measurably slower, or a failure becomes undiagnosable               |
| `low`      | A visible cosmetic defect                                                                                                                                                      | A small measurable cost on a path nobody hits often                                       |
| `none`     | No tangible consequence                                                                                                                                                        | No tangible consequence                                                                   |

### Affects, Authority and Verdict

Three further properties qualify the item:

- **`affects`** takes every value that applies, naming who or what the problem reaches:
  - `user`: someone using the product
  - `cost`: AI tokens, CI minutes or cloud spend
  - `ci`: the pipeline and its checks
  - `workflow`: the local tooling a developer works through (hooks, skills, agents, scripts)
  - `codebase`: the conventions, style, organization and maintainability of the code itself
- **`authority`** takes one of these values:
  - `repo`: a rule or a lens landed on `main`, the committed `CLAUDE.md`, lint, typecheck or tests
  - `request`: the developer asked for it in the review's invocation
  - `preference`: anything else, a local rule or a convention not yet landed included
- **`verdict`** is `confirmed`, `latent`, `contested`, `unrefuted` or `refuted`: what a refutation
  of the item established, or its absence, as `code-review` sets.

## The Rung an Item Takes

- **The reviewer states the property answers, and the rung follows from them.** Two reviewers who
  agree on the answers agree on the rung, and a rung stated by hand that disagrees with them is
  wrong.
- **The grid in `FeedbackSeverityGrid` gives a defect its starting rung from impact and
  likelihood.**
- **An item with no likelihood and impact takes its starting rung from its authority, as
  `FeedbackAuthoritySeverities` declares**: `repo` and `request` give `fix`, and `preference` gives
  `nit`. A non-defect never rates above `fix` on its own.
- **Six adjustments then apply, in this order:**
  1. **The source band** clamps the grid's rung. It is the band of the lens that formed the finding;
     else the severity the cited rule declares in `review.severity`; else the band of the attributed
     tag's node. A finding that cites no lens and no rule takes no source clamp.
  2. **The developer's severity request**, given in the review's invocation for a named area, raises
     a finding in that area to at least the requested rung.
  3. **The classification's allowed rungs**, the band of the attributed tag's node, clamp the
     result. A severity the cited rule declares explicitly is never clamped by the node band.
  4. **The always-fix floors** raise a finding in a floor class to at least `FeedbackFloorSeverity`.
     The floor classes are the members of `FeedbackFloor` in
     `tooling/monorepo/src/model/github/reviews/feedback/model.mts`, which the item lists in its
     `floors`; the registry nodes that declare a `floor` correspond to them. A violation of a
     committed rule, a `repo` item with no likelihood and impact, is raised to at least `fix` too,
     even where a classification band such as simplicity's would cap it at `nit`, unless the cited
     rule or the lens declares its own band explicitly, or the attributed tag holds against that
     floor.
  5. **The developer-only cap** caps the rung at `fix` when every value of `affects` is `ci`,
     `workflow` or `codebase`, unless the impact is `critical`, as `FeedbackAffects` declares. An
     item that also affects `user` or `cost` is not capped, and neither is an item with no
     likelihood and impact.
  6. **The classification's floor** raises the result to at least the `floor` the attributed tag's
     node declares in `tooling/monorepo/src/config/classifications.mts`, whatever the band, the
     requested severity or the `affects` cap gave it.
- **`documentation.bookkeeping` holds against the committed-rule floor.** A `repo` bookkeeping
  finding stays `nit`, and a floor class it lists in `floors` still raises it.
- **No refutation verdict moves the rung or keeps a finding from posting**, per _What a Verdict Does
  to the Finding_ in `.rule-library/workflow/code-review.md`.
- **A refuted finding never counts toward the review's outcome.**
- **A `preference` item keeps its rung for display and is left out of the review's outcome.** It is
  a finding or a question, never the `proposal` kind.

## How the Item Set Decides the Event

- **A review requests changes when any open finding or question of `repo` or `request` authority is
  rated `fix` or above.** A question is rated at the rung of its feared answer.
- **Otherwise the review approves.** A `nit`, a `note` and a `preference` item never request
  changes.
- **`FeedbackItems.reviewEvent` in
  `tooling/monorepo/src/model/github/reviews/feedback/feedback-items.mts` computes the event from
  the open items it is passed**, and `code-review/review-submission` sets how and when it is
  submitted.

## Item States and Replies

A finding or a question moves through three states:

| State       | The item is                                                                                                                                              |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open`      | Raised and not yet answered                                                                                                                              |
| `addressed` | Answered with exactly one substate: fixed, with the commit that carries the fix; declined, with its reasoning; or deferred, with the issue that holds it |
| `resolved`  | Closed, following a fix, a decline, a deferral or the reviewer's withdrawal                                                                              |

- **An item's rung limits its substate**: a `blocking` item is never declined or deferred, a `fix`
  item is deferred only where the first or the third ground of
  `.rule-library/workflow/code-review/review-finding-answers.md` holds, and a declined `fix` item is
  resolved only once the reviewer accepts the reasoning.
- **An active item is a finding or a question raised in an inline thread, a review summary body or a
  conversation comment addressed to the answering side, with no reply after its latest message.** A
  `note` is never an active item.
- **Every finding and question gets a reply**, a `nit` included, and every active item is answered
  before a round closes; a `note` takes no reply and holds no merge.
- **No flow that answers feedback or re-reviews finishes or reports a round complete over an active
  item, and none posts over one apart from a review submitted on the developer's own pull request,
  or a pending post there over a pending review already standing**, each of which posts and reports
  the active items that still need replies.
- **A reply that asks a question counts as a reply**, and it is the one form of reply that leaves
  the conversation open. An item counts as answered without its thread being resolved.
- **An item held for the developer's decision holds the round.** The report names the item and its
  question, and never lists it as an aside.
- **A re-review replies to every author reply and question on the reviewer's threads before its
  review posts**: it acknowledges a fix, answers a question or answers a decline. A force argument
  never skips those replies.

```text
Correct: the re-review answers the author's reply on its thread, then its review posts.
  Author: "Declined: the queue already caps the retries. Does that cover your case?"
  Re-review: replies "It does; withdrawn.", then posts its review.

Disallowed: the re-review posts its review over the author's unanswered reply.
  Author: "Declined: the queue already caps the retries. Does that cover your case?"
  Re-review: posts its review, and the author's reply is still the thread's latest message.
```

- **A decline carries its reasoning, a fix links the commit that carries it, and a deferral names
  the issue.**
- **A pull request never merges with an `open` finding or question.**
- **Who resolves a thread is `code-review/re-review-rounds`'s**, under _The Reviewer Resolves the
  Thread_.

```text
Correct: the reply names the substate and what backs it.
  "Fixed in 4f2c1ab: the cursor is read after the null check now."
  "Declined: the value comes from our own enum, so the cast cannot see an untrusted value."
  "Deferred to the issue that tracks the retry budget, which now names this call site."

Disallowed: the reply closes the item with nothing a reviewer can check.
  "Good point, will do."
```
