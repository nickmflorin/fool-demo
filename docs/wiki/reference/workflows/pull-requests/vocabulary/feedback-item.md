# Feedback Item

A feedback item is one thing a reviewer raises on a pull request, typed in
`tooling/monorepo/src/model/github/reviews/feedback/schemas.mts`. `FeedbackDraftSchema` validates an
item as it is drafted, before any severity is rated, and `FeedbackItemSchema` validates it once
`FeedbackDraft.classified` has rated it. Rating adds a `severity` to a finding and a question and
passes a note through as it was drafted.

## The Fields of an Item

Each schema is a union with one member per item kind, discriminated by `kind`, so a field is present
only on the kinds that carry it. `yarn docs:vocabulary` generates the field and kind columns from
`FeedbackItemSchema`, and the meaning column from
`tooling/monorepo/src/config/vocabularies/feedback-item.mts`:

<!-- generated: feedback-fields -->

| Field            | Carried by                                | Meaning                                                                                                                                                                 |
| ---------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `affects`        | `finding`, `question`                     | What bears the consequence, one or more values and none repeated                                                                                                        |
| `authority`      | `finding`, `question`                     | What grounds the item, one of the authorities on [Finding Properties](./finding-properties.md)                                                                          |
| `body`           | `finding`, `question`, `note`, `proposal` | The item's full text                                                                                                                                                    |
| `classification` | `finding`, `question`                     | The classification tag the item is attributed to, where it names one                                                                                                    |
| `failingInput`   | `finding`, `question`                     | Whether the item names a concrete input on which the code fails                                                                                                         |
| `floors`         | `finding`, `question`                     | The floor classes the item falls in, which may be none                                                                                                                  |
| `id`             | `finding`, `question`, `note`, `proposal` | The id its producer gave the item, which a duplicate relation names, where it carries one                                                                               |
| `kind`           | `finding`, `question`, `note`, `proposal` | What the item is, which selects the other fields it carries                                                                                                             |
| `line`           | `finding`, `question`, `note`, `proposal` | The line the item is anchored to, where it names one                                                                                                                    |
| `path`           | `finding`, `question`, `note`, `proposal` | The file the item is anchored to                                                                                                                                        |
| `questionable`   | `finding`, `question`, `note`, `proposal` | One line on why the review doubts the item, shown beside it where it is posted                                                                                          |
| `rating`         | `finding`, `question`                     | How serious the consequence is once the failure occurs (impact) and how likely the failure is to occur (likelihood), together, present only for a defect                |
| `relation`       | `finding`, `question`                     | The rule, lens or classification the item duplicates or contradicts, where a converter states one                                                                       |
| `relationToLead` | `finding`, `question`, `note`, `proposal` | Whether the item is moot once the review's direction-setting ask is adopted, holds either way, or is the lead's own inline comment, where the review has a lead section |
| `rule`           | `finding`, `question`                     | The rule the item cites, where it cites one                                                                                                                             |
| `severity`       | `finding`, `question`                     | The rung `FeedbackDraft.classified` rated the item at, present only once it is rated                                                                                    |
| `sources`        | `finding`, `question`, `note`, `proposal` | Every producer the item is attributed to, at least one                                                                                                                  |
| `suggestion`     | `finding`, `question`, `note`, `proposal` | The exact code that replaces the lines the item is anchored to, never prose, shown in a brief rendering                                                                 |
| `summary`        | `finding`, `question`, `note`, `proposal` | One line stating the item                                                                                                                                               |
| `verdict`        | `finding`, `question`                     | The standing the item holds with respect to refutation                                                                                                                  |

<!-- /generated -->

## The Sources of an Item

An item lists at least one source under `sources`, so an item formed from several posts names each
of them. `FeedbackSourceSchema` in `tooling/monorepo/src/model/github/reviews/feedback/model.mts`
types a source as the identity that formed the item, the kind of producer it is and, where one
exists, a link to the review or the comment. `FeedbackSourceKind` declares the producer kinds:

<!-- generated: feedback-source-kinds -->

| Source kind   | Meaning                                                              |
| ------------- | -------------------------------------------------------------------- |
| `bot`         | An automated reviewer account, such as Copilot                       |
| `built-in`    | Claude Code's built-in `/code-review` command                        |
| `human`       | A person reviewing the pull request                                  |
| `own`         | One of this repository's own reviewers or lenses                     |
| `request`     | The developer, asking for the item directly with no review behind it |
| `third-party` | A skill from outside this repository                                 |
| `unknown`     | A producer whose kind cannot be determined                           |

<!-- /generated -->

## How an Item Renders in a Review

A posted finding or question opens its comment with its severity badge and bracketed groups for
affects, likelihood and impact, each badged from `FeedbackAffectBadges`, `FeedbackLikelihoodBadges`
and `FeedbackImpactBadges` in `tooling/monorepo/src/config/pull-requests/feedback/rating.mts`, with
a dash where a value is absent.

`RenderedReview` in `tooling/monorepo/src/model/github/reviews/feedback/rendered-review.mts` renders
one HTML table per non-empty section. In the Other feedback section each item takes two rows: the
first holds the short fields under an Item cell that spans both rows, and the second holds the
location and the summary across the full width. An item in an inline section takes one row, because
its comment carries the rest. The Item, Severity, Affects, Likelihood, Impact, Source, New,
Addressed and Replied cells carry the `nowrap` attribute and never wrap, while the Type cell and the
detail row wrap. A cell that lists several values, Source or Affects, holds one value per line,
separated by `<br>` rather than commas.

## The Lifecycle of an Item

The review ledger in `tooling/monorepo/src/model/github/reviews/ledger/` records each item a review
round forms, from the round that drafts it until it closes, and a posted item then carries the state
of the conversation on its comment. The ledger's enums declare every state: `PendingState` and
`ClosedState` the item's, and `ReplyStateKind`, `AddressedKind` and `ResolvedFrom` the reply's.
[Feedback Classification](../../../../practices/workflow/feedback-classification.md) sets the review
convention the reply states record.

### The Ledger States of an Item

An item holds a `PendingState` while it can still be posted, and a move that `ItemMoveSources` in
`tooling/monorepo/src/model/github/reviews/ledger/transitions.mts` allows takes it from one state to
the next. `LedgerTransitions` returns an `IllegalTransition` for a move its source state does not
allow, and for `start-posting` on an item whose origin is `human`. The diagram shows each move by
its `ItemMove` name, after `add-items`, the round move that drafts an item:

```text
add-items ─▶ drafted ───── start-posting ─────▶ posting ───── join-pending ─────▶ on-github-pending
              ▲ │                                  │                                  │   │
              │ └─ withhold ─▶ withheld            │                                  │   │ post
              │                   │                │                                  │   │
              ├───── release ─────┘                │                                  │   │
              │                                    │                                  │   │
              └─────────────────── rebuild ────────┼──────────────────────────────────┘   │
                                                   │                                      │
                                                   └──────────────── post ───────────────▶┤
                                                                                          ▼
                                                                                        posted
```

Six kinds of change move an item outside the drawn arrows:

- **The closing moves**: `defer`, `drop` and `fix-before-post` close a `drafted` or `withheld` item
  as `deferred-to-follow-up`, `dropped` or `fixed-before-post`
- **`fold-in`**: superseding a round carries its `drafted` and `withheld` items into the later
  round, each in the state it held
- **Closing the rounds**: closing them on a merged or closed pull request withholds every `drafted`
  item with the reason `merged`
- **`remove-from-body`**: an edit of a review's body that drops a repeated row closes each `posting`
  or body-only `posted` item the row carried as `dropped` with the reason `deleted-on-github`, and
  removes its stored body
- **A recorded comment delete**: deleting a comment through the posting route closes the item that
  carried it, pending or posted, the same way
- **A reconcile**: brings items in line with what GitHub holds, in these ways:
  - it adopts the comment GitHub holds for a `posting` item, and returns a `posting` item with no
    counterpart past the posting bound to `drafted`
  - it closes an `on-github-pending` item whose review was submitted as `posted`
  - it returns every `on-github-pending` item of a pending review that is gone to `drafted`
  - an item whose comment alone is gone either returns to `drafted`, where a rebuild explains it, or
    closes as `dropped` with the reason `deleted-on-github`
  - a `posted` item whose located comment is gone closes the same way where the snapshot is
    complete, holding every comment of every submitted review across every page and author, and
    stays as it was where the snapshot is incomplete
  - it adopts, for a `drafted` item, the comment that matches it by content and anchor, reclaiming
    one that only a human item claims: a comment in a pending review joins the item to that review
    as `on-github-pending`, and one in a submitted review closes it as `posted`, with an
    `adopted-from-outside-review` event where that review is not the round's own

### The Reply States of a Posted Item

A posted item's `replyState` records where the conversation on its comment stands. The `post` move
closes an item with `replyState` set to `null`, and each reconcile replaces the value with the reply
state the comment carries in the GitHub snapshot it reads, reporting `thread-state-changed` where a
stored state differs. The ledger checks no order among the states. The tree shows the value and the
field each state carries:

```text
replyState
├── null                     set by the post move, until a reconcile reads the thread
├── open
├── addressed                substate.kind names how the author answered
│   ├── fixed                substate.commit, the commit that carries the fix
│   ├── declined             substate.reasoning
│   └── deferred             substate.link, the issue or pull request that holds it
└── resolved                 from: fixed, declined, deferred or withdrawn
```

The ledger's readiness query reads every posted item whose comment it located, whichever round
posted it and whether or not that round was submitted, and answers with the least ready among them.
It counts an `addressed` or `resolved` item as answered, an `open` one as not, and a `null` one as
unknown. A posted item with no location is a row of a review's Other feedback table, which has no
comment and so no reply state: it is ready where a reply names its row id, in the agent reply marker
or in its text, and not ready otherwise. A posted item whose comment was deleted on GitHub stops
counting once a reconcile reads a complete snapshot, because that reconcile closes it as `dropped`.
The table shows the answer for two submitted rounds, each with one posted item:

```text
round 1 item                     round 2 item     readiness
open                             resolved         not-ready
addressed                        resolved         ready
row, a reply names its id        resolved         ready
row, no reply names its id       resolved         not-ready
null, located                    resolved         unknown
```

#### A Posted Item Whose Comment Has Left the Snapshot

A reconcile closes a posted item whose located comment is absent from the snapshot only where the
snapshot is marked complete, meaning its reader listed every comment of every submitted review. A
partial read omits comments that still exist, so closing on absence from one would turn an open
thread into a false `ready`:

```text
snapshot                comment listed   reconcile result
complete                no               item closed as dropped, comment-missing reported
not marked complete     no               item and readiness unchanged
```

### What a Reconcile Reads From the Snapshot's Head and State

The snapshot's patch id is null where the pull request's head is not fetched locally. A reconcile
then skips the head-moved step, which compares the head with the one the latest round reviewed, and
the result reports the head as not compared.

A pull request that GitHub reports as closed or merged has its ledger closed locally by the
reconcile, and the result reports the ledger as closed.
