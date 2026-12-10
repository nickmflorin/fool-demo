# Severity

A review item's severity is its rung on the severity ladder, and the rung decides whether the item
requests changes. `FeedbackSeverities` in
`tooling/monorepo/src/config/pull-requests/feedback/rating.mts` declares the rungs from the least to
the most serious, and `FeedbackSeverityBadges` declares the badge a review comment carries for each
rung. A finding and a question carry a severity, and a note carries none.

## The Severity Ladder

The table lists every rung from the most to the least serious, with the badge that labels it.
`yarn docs:vocabulary` generates the rung and badge columns from the two constants, and the meaning
column from `tooling/monorepo/src/config/vocabularies/severity.mts`:

<!-- generated: severity-ladder -->

| Severity   | Badge         | Meaning                                                                         |
| ---------- | ------------- | ------------------------------------------------------------------------------- |
| `blocking` | [🔴 blocking] | A failure serious enough that the pull request does not merge until it is fixed |
| `fix`      | [🟠 fix]      | A failure path or a measurable cost the author is expected to address           |
| `nit`      | [🔵 nit]      | A small improvement that never affects the review's outcome                     |

<!-- /generated -->

## How a Severity Decides the Review Event

`FeedbackItems.reviewEvent` in
`tooling/monorepo/src/model/github/reviews/feedback/feedback-items.mts` requests changes when any
finding or question of `repo` or `request` authority is rated `fix` or above, and approves
otherwise. A note never counts toward the event, and an item of `preference` authority keeps its
rung for display without counting toward it. A proposal item carries no rung and never counts toward
the event either. The authorities are defined on [Finding Properties](./finding-properties.md).

## How an Item Closes at Each Rung

No code holds how an item may close at each rung. That is a review convention, and
[Feedback Classification](../../../../practices/workflow/feedback-classification.md) sets it.
