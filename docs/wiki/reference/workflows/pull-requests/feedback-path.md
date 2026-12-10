# A Feedback Item's Path to GitHub

This page follows a review, a reply, a conversation comment and an edit from the skill that produces
it to the pull request. Every one of them goes out through one recorded posting route, which writes
the payload to the pull request's review ledger before the call and the outcome after it, so the
review-write gate can tell a write the route made from any other. The terms a review uses (a
feedback item, its severity, its classification) are the [vocabulary](./vocabulary/index.md), and
which skill calls which is the [Pull Request Skill Map](./skill-map.md).

## The Posting Commands

A feedback write a skill makes goes through one of the route's commands:

| Command             | Skill                  | Posts                                                                  |
| ------------------- | ---------------------- | ---------------------------------------------------------------------- |
| `submit-review`     | `pr-submitting-review` | One review, with its body and inline comments, or holds it             |
| `pr-feedback`       | `pr-feedback`          | One reply on a thread, one conversation comment or one edit            |
| `repair-duplicates` | `pr-submitting-review` | The removal of each duplicate of the account's own write, or a pointer |

The session's feedback writes reach GitHub through `gh`, because `.mcp.json` excludes the GitHub
Model Context Protocol (MCP) tools that write feedback, and the `review-write-gate` hook reads every
`Bash` call that writes to a pull request. `submit-review` renders the body from typed items and
never forms a finding, and `pr-feedback` posts the body exactly as given, with a hidden agent-reply
marker appended. [The `pr-submitting-review` Skill](../../ai/skills/pr-submitting-review.md)
describes the first command's state machine.

## The Path, Drawn

A review's findings and a one-off write take two branches of one path. The diagram shows both, with
each arrow pointing the way the item moves:

```text
pr-reviewer, pr-rule-reviewer           correctness source: /code-review, or a captured
  the rules part and the lens part      third-party or built-in review
        │                                         │
        │                                         ▼
        │                               feedback-triager, classify mode: typed drafts
        │                                         │
        ▼                                         ▼
compose-review: one item list, lens over rules over correctness, interwoven
        │
        ▼
submit-review: reconcile the ledger with GitHub, read the review state, render the review
        │
        ├── a draft, or --post pending ──▶ held as a pending review
        ├── --post none ──────────────────▶ stored in the ledger, nothing posted
        ▼
record the payload in the ledger ──▶ review-write gate ──▶ GitHub ──▶ record the outcome
                                           ▲
pr-feedback reply, comment or edit ──▶ record the payload in the ledger
```

Three parts of the designed path are not built:

- **A dedupe of new findings against the threads already on the pull request**: (planned)
- **A gate that refuses a review post while the round's composition is incomplete**: (planned)
- **A hidden state marker written after each post**: (planned)

## Our Own Review Run

A `pr-reviewing` run produces all three parts of one review and posts it through `submit-review`.
The built-in `/code-review` runs on the pinned head and never with `--comment`, so it posts nothing
of its own. The diagram follows one pull request:

```text
pr-reviewing: resolve, detect earlier rounds, pin the head, write the corpus chunks
  │
  ├──▶ pr-reviewer and pr-rule-reviewer ──▶ the rules part and the lens part ──────┐
  │                                                                                │
  └──▶ /code-review on the pinned head                                             │
         │                                                                         │
         ▼                                                                         │
       feedback-triager, classify mode ──▶ typed drafts                            │
         │  pr-finding-refuter per draft, with --refute                            │
         ▼                                                                         │
       compose-review ◄────────────────────────────────────────────────────────────┘
         │  records the composed step in the session's review procedure log
         ▼
       audit the earlier comments, present, hand to pr-peer-reviewing or pr-self-reviewing
         │
         ▼
       submit-review: the review state, then the round's composition in the review ledger
         │
         ▼
       review-write gate: no capture holds the pull request ──▶ GitHub
```

The mode decides what `submit-review` does with the review once its state allows a post:

| The pull request          | Default outcome | Event                                                                   |
| ------------------------- | --------------- | ----------------------------------------------------------------------- |
| Another author's, open    | Submitted       | The one the findings derive, approve or request changes, or a named one |
| Another author's, a draft | Held, pending   | Chosen now, and submitted once the pull request is marked ready         |
| The developer's own       | Submitted       | `COMMENT`, since GitHub refuses a verdict on one's own pull request     |

The rules a submission follows are argued in
[Every Review Is Submitted With a Verdict](../../../practices/workflow/code-review.md#every-review-is-submitted-with-a-verdict)
and the sections beside it.

## A Third-Party or Built-In Review Run

A review skill other than `pr-reviewing` runs as written, and its findings reach GitHub only as the
correctness part of one composed review. `review-routing` opens a capture when the developer types
the skill's command or a `Skill` call names it, and the gate refuses each review post the skill
attempts while the capture holds:

```text
the developer types /<skill> <pr>, or a Skill call names a review skill
  │
  ▼
review-routing: opens a capture and names the command that composes it
  │
  ▼
the skill runs as written
  │
  ├── tries to post a review ──▶ review-write gate: refused, and under deny the call's input
  │                              is saved to the capture store
  ▼
its findings return as text
  │
  ▼
pr-reviewing <pr> --code-review=captured ──▶ Our Own Review Run, with the capture as the
                                             correctness source
```

Inside a `pr-reviewing` review already running, the capture joins that review's correctness part. A
turn that ends with the capture never composed is held once by `review-procedure`, which names the
command, and the next `Stop` closes the capture as discarded, with nothing posted. Where no capture
can be opened, because the call names no session, `review-routing` refuses the call under `deny` and
names `pr-reviewing` instead.

A third-party or built-in review runs under the capture `review-routing` opens, and the capture
either reaches `pr-reviewing --code-review=captured` before the turn ends or is held once and closed
as discarded:

<!-- generated: flow review.capture -->

```mermaid
---
title: "A third-party or built-in review"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_review_capture["review-routing"]
    review_capture["review-routing opens a capture; the write gate refuses and saves each review post while it holds"]
    review_captured{{"Is the capture composed before the turn ends?<br/><i>hook decides</i>"}}
    review_leaf_discard("Held once, then closed as discarded: nothing is posted")
  end
  review_e_third(["Run /code-review or a third-party review on a pull request"])
  ghost_review_round["The review round and its state"]
  review_e_third --> review_capture
  review_capture --> review_captured
  review_captured -->|"yes: pr-reviewing --code-review=captured"| ghost_review_round
  review_captured -->|"no"| review_leaf_discard
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  class review_e_third entry
  class review_capture step
  class review_captured decision
  class review_leaf_discard leaf
  class ghost_review_round ghost
  style flow_review_capture fill:#f5f3ff,stroke:#c4b5fd,color:#1e293b
  linkStyle 0,1,2,3 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [The review round and its state](skill-map.md#the-review-round-and-its-state)
- **Reached from**: [Replying, and the answered check](#a-one-off-reply-comment-or-edit)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## A One-Off Reply, Comment or Edit

A one-off write never forces a review: it goes through `pr-feedback`, and no review-level hold
applies to it. The gate classes each write by its tool and method, and each class meets one rule:

| Class            | The calls                                                  | What the gate does                                                                                      |
| ---------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `review`         | A review created or submitted                              | Refuses it while a capture covers the pull request and the ledger has not recorded it, otherwise passes |
| `review-comment` | A comment added to a pending review                        | The same as a review                                                                                    |
| `reply`          | A reply on an existing thread                              | Refuses it where the ledger has not recorded it, naming `pr-feedback reply`                             |
| `comment`        | A conversation comment                                     | Refuses it where the ledger has not recorded it, naming `pr-feedback comment`; a command comment passes |
| `edit`           | An edit of a posted comment or review body                 | Refuses it where the ledger has not recorded it, naming `pr-feedback edit`                              |
| `comment-delete` | A REST delete of a review or conversation comment          | Refuses it when run by hand, naming `repair-duplicates`                                                 |
| `maintenance`    | A thread resolved or reopened, or a pending review deleted | Passes                                                                                                  |

A reply, a comment or an edit the ledger records meets one more check, on its recorded state:

- **Posted already**: refused as a second copy
- **Still posting, or with an unknown outcome**: refused, naming the `pr-feedback` subcommand and
  its `--confirmed-absent` flag for use once the pull request shows the earlier post did not land
- **Failed**: passes, so the write can be tried again

The gate refuses under `deny`, its default, and `warn` lets the call through with the reason as
context. A command comment is one such as `/reviewing`, which tooling on GitHub acts on.

A reply passes the review-write gate and posts on the item's own surface, and the answered check
then holds the round while any active item lacks a reply and completes it once none does:

<!-- generated: flow review.answer -->

```mermaid
---
title: "Replying, and the answered check"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_review_answer["pr-feedback"]
    review_oneoff{{"Review-write gate: is a reply, comment or edit recorded, and does a capture hold a review post?<br/><i>hook decides</i>"}}
    review_reply[/"A reply on the item's own surface through pr-feedback: fixed in a commit, declined with the mechanism, or answered<br/><i>via the feedback pipeline</i>"/]
    review_answered{{"Answered check: does any active item still lack a reply?<br/><i>script decides</i>"}}
    review_leaf_held("The round is held: the report names the item and its question")
    review_w_ready[/"A /ready-to-re-review comment (planned)<br/><i>via the feedback pipeline</i>"/]
    review_leaf_done("The round is complete")
    review_w_resolve[/"A fixed self-review or bot thread is resolved; a person's stays open<br/><i>via github</i>"/]
    review_leaf_direct("A review the developer named outside a review skill posts directly, unless a capture holds")
  end
  review_e_reply(["Reply to this comment"])
  ghost_review_capture["A third-party or built-in review"]
  ghost_review_post["Posting by mode"]
  review_e_reply --> review_oneoff
  review_oneoff -->|"a reply, a comment or an edit: formatted, with no review-level hold"| review_reply
  review_reply --> review_answered
  review_answered -->|"yes"| review_leaf_held
  review_answered -.->|"no, after addressing"| review_w_ready
  review_w_ready -.-> review_leaf_done
  review_reply -->|"a fixed self-review or bot thread"| review_w_resolve
  review_oneoff -->|"a review or review comment with no capture holding"| review_leaf_direct
  review_oneoff -->|"a review post while a capture holds: refused and saved"| ghost_review_capture
  review_answered -->|"no, after addressing: the report closes on the ledger"| review_leaf_done
  review_answered -->|"no, on a refused review: submit-review runs again"| ghost_review_post
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class review_e_reply entry
  class review_oneoff,review_answered decision
  class review_reply,review_w_ready,review_w_resolve write
  class review_leaf_held,review_leaf_done,review_leaf_direct leaf
  class ghost_review_capture,ghost_review_post ghost
  class review_w_ready planned
  style flow_review_answer fill:#f5f3ff,stroke:#c4b5fd,color:#1e293b
  linkStyle 0,1,2,3,6,7,8,9,10 stroke:#334155,stroke-width:1.3px
  linkStyle 4,5 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [A third-party or built-in review](#a-third-party-or-built-in-review-run),
  [Posting by mode](skill-map.md#posting-by-mode)
- **Reached from**:
  [Following up what a pull request left](landing-and-merging.md#following-up-what-a-pull-request-left)
  (planned), [The review round and its state](skill-map.md#the-review-round-and-its-state),
  [Addressing feedback](skill-map.md#the-addressing-flow),
  [Posting by mode](skill-map.md#posting-by-mode)
- **Uses**: [The feedback pipeline](../index.md#the-feedback-pipeline)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Duplicate Posts

A write can still reach a pull request twice, as where a retried post had landed the first time, so
the route removes the repeated copy as soon as a duplicate is noticed, without a question. The
diagram shows the three points that catch one, each arrow pointing the way the work moves:

```text
submit-review ── fold the round's repeated items ──▶ post ──▶ read back, repair the review's duplicates
pr-feedback post, or a read of the pull request ──▶ duplicate noticed ──▶ repair-duplicates
```

`submit-review` reports the items it folded as `foldedDuplicates` and its read-back as `duplicates`,
with what it repaired and what it reported, which is a failed repair or a duplicate elsewhere that
repeats the posted review. Every other duplicate is the `repair-duplicates` command's, which
[Repairing a Duplicate Post](../../ai/skills/pr-submitting-review.md#repairing-a-duplicate-post)
describes. Both compare only the account's own writes, rewrite a review's body or delete a comment
through the recorded route, and rewrite to a one-line pointer at the kept copy what they cannot
delete: a repeated submitted review, and a repeated comment a later message follows. A duplicate is
never repaired with a hand-run `gh` call, and the gate refuses a hand-run comment delete in its
`comment-delete` class.

## The Review Ledger

Each pull request's review ledger records the rounds, the composition of each round and every
payload the route posted, and the gate and both commands read it. It drifts from GitHub where a
write lands outside the route, so two things bring it level:

- **`pr-reconciling-reviews`**: its `reconcile-reviews` command levels a pull request's ledger with
  GitHub, and posts, creates and deletes nothing
- **The `reconcile-review-ledgers` hook**: at a session start, and after a call that writes review
  feedback, it starts the reconciliation of the stale ledgers

Reconciling the review ledgers levels each ledger with GitHub, and reports a ledger it could not
level with nothing changed:

<!-- generated: flow review.reconcile -->

```mermaid
---
title: "Reconciling the review ledgers"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_review_reconcile["pr-reconciling-reviews"]
    review_recon_run["reconcile-reviews levels each ledger with GitHub; it posts, creates and deletes nothing<br/><i>reconcile-reviews</i>"]
    review_recon_out{{"Was the ledger brought level?<br/><i>script decides</i>"}}
    review_recon_leaf_level("Level: unsettled writes are named, and a merged or closed one is closed locally")
    review_recon_leaf_report("Absent, quarantined, read-only, busy, failed or skipped: reported, nothing changed")
  end
  review_e_reconcile(["Reconcile the review ledgers"])
  review_e_reconcile --> review_recon_run
  review_recon_run --> review_recon_out
  review_recon_out -->|"yes"| review_recon_leaf_level
  review_recon_out -->|"no"| review_recon_leaf_report
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  class review_e_reconcile entry
  class review_recon_run step
  class review_recon_out decision
  class review_recon_leaf_level,review_recon_leaf_report leaf
  style flow_review_reconcile fill:#f5f3ff,stroke:#c4b5fd,color:#1e293b
  linkStyle 0,1,2,3 stroke:#334155,stroke-width:1.3px
```

- **Outside events**: A review is written to a pull request with a ledger, or a session starts with
  stale ledgers: noticed by [Reconciling the review ledgers](#the-review-ledger) · the
  reconcile-review-ledgers hook
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

The view [Addressing Feedback, Replying and Reconciling](./diagrams/addressing-pr-feedback.svg) of
the flow web draws both, and [Shared Services](../diagrams/shared-services.svg) draws the pipeline's
decisions.
