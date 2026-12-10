# Review State

`ReviewState` in `tooling/monorepo/src/model/github/reviews/review-state/review-state.mts` decides
what a review round may do, from the state of the pull request and of the viewer's own review on it.
`ReviewState.of` takes one `ReviewStateInput`, and the instance's `plan` is a `ClassifiedRoundPlan`:
the round's action, with the withhold reason or the review event that some actions carry, and on a
refusal the `PreflightRefusal` that explains it. `ReviewStateInput` is typed in
`tooling/monorepo/src/model/github/reviews/types.mts`, and `ClassifiedRoundPlan` in
`tooling/monorepo/src/model/github/reviews/preflight/types.mts`.

## The Facts the Classifier Reads

`ReviewStateInput` is a union whose members each carry only the facts their branch of the decision
reads, so a combination no branch reads, such as a findings tier on a merged pull request, does not
compile. The facts are these:

- **`pullRequest`**: the stage of the pull request, a `PullRequestState`
- **`pending`**: what the viewer's pending review holds, a `ViewerPending`
- **`verdict`**: the standing verdict of the viewer's own review, a `ViewerVerdict`, or `null` where
  the viewer has submitted none
- **`isOwnPullRequest`**: whether the pull request is the viewer's own
- **`headMoved`**: whether the pull request's head moved since the viewer's review
- **`isReady`**: whether the author is ready for a re-review
- **`isForced`**: whether the round was asked to run regardless
- **`findings`**: the highest severity among the findings the round produced, a `FindingsTier`

## How the Classifier Chooses a Plan

The classifier branches on the pull request's stage, then on the pending review, then on the
verdict, and last on the head, the readiness, the force and the findings. The tree shows every
branch and the plan it ends in, with each fact named as `ReviewStateInput` names it:

```text
ReviewState.of(input).plan
├── pullRequest: closed or merged ──────────────────────▶ route-to-issue-or-reply
└── pullRequest: draft or open
    ├── pending: review-items ──────────────────────────▶ extend-pending
    ├── pending: human-notes
    │   ├── isOwnPullRequest ───────────────────────────▶ ledger-only (own-notes-stand)
    │   └── not isOwnPullRequest ───────────────────────▶ refuse {human-notes-pending}
    └── pending: none
        ├── pullRequest: draft
        │   ├── verdict: null ──────────────────────────▶ first-round
        │   └── any other verdict
        │       ├── isForced ───────────────────────────▶ the plan of an open pull request
        │       └── not isForced ───────────────────────▶ refuse {verdict-on-draft}
        └── pullRequest: open
            ├── verdict: null ──────────────────────────▶ first-round
            ├── verdict: DISMISSED_STALE
            │   ├── isForced or isReady ────────────────▶ re-review-round
            │   └── neither
            │       ├── headMoved ──────────────────────▶ refuse {head-moved-not-ready}
            │       └── not headMoved ──────────────────▶ refuse {dismissed-not-ready}
            ├── verdict: APPROVED with headMoved
            │   ├── isForced or isReady ────────────────▶ re-review-round
            │   └── neither ────────────────────────────▶ refuse {head-moved-not-ready}
            ├── verdict: APPROVED without headMoved
            │   ├── findings: blocking ─────────────────▶ supersede-approval [REQUEST_CHANGES]
            │   ├── findings: fix ──────────────────────▶ ask
            │   └── findings: nit or none ──────────────▶ withhold (approval-stands)
            └── verdict: CHANGES_REQUESTED
                ├── isReady
                │   ├── findings: blocking or fix ──────▶ request-changes [REQUEST_CHANGES]
                │   └── findings: nit or none ──────────▶ approve-or-ask
                └── not isReady
                    ├── headMoved
                    │   ├── isForced ───────────────────▶ re-review-round
                    │   └── not isForced ───────────────▶ refuse {head-moved-not-ready}
                    └── not headMoved
                        ├── findings: blocking ─────────▶ supplement-blocking [REQUEST_CHANGES]
                        ├── findings: fix or nit
                        │   ├── isForced ───────────────▶ request-changes [REQUEST_CHANGES]
                        │   └── not isForced ───────────▶ withhold (not-ready)
                        └── findings: none ─────────────▶ withhold (not-ready)
```

Each arrow ends at the plan's `action`. A name in parentheses is the plan's `reason`, a
`WithholdReason`, a name in square brackets is its `event`, a `ReviewEvent`, and a name in braces is
its `refusal`, a `PreflightRefusal`. The `route-to-issue-or-reply` plan carries no reason: the
review ledger withholds a merged or closed pull request's drafted items with the reason `merged`
when it closes their rounds. A pull request closed unmerged and then reopened can start a new review
round.
