<!-- cspell:ignore noround noaddr verifyq moveq -->

# Pull Request Skill Map

This page draws how the committed pull request skills call one another, the agents they launch and
the scripts they run, and names the hooks that act on those calls. Each skill's `SKILL.md` carries
its steps, and the [skill reference pages](../../ai/skills/index.md) describe what one skill does,
so this page carries only the calls between them. The [flow web](../flow-web/index.md) draws the
same flows step by step, beside the steps that are only planned.

## Where a Request Enters

No skill sits above every pull request flow: the developer's request names the skill that takes it,
and that skill calls the rest. Each request enters at one skill:

| The request                                      | Skill                                                              | Where its calls are drawn                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Review a pull request, a teammate's or your own  | `pr-reviewing`, which `/review-pr` forwards to with every argument | [The Review Flow](#the-review-flow)                                                    |
| Address the feedback on a pull request           | `pr-addressing`                                                    | [The Addressing Flow](#the-addressing-flow)                                            |
| Post one reply, conversation comment or edit     | `pr-feedback`                                                      | [A Feedback Item's Path to GitHub](./feedback-path.md#a-one-off-reply-comment-or-edit) |
| Submit or hold a review whose findings are typed | `pr-submitting-review`                                             | [A Feedback Item's Path to GitHub](./feedback-path.md#our-own-review-run)              |
| Bring review ledgers level with GitHub           | `pr-reconciling-reviews`                                           | [A Feedback Item's Path to GitHub](./feedback-path.md#the-review-ledger)               |
| Remove a duplicate of the account's own write    | `pr-submitting-review`, through its `repair-duplicates` command    | [A Feedback Item's Path to GitHub](./feedback-path.md#duplicate-posts)                 |
| Fix CI, watch CI, or make the branch green       | `pr-fixing-ci`, `pr-watching-ci`, `local-verifying`                | [The CI and Verification Flow](#the-ci-and-verification-flow)                          |
| Rebase one pull request or a stack               | `pr-rebasing`                                                      | [Stacking and Rebasing](./stacking-and-rebasing.md)                                    |
| Split a branch into several                      | `pr-splitting-branches`                                            | [Splitting a Branch](#splitting-a-branch)                                              |
| Merge one pull request, or land it               | `pr-merging`, `pr-landing`                                         | [Landing and Merging](./landing-and-merging.md#how-the-skills-delegate)                |
| Act on several pull requests at once             | `pr-managing`                                                      | [Several Pull Requests](#several-pull-requests)                                        |
| Find where the developer is needed               | `pr-surveying`                                                     | [Where the Developer Is Needed](#where-the-developer-is-needed)                        |
| Create an integration branch and repoint at it   | `integration-branch`                                               | [Creating an Integration Branch](#creating-an-integration-branch)                      |

## The Review Flow

`pr-reviewing` is the front half every review shares: it pins each head, launches the readers and
the correctness source, composes one review and hands it to the skill for the pull request's mode.
Several pull requests go to `pr-managing`, which runs every review under one plan. The diagram shows
one pull request, with each arrow pointing at what is called:

```text
pr-reviewing <pr>
│
├──▶ pr-reviewer agent
│    ├──▶ pr-lens-reviewer agent, one per focus area the diff selects
│    └──▶ pr-finding-refuter agent, one per finding, only with --refute
├──▶ pr-rule-reviewer agent, one per slice of a rule corpus too large for one reader
├──▶ correctness source: /code-review on the pinned head, never with --comment,
│    │                   or the capture of a third-party or built-in review
│    └──▶ feedback-triager agent, classify mode: the source's output as typed drafts
│         └──▶ pr-finding-refuter agent, one per draft, only with --refute
│
├──▶ compose-review script: the rules, lens and correctness parts as one item list
│
├── peer ──▶ pr-peer-reviewing ──▶ submit-review script ──▶ GitHub
│
└── self ──▶ pr-self-reviewing ──▶ submit-review script ──▶ GitHub
                               └──▶ pr-addressing --self, unless --no-address
```

### The Review Round and Its State

A review round starts when a review is asked for, or when the author replies or re-requests the
review. The round ends early where the pull request gives it nothing to do: a refused round posts
nothing, a rebase alone re-anchors the items at the next post, and a merged or closed pull request
gets no review while its items are withheld in the review ledger. On a peer's open pull request that
carries no `/reviewing` comment yet, the round first posts one. The check of what the review state
allows is (planned).

The views [Reviewing](./diagrams/reviewing-pr.svg) and
[Shared Services](../diagrams/shared-services.svg) of the flow web draw the round's decisions. The
round's own steps are drawn below:

<!-- generated: flow review.round -->

```mermaid
---
title: "The review round and its state"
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
  subgraph flow_review_round["pr-reviewing"]
    review_start["pr-reviewing resolves the pull request and its mode, detects an earlier round and pins the head"]
    review_state{{"What does the review state allow? (planned)<br/><i>script decides</i>"}}
    review_leaf_withheld("Nothing posts: findings are withheld in the ledger, and only a new blocking one posts alone")
    review_leaf_refused("The round is refused, and nothing posts")
    review_leaf_noround("A rebase only: nothing is reviewed or posted, and the items re-anchor at the next post")
    review_leaf_merged("Merged or closed: no review; the items are withheld in the ledger")
    review_w_chip[/"A /reviewing comment on a peer's open pull request with no chip; a failure is swallowed<br/><i>via the feedback pipeline</i>"/]
    review_leaf_stop("Stopped before any agent: a deep conflict, only generated files or a corpus past its ceiling")
  end
  review_e_review(["Review pull request N"])
  review_e_self(["Review my own pull request<br/><i>pr-self-reviewing</i>"])
  review_e_draft(["Review the draft pull request"])
  review_e_peer(["Peer-review pull request N<br/><i>pr-peer-reviewing</i>"])
  ghost_review_compose["Composing one review"]
  ghost_review_answer["Replying, and the answered check"]
  ghost_run_manage["Managing and watching"]
  review_e_review --> review_start
  review_e_self --> review_start
  review_e_draft --> review_start
  review_start -.-> review_state
  review_state -.->|"no review of ours yet: the whole diff"| ghost_review_compose
  review_state -.->|"ready for a re-review: first reply to every author reply"| ghost_review_answer
  review_state -.->|"a verdict stands, the head is unchanged, the author is not ready"| review_leaf_withheld
  review_state -.->|"the head moved, the author is not ready, nothing forces it"| review_leaf_refused
  review_state -.->|"the same patch id"| review_leaf_noround
  review_state -.->|"merged or closed"| review_leaf_merged
  review_e_peer --> review_start
  review_start -->|"a first round: the whole diff; a re-review: the delta or the interdiff"| ghost_review_compose
  review_start -->|"history rewritten, and no patch changed"| review_leaf_noround
  review_start -->|"a peer's open pull request with no chip"| review_w_chip
  review_start -->|"a deep conflict, nothing hand-written, or past the ceiling"| review_leaf_stop
  review_start -->|"several pull requests: every review at once, under a plan"| ghost_run_manage
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class review_e_review,review_e_self,review_e_draft,review_e_peer entry
  class review_start step
  class review_state decision
  class review_leaf_withheld,review_leaf_refused,review_leaf_noround,review_leaf_merged,review_leaf_stop leaf
  class review_w_chip write
  class ghost_review_compose,ghost_review_answer,ghost_run_manage ghost
  class review_state planned
  style flow_review_round fill:#f5f3ff,stroke:#c4b5fd,color:#1e293b
  linkStyle 0,1,2,10,11,12,13,14,15 stroke:#334155,stroke-width:1.3px
  linkStyle 3,4,5,6,7,8,9 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Composing one review](#composing-one-review),
  [Replying, and the answered check](feedback-path.md#a-one-off-reply-comment-or-edit),
  [Managing and watching](#several-pull-requests)
- **Reached from**: [Managing and watching](#several-pull-requests),
  [A third-party or built-in review](feedback-path.md#a-third-party-or-built-in-review-run),
  [Posting by mode](#posting-by-mode)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership)
- **Outside events**: The author replies, or re-requests the review: noticed by
  [The review round and its state](#the-review-round-and-its-state) · the next review request or
  watch round: ready for a re-review,
  [Where the developer is needed](#where-the-developer-is-needed) · a re-review due,
  [Posting by mode](#posting-by-mode) · read at the next post: a requested re-review or the replies
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Composing One Review

`pr-reviewing` composes one review from the rules, lens and correctness parts, ordered lens over
rules over correctness by the `compose-review` script. A correctness finding that contradicts a rule
or a lens is put to the developer, and one with no failing input is overruled, named in the
presentation and never posted. Closing an overruled item in the ledger, with the rule or lens that
overruled it, is (planned).

A reader that did not read every chunk is relaunched once, and a compacted reader is split instead:
a slice reader is halved, and a lead keeps its convention part and the code review rule while slice
readers take its other rules, so no reader the split keeps is relaunched. The review stops where a
reader still misses its chunks after that, or where a lead holds no rule to shed. A stopped review
posts no review: the `pr-reviewing:stop-review` script writes a notice naming the owed readers,
which `pr-feedback` posts as a comment, and it saves a handoff. A fresh session finishes the review
from that handoff, entering through `pr-reviewing:resume-review` and launching only the owed
readers.

The comments already on the pull request are audited in the same pass, each scored applied, partial
or open with a proposal. The steps of composing are drawn below:

<!-- generated: flow review.compose -->

```mermaid
---
title: "Composing one review"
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
  subgraph flow_review_compose["pr-reviewing"]
    review_run[["pr-reviewer returns the rules and lens sets (pr-lens-reviewer, pr-finding-refuter with --refute), beside a pr-rule-reviewer per corpus slice<br/><i>pr-reviewer</i>"]]
    review_convert[["The correctness source runs, and feedback-triager types its findings and their relation to ours<br/><i>feedback-triager</i>"]]
    review_compose["One review is composed: lens over rules over correctness<br/><i>compose-review</i>"]
    review_conflict{{"Does a correctness finding contradict a rule or a lens?<br/><i>script decides</i>"}}
    review_ask_conflict("Refutation did not settle it: the finding is put to the developer before the review posts")
    review_leaf_overruled("No failing input: overruled, named in the presentation, never posted")
    review_coverage{{"Did each reader read every one of its chunks?<br/><i>script decides · rules:coverage</i>"}}
    review_split["A compacted reader is split, a lead keeping its convention part and the code review rule: the produced readers launch, and no kept reader is relaunched<br/><i>rules:bundle</i>"]
    review_stop["The review stops, no review posts: a notice is written, and a handoff is saved for a fresh session<br/><i>pr-reviewing:stop-review</i>"]
    review_w_notice[/"The notice is posted with pr-feedback: the review stopped, and which readers are owed<br/><i>via the feedback pipeline</i>"/]
    review_leaf_stopped("Stopped: a fresh session finishes the review from the handoff")
    review_overruled_ledger["The ledger closes the item as overruled, naming the rule or lens (planned)<br/><i>compose-review</i>"]
    review_audit["The earlier comments are audited: scored applied, partial or open, each with a proposal"]
  end
  review_e_resume(["Finish a stopped review from its handoff"])
  ghost_review_post["Posting by mode"]
  review_convert --> review_compose
  review_compose --> review_conflict
  review_conflict -->|"no; or its failing input survived refutation, and it posts"| ghost_review_post
  review_conflict -->|"yes, and refutation did not settle it"| review_ask_conflict
  review_conflict -->|"yes, with no failing input"| review_leaf_overruled
  review_ask_conflict --> ghost_review_post
  review_run --> review_coverage
  review_coverage -->|"yes"| review_convert
  review_coverage -->|"no: a reader that did not report is relaunched once"| review_run
  review_coverage -->|"no: a slice or a lead compacted"| review_split
  review_split -->|"the produced readers launch, and the lead is relaunched"| review_run
  review_coverage -->|"no, twice; or a lead with nothing left to shed"| review_stop
  review_stop --> review_w_notice
  review_w_notice --> review_leaf_stopped
  review_e_resume -->|"pr-reviewing:resume-review: only the owed readers launch"| review_run
  review_conflict -.->|"yes, with no failing input"| review_overruled_ledger
  review_compose -->|"then the earlier comments are audited"| review_audit
  review_audit -->|"proposals to act on"| ghost_review_post
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class review_e_resume entry
  class review_run,review_convert agent
  class review_compose,review_split,review_stop,review_overruled_ledger,review_audit step
  class review_conflict,review_coverage decision
  class review_ask_conflict ask
  class review_leaf_overruled,review_leaf_stopped leaf
  class review_w_notice write
  class ghost_review_post ghost
  class review_overruled_ledger planned
  style flow_review_compose fill:#f5f3ff,stroke:#c4b5fd,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,16,17 stroke:#334155,stroke-width:1.3px
  linkStyle 15 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Posting by mode](#posting-by-mode)
- **Reached from**: [The review round and its state](#the-review-round-and-its-state)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Posting by Mode

The `submit-review` script is the `pr-submitting-review` skill's command, and how it posts is
[A Feedback Item's Path to GitHub](./feedback-path.md). The session asked for a review posts it
whoever owns the pull request, per
[PR Session Claims](../../../practices/workflow/pr-session-claims.md), and a self-review's
`pr-addressing --self` pass runs in the session asked unless `--no-address` leaves it out.

The mode turns on whose pull request it is and whether it is a draft. A peer's open pull request is
submitted with the event the findings derive or the developer named, never as a `COMMENT`, and a
draft's review is held pending and in the ledger. The developer's own pull request takes one comment
review, which is left unaddressed only under `--no-address`. The steps of posting are drawn below:

<!-- generated: flow review.post -->

```mermaid
---
title: "Posting by mode"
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
  subgraph flow_review_post["pr-submitting-review, through pr-peer-reviewing and pr-self-reviewing"]
    review_mode{{"Whose pull request is it, and is it a draft?<br/><i>script decides</i>"}}
    review_event{{"Which event do the findings derive, or did the developer name?<br/><i>script decides</i>"}}
    review_w_submit[/"Submit: approve or request changes, never COMMENT on another author<br/><i>via the feedback pipeline</i>"/]
    review_w_pending[/"Held as a pending review, and in the ledger<br/><i>via the feedback pipeline</i>"/]
    review_notes{{"Does the developer hold hand-written notes in a pending review of their own?<br/><i>script decides</i>"}}
    review_w_self[/"One comment review, posted on the own pull request<br/><i>via the feedback pipeline</i>"/]
    review_submit_state{{"submit-review reconciles the ledger: what does the review state allow?<br/><i>script decides · submit-review</i>"}}
    review_leaf_leftover("Merged or closed: a point about its change is a leftover for pr-following-up, one outside it an issue on the developer's yes (planned)<br/><i>pr-following-up</i>")
    review_ask_event("Pick the event and the findings that post: no action was named, or a named approve meets open findings<br/><i>pr-peer-reviewing</i>")
    review_leaf_postnothing("Post nothing: the findings stay in the conversation")
    review_ask_audit("Act on which audit proposals? A deletion is asked by itself")
    review_w_maint[/"Approved edits land, and our threads scored applied are resolved<br/><i>via the feedback pipeline</i>"/]
    review_w_notes[/"The developer's notes are saved, addressed, and their pending review discarded<br/><i>via github</i>"/]
    review_leaf_noaddr("Posted, and left unaddressed (--no-address)")
  end
  review_e_submit(["Submit the review: approve, or request changes<br/><i>pr-submitting-review</i>"])
  ghost_review_addr["Addressing feedback"]
  ghost_review_round["The review round and its state"]
  ghost_review_answer["Replying, and the answered check"]
  review_mode -->|"a teammate's, open"| review_event
  review_mode -->|"a draft"| review_w_pending
  review_mode -->|"the developer's own"| review_notes
  review_event -->|"approve: no fix or blocking finding; request changes: a fix or a blocking finding"| review_w_submit
  review_notes -->|"no"| review_w_self
  review_w_self -->|"answered at once, as --self"| ghost_review_addr
  review_ask_audit -->|"approved"| review_w_maint
  review_e_submit -->|"reconciled with GitHub first"| review_submit_state
  review_event -->|"no action named, or a named approve over a blocking or fix finding"| review_ask_event
  review_ask_event -->|"approve or request changes"| review_w_submit
  review_ask_event -->|"held back"| review_w_pending
  review_ask_event -->|"post nothing"| review_leaf_postnothing
  review_submit_state -->|"only nits under a standing approval, or the author not ready; the head moved and the author is not ready, or another refusal; the same patch id: rebased; merged or closed"| ghost_review_round
  review_submit_state -.->|"merged or closed"| review_leaf_leftover
  review_submit_state -->|"an item addressed to the reviewer lacks a reply: answer, then run again"| ghost_review_answer
  review_submit_state -->|"a fix finding under a standing approval"| review_ask_event
  review_notes -->|"yes"| review_w_notes
  review_w_notes --> review_w_self
  review_w_self -->|"--no-address"| review_leaf_noaddr
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class review_e_submit entry
  class review_mode,review_event,review_notes,review_submit_state decision
  class review_w_submit,review_w_pending,review_w_self,review_w_maint,review_w_notes write
  class review_leaf_leftover,review_leaf_postnothing,review_leaf_noaddr leaf
  class review_ask_event,review_ask_audit ask
  class ghost_review_addr,ghost_review_round,ghost_review_answer ghost
  class review_leaf_leftover planned
  style flow_review_post fill:#f5f3ff,stroke:#c4b5fd,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,14,15,16,17,18 stroke:#334155,stroke-width:1.3px
  linkStyle 13 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Addressing feedback](#the-addressing-flow),
  [The review round and its state](#the-review-round-and-its-state),
  [Replying, and the answered check](feedback-path.md#a-one-off-reply-comment-or-edit)
- **Reached from**: [Composing one review](#composing-one-review),
  [Replying, and the answered check](feedback-path.md#a-one-off-reply-comment-or-edit)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## The Addressing Flow

`pr-addressing` holds the author's half of a review. It collects every item, tests each one, has the
approved fixes made, verifies where the request or the `addressing-feedback` setting says so,
pushes, and answers each item where it sits:

```text
pr-addressing <pr>
│
├──▶ collect-feedback script: every thread, summary body, conversation comment and pending note
├──▶ git rebase onto the base, pushed alone, where the branch conflicts with it
├──▶ code-fixer agent, one per workspace, for the approved fixes
│    (under --self: forks of the session, one per disjoint file set, or a code-fixer where
│     the harness offers no fork)
├──▶ local-verifying, where the request or the addressing-feedback setting says verify
├──▶ git push
├──▶ collect-feedback script again, for items that arrived during the pass
└──▶ pr-feedback reply or comment, one per item, naming the commit that fixed it
```

The view [Addressing Feedback, Replying and Reconciling](./diagrams/addressing-pr-feedback.svg)
draws the dispositions an item can take. Two steps that view marks planned are not in the skill: an
agent that grades the items the session did not form, and an agent that refutes a doubtful claim.
Both are (planned).

The addressing steps, with the dispositions an item can take, are drawn below:

<!-- generated: flow review.addr -->

```mermaid
---
title: "Addressing feedback"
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
  subgraph flow_review_addr["pr-addressing"]
    review_addr_collect["collect-feedback reads every thread, summary, comment and pending note"]
    review_addr_triage[["feedback-triager grades each item it did not form itself (planned)<br/><i>feedback-triager</i>"]]
    review_addr_test{{"Does the point hold against the code and the rules?<br/><i>agent decides</i>"}}
    review_refute[["pr-finding-refuter tries to break a doubtful claim (planned)<br/><i>pr-finding-refuter</i>"]]
    review_addr_kind{{"What does the item ask for?<br/><i>skill decides</i>"}}
    review_addr_mech{{"Is the change mechanical?<br/><i>skill decides</i>"}}
    review_ask_fix("Approve, decline or hold each change that is not mechanical")
    review_ask_where("The point is outside what this pull request touches: file it as an issue? (planned)")
    review_addr_fix["The approved fixes are made (a code-fixer per workspace, or forks in self mode) and committed"]
    review_leaf_deferred("Deferred: the report names it as a leftover for a follow-up (planned)")
    review_addr_owner{{"Is it the developer's pull request, or a takeover or push they named?<br/><i>skill decides</i>"}}
    review_addr_leaf_foreign("Another author's: dispositions proposed and replies drafted, nothing changed or pushed")
    review_ask_others("--self: address each other reviewer's feedback in this pass too?")
    review_addr_dirty{{"Does the branch conflict with its base?<br/><i>github decides</i>"}}
    review_addr_w_rebase[/"Rebased onto the base, and the rewrite pushed alone<br/><i>via git</i>"/]
    review_addr_verify{{"Verify before the push? The request decides, then the addressing-feedback setting<br/><i>skill decides</i>"}}
    review_addr_recollect["After the push and the body correction, collect-feedback runs again; a new item takes a disposition first"]
  end
  review_e_address(["Address the feedback"])
  review_leaf_nothing("Nothing notices until the developer asks, a hook prompts, or a watch round runs")
  ghost_review_answer["Replying, and the answered check"]
  ghost_file_draft["Drafting, and the duplicate pass"]
  ghost_ci_local["Verifying locally"]
  ghost_pr_push["Pushing, and the step after any push"]
  review_e_address --> review_addr_collect
  review_addr_collect -.-> review_addr_triage
  review_addr_triage -.-> review_addr_test
  review_addr_test -->|"no: declined, with the mechanism"| ghost_review_answer
  review_addr_test -.->|"doubtful"| review_refute
  review_addr_test -->|"yes"| review_addr_kind
  review_refute -.->|"confirmed"| review_addr_kind
  review_refute -.->|"refuted: declined"| ghost_review_answer
  review_addr_kind -->|"a question: answered"| ghost_review_answer
  review_addr_kind -->|"a change in code this pull request touches"| review_addr_mech
  review_addr_kind -.->|"a change outside it"| review_ask_where
  review_addr_mech -->|"no"| review_ask_fix
  review_ask_fix -->|"declined; held"| ghost_review_answer
  review_ask_fix -.->|"deferred"| review_leaf_deferred
  review_ask_where -.->|"yes: issue-creating, the deferred template, and the reply on its thread names it"| ghost_file_draft
  review_ask_where -.->|"no: answered on its thread"| ghost_review_answer
  review_addr_collect --> review_addr_owner
  review_addr_owner -->|"the developer's, or a named takeover: tested in the session"| review_addr_test
  review_addr_owner -->|"another author's, with no takeover or push named"| review_addr_leaf_foreign
  review_addr_collect -->|"--self: another reviewer's rows exist"| review_ask_others
  review_ask_others -->|"added to the pass"| review_addr_test
  review_addr_mech -->|"yes"| review_addr_dirty
  review_ask_fix -->|"approved"| review_addr_dirty
  review_addr_kind -->|"the author's own note: applied, never replied to"| review_addr_dirty
  review_addr_dirty -->|"yes"| review_addr_w_rebase
  review_addr_dirty -->|"no"| review_addr_fix
  review_addr_w_rebase --> review_addr_fix
  review_addr_fix --> review_addr_verify
  review_addr_verify -->|"run, or asked: push only on PASSING"| ghost_ci_local
  review_addr_verify -->|"off, or asked not to"| ghost_pr_push
  review_addr_recollect -->|"each reply names its commit"| ghost_review_answer
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class review_e_address entry
  class review_addr_collect,review_addr_fix,review_addr_recollect step
  class review_addr_triage,review_refute agent
  class review_addr_test,review_addr_kind,review_addr_mech,review_addr_owner,review_addr_dirty,review_addr_verify decision
  class review_ask_fix,review_ask_where,review_ask_others ask
  class review_leaf_deferred,review_leaf_nothing,review_addr_leaf_foreign leaf
  class review_addr_w_rebase write
  class ghost_review_answer,ghost_file_draft,ghost_ci_local,ghost_pr_push ghost
  class review_addr_triage,review_refute,review_ask_where,review_leaf_deferred planned
  style flow_review_addr fill:#f5f3ff,stroke:#c4b5fd,color:#1e293b
  linkStyle 0,3,5,8,9,11,12,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30 stroke:#334155,stroke-width:1.3px
  linkStyle 1,2,4,6,7,10,13,14,15 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**:
  [Replying, and the answered check](feedback-path.md#a-one-off-reply-comment-or-edit),
  [Drafting, and the duplicate pass](../issues/index.md#drafting-and-the-duplicate-pass),
  [Verifying locally](#verifying-locally),
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push)
- **Reached from**: [Managing and watching](#several-pull-requests),
  [Posting by mode](#posting-by-mode),
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push),
  [Landing one pull request](landing-and-merging.md#how-the-skills-delegate)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership)
- **Outside events**: A person leaves a review or a comment: noticed by
  [Addressing feedback](#the-addressing-flow) · the developer asks, or the pr-feedback-reminder hook
  prompts, [Managing and watching](#several-pull-requests) · a watch that is running,
  [Addressing feedback](#the-addressing-flow) · otherwise,
  [Where the developer is needed](#where-the-developer-is-needed) · an answer owed; A bot leaves a
  review: Copilot, or the CI review producer: noticed by [Addressing feedback](#the-addressing-flow)
  · tested as evidence, like any reviewer, [Addressing feedback](#the-addressing-flow) · otherwise
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## The CI and Verification Flow

Three skills share one set of local checks, because `pr-fixing-ci` and `pr-watching-ci` run every
local check through the `local-verifying` script and its ledger. The watch loop itself is drawn in
[Landing and Merging](./landing-and-merging.md#the-ci-watch-loop):

```text
pr-fixing-ci <pr> ──▶ local-verifying ci: the failing jobs, and the local form of each failed step
       │          ──▶ local-verifying, where the request or the fixing-ci setting says verify
       │          ──▶ git push
       └── asked to watch ──▶ pr-watching-ci

pr-watching-ci <pr> ──▶ pr-fixing-ci's steps, for each job as it fails
                    ──▶ code-fixer agent, one per failure with disjoint files

local-verifying ──▶ local-verifier agent: the tiers, and the mechanical fixes
                ──▶ test-failure-triage agent, for a failing spec the output does not explain
                ──▶ test-writer agent, for a coverage gap
```

The view [CI](./diagrams/fixing-ci.svg) draws the branches of each skill.

### Fixing CI

`pr-fixing-ci` first reads the pull request's state: on a draft every job skipped, so CI has checked
nothing; a branch behind its remote stops the fix; and with nothing failed, the pending jobs are
reported. For each failed step it finds the local check that reproduces it, and puts a flaky job or
a needed rebase to the developer rather than re-running it. A step with no local form is reported
rather than fixed.

Where the cause reproduces, the skill records ownership of the pull request, fixes the cause the log
names, verifies where the request or the `fixing-ci` setting says so, then commits by path and
pushes. An agent that reads a job the script cannot place, and a branch for a failing check that
reads the pull request itself, such as the issue link or commitlint, are (planned). The fix's steps
are drawn below:

<!-- generated: flow ci.fix -->

```mermaid
---
title: "Fixing CI"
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
  subgraph flow_ci_fix["pr-fixing-ci"]
    ci_read["local-verifying ci lists the failing jobs; pr-fixing-ci reads each log in full"]
    ci_kind{{"Which local check reproduces each failed step?<br/><i>script decides</i>"}}
    ci_leaf_draft("A draft: every job skipped, so CI has checked nothing")
    ci_cause{{"Does it reproduce, or look flaky or need a rebase?<br/><i>skill decides</i>"}}
    ci_leaf_left("Not fixed: a flaky job or a needed rebase is put to the developer, never re-run")
    ci_fix["Record ownership; fix the cause the log names, under local-verifying's discipline"]
    ci_reader[["ci-log-reader reads a job the script cannot place (planned)<br/><i>ci-log-reader</i>"]]
    ci_state{{"A draft, behind its remote, nothing failed, or failures?<br/><i>script decides</i>"}}
    ci_leaf_behind("Stopped: the branch is behind its remote")
    ci_leaf_nofail("Nothing failed: the pending jobs are reported")
    ci_leaf_nolocal("Reported, not fixed: no local form, or the edit that clears issue-link")
    ci_kind_pr{{"Does a check that reads the pull request fail (issue link, commitlint)? (planned)<br/><i>script decides</i>"}}
    ci_leaf_redbase("Never fixed here: the report names the red base (planned)")
    ci_verifyq{{"Does the request or the fixing-ci setting say verify?<br/><i>script decides</i>"}}
    ci_ask_verify("The setting says ask: verify before the push?")
    ci_w_push[/"Commit by path; push, never forced<br/><i>via git</i>"/]
  end
  ci_e_fix(["Fix the CI"])
  ci_e_watch(["Fix the CI and watch it"])
  ci_e_issue(["Fix the CI by establishing an issue for the work (planned)"])
  ghost_link_scan["Finding the issues"]
  ghost_pr_describe["Writing and refreshing the body"]
  ghost_ci_watch["Watching the run"]
  ci_e_fix --> ci_read
  ci_e_watch --> ci_read
  ci_e_issue -.-> ci_read
  ci_kind -->|"a lint, type, test or build failure"| ci_cause
  ci_cause -->|"yes"| ci_fix
  ci_read --> ci_state
  ci_read -.->|"a job the script cannot place"| ci_reader
  ci_reader -.-> ci_state
  ci_state -->|"a draft"| ci_leaf_draft
  ci_state -->|"behind its remote"| ci_leaf_behind
  ci_state -->|"nothing failed"| ci_leaf_nofail
  ci_state -->|"failures"| ci_kind
  ci_kind -->|"no local form: an image build, e2e, the issue-link check"| ci_leaf_nolocal
  ci_kind -.->|"a check that reads the pull request"| ci_kind_pr
  ci_kind_pr -.->|"pr-issue-link: no milestoned closing issue"| ghost_link_scan
  ci_kind_pr -.->|"pr-commitlint: the title is rewritten"| ghost_pr_describe
  ci_cause -->|"flaky, or needs a rebase"| ci_leaf_left
  ci_cause -.->|"a red base"| ci_leaf_redbase
  ci_fix --> ci_verifyq
  ci_verifyq -->|"ask"| ci_ask_verify
  ci_ask_verify -->|"no"| ci_w_push
  ci_verifyq -->|"off, said not to, or the scoped status passes"| ci_w_push
  ci_w_push --> ghost_ci_watch
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class ci_e_fix,ci_e_watch,ci_e_issue entry
  class ci_read,ci_fix step
  class ci_kind,ci_cause,ci_state,ci_kind_pr,ci_verifyq decision
  class ci_leaf_draft,ci_leaf_left,ci_leaf_behind,ci_leaf_nofail,ci_leaf_nolocal,ci_leaf_redbase leaf
  class ci_reader agent
  class ci_ask_verify ask
  class ci_w_push write
  class ghost_link_scan,ghost_pr_describe,ghost_ci_watch ghost
  class ci_e_issue,ci_reader,ci_kind_pr,ci_leaf_redbase planned
  style flow_ci_fix fill:#fff7ed,stroke:#fdba74,color:#1e293b
  linkStyle 0,1,3,4,5,8,9,10,11,12,16,18,19,20,21,22 stroke:#334155,stroke-width:1.3px
  linkStyle 2,6,7,13,14,15,17 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Finding the issues](../issues/index.md#finding-the-issues),
  [Writing and refreshing the body](#writing-and-refreshing-the-body),
  [Watching the run](landing-and-merging.md#the-ci-watch-loop)
- **Reached from**: [Managing and watching](#several-pull-requests),
  [Watching the run](landing-and-merging.md#the-ci-watch-loop)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership),
  [Verifying locally](#verifying-locally)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Verifying Locally

`local-verifying` runs its script's `loop` command in the session, which runs every tier, applies
the format and lint fixers and stops before a fan-out past three workspaces under `ask`. The
`local-verifier` agent starts only for the spelling, validator and leftover lint failures `loop`
hands it, and hands a failure it cannot fix back to the session that runs `local-verifying`, which
launches `test-failure-triage` or `test-writer`; the agent launches neither. The loop ends when the
branch passes locally or the report names what failed. Its steps are drawn below:

<!-- generated: flow ci.local -->

```mermaid
---
title: "Verifying locally"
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
  subgraph flow_ci_local["local-verifying"]
    ci_local["local-verifying: cheapest checks first, typecheck last; it never reads CI, commits or pushes"]
    ci_leaf_local("The branch passes locally, or the report names what failed")
    ci_local_fan{{"Does next list a fan-out past three workspaces?<br/><i>script decides</i>"}}
    ci_ask_fanout("Run the fan-out, the narrow set, or neither?")
    ci_verifier[["local-verifier runs the lowest unfinished tier, applies the mechanical fixes<br/><i>local-verifier</i>"]]
    ci_local_back{{"PASSING, a stopping point, or failures handed back?<br/><i>agent decides</i>"}}
    ci_local_agents["test-failure-triage and test-writer on what came back; dispatch again"]
  end
  ci_e_local(["Make it green locally"])
  ci_e_local --> ci_local
  ci_local --> ci_local_fan
  ci_local_fan -->|"yes"| ci_ask_fanout
  ci_local_fan -->|"no"| ci_verifier
  ci_ask_fanout -->|"answered"| ci_verifier
  ci_verifier --> ci_local_back
  ci_local_back -->|"PASSING, or a stopping point"| ci_leaf_local
  ci_local_back -->|"failures that need an agent"| ci_local_agents
  ci_local_agents -->|"next round"| ci_verifier
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  class ci_e_local entry
  class ci_local,ci_local_agents step
  class ci_leaf_local leaf
  class ci_local_fan,ci_local_back decision
  class ci_ask_fanout ask
  class ci_verifier agent
  style flow_ci_local fill:#fff7ed,stroke:#fdba74,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8 stroke:#334155,stroke-width:1.3px
```

- **Reached from**: [Addressing feedback](#the-addressing-flow),
  [Rebasing a pull request or a stack](stacking-and-rebasing.md#the-rebase-flow),
  [Fixing CI](#fixing-ci)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Splitting a Branch

`pr-splitting-branches` launches one `branch-split-planner` agent, which proposes the seams and
rules on each path that names a file an earlier branch would lack. The skill builds every branch
through git's object store and never checks one out. The view
[Stacks, Bulk Runs and Watching](./diagrams/running-pr-stacks.svg) draws it beside the rebase flows.

The skill moves the source onto the stack, pushes and opens each branch as a draft only when the
developer asks; otherwise the branches stay built and nothing is pushed. Handing the finished stack
to `pr-rebasing` and `pr-managing` is (planned). The split's steps are drawn below:

<!-- generated: flow run.split -->

```mermaid
---
title: "Splitting a branch"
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
  subgraph flow_run_split["pr-splitting-branches"]
    run_split_plan[["branch-split-planner proposes the seams and rules on dangling paths<br/><i>branch-split-planner</i>"]]
    run_ask_seams("Settle source, base, layout and seams: the planner's beside the developer's own")
    run_split_build["split:branches builds each branch in the object store; the source is untouched"]
    run_split_classify["split:branches classify lists what each path names that a branch would lack"]
    run_split_verify["Verify the last branch equals the source; validators per branch"]
    run_split_moveq{{"Asked to move the source and push?<br/><i>developer decides</i>"}}
    run_w_split[/"Source onto the stack, push with lease, open each as a draft<br/><i>via git</i>"/]
    run_leaf_split("Branches built; the source untouched, nothing pushed")
    run_split_handoff["Hand the stack to pr-rebasing and pr-managing, with the fan-out's approval cost (planned)"]
  end
  run_e_split(["Split this branch into pull requests"])
  ghost_run_rebase["Rebasing a pull request or a stack"]
  ghost_run_manage["Managing and watching"]
  ghost_pr_create["Creating a pull request"]
  run_split_plan --> run_ask_seams
  run_ask_seams -->|"approved"| run_split_build
  run_e_split --> run_split_classify
  run_split_classify --> run_split_plan
  run_split_build --> run_split_verify
  run_split_verify --> run_split_moveq
  run_split_moveq -->|"yes"| run_w_split
  run_split_moveq -->|"no"| run_leaf_split
  run_split_verify -.->|"the stack is handed on"| run_split_handoff
  run_split_handoff -.->|"pr-rebasing, for the stack"| ghost_run_rebase
  run_split_handoff -.->|"pr-managing, for the stack"| ghost_run_manage
  run_split_build -->|"each as a draft, when asked"| ghost_pr_create
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class run_e_split entry
  class run_split_plan agent
  class run_ask_seams ask
  class run_split_build,run_split_classify,run_split_verify,run_split_handoff step
  class run_split_moveq decision
  class run_w_split write
  class run_leaf_split leaf
  class ghost_run_rebase,ghost_run_manage,ghost_pr_create ghost
  class run_split_handoff planned
  style flow_run_split fill:#eef2ff,stroke:#a5b4fc,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,11 stroke:#334155,stroke-width:1.3px
  linkStyle 8,9,10 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Rebasing a pull request or a stack](stacking-and-rebasing.md#the-rebase-flow),
  [Managing and watching](#several-pull-requests),
  [Creating a pull request](#creating-a-pull-request)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Several Pull Requests

`pr-managing` runs a whole request from one orchestrating session. It groups the pull requests into
streams, schedules every operation from one operation plan, runs every review at the same time under
the review plan's cap, and gives each step that pushes to a `pr-writer` agent in a worktree of its
own, which runs the single-pull-request skill that owns the step:

```text
pr-managing <targets> <actions>
│
├──▶ pr-managing:streams script: the streams, and each stream's owner
├──▶ pr-surveying:rereviews script, under --reviewed
├──▶ pr-managing:review-plan script, under review: the shape, the cap and the queue
├──▶ pr-managing:state and pr-managing:plan scripts: what starts now, queued or refused, and each unit marked beside or stalled
│
├──▶ every review, at once up to the plan's cap, pull requests of one stack included
│
└──▶ one pr-writer agent per unit that pushes, one writer to a pull request at a time:
       address ──▶ pr-addressing
       fix-ci  ──▶ pr-fixing-ci
       rebase  ──▶ pr-rebasing
       land    ──▶ pr-landing, run by the orchestrating session, its changes made by writers
```

The plan holds no unit back for another session: a writing unit on a pull request another session is
writing starts, marked `beside`, and that session is sent a checkpoint. A background session runs a
unit only under `--parallel sessions`. The run ends with one report of each unit's outcome. The
run's steps are drawn below:

<!-- generated: flow run.manage -->

```mermaid
---
title: "Managing and watching"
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
  subgraph flow_run_manage["pr-managing"]
    run_manage_resolve["Resolve the targets and the actions; ask once for an axis left out; a stack comes in whole"]
    run_snapshot["Snapshot: layers, mergeability, CI, unanswered feedback, owners (planned)<br/><i>scheduler</i>"]
    run_need{{"What does each pull request need now? (planned)<br/><i>script decides</i>"}}
    run_wait{{"Once, or watching? (planned)<br/><i>developer decides</i>"}}
    run_leaf_end("The run ends: one pass, or every pull request merged, closed or stopped (planned)")
    run_manage_streams["pr-managing:streams groups streams and finds each one's owner and writing sessions; overlap orders them under land; review-plan picks the shape and cap of the reviews"]
    run_manage_hold{{"Clear, ambiguous, or partly named?<br/><i>script decides</i>"}}
    run_ask_manage("One question for each target or action left out: this session, the whole stack, or skip")
    run_manage_dispatch["The operation plan says what starts: each unit that pushes goes to a writer in its own worktree, marked beside a writing session or stalled on its grace; every review starts at once, up to the cap"]
    run_manage_chain["Each writer runs one step through its single-pull-request skill, and the plan is read again at each report; a stack's addresses are ordered by file overlap"]
    run_leaf_managed("One report of each unit's outcome and what each writer left")
  end
  run_e_manage(["Run these actions over my pull requests"])
  ghost_review_round["The review round and its state"]
  ghost_review_addr["Addressing feedback"]
  ghost_ci_fix["Fixing CI"]
  ghost_run_rebase["Rebasing a pull request or a stack"]
  ghost_pr_merge["Merging when asked"]
  ghost_pr_follow["Following up what a pull request left (planned)"]
  ghost_pr_land["Landing one pull request"]
  run_e_manage --> run_manage_resolve
  run_snapshot -.-> run_need
  run_need -.->|"a peer's, with new commits or a prepared draft review"| ghost_review_round
  run_need -.->|"own, with unanswered feedback"| ghost_review_addr
  run_need -.->|"own, with a red ci-success"| ghost_ci_fix
  run_need -.->|"the base moved"| ghost_run_rebase
  run_need -.->|"approved, green, answered, and the run named merge"| ghost_pr_merge
  run_need -.->|"merged mid-run, with comments open"| ghost_pr_follow
  run_need -.->|"nothing now"| run_wait
  run_wait -.->|"once"| run_leaf_end
  run_wait -.->|"watching: on a push, a reply, a CI result or a review"| run_snapshot
  run_manage_resolve --> run_manage_streams
  run_manage_resolve -.->|"watching: the planned scheduler"| run_snapshot
  run_manage_streams --> run_manage_hold
  run_manage_hold -->|"ambiguous or partly named"| run_ask_manage
  run_manage_hold -->|"clear"| run_manage_dispatch
  run_ask_manage -->|"answered"| run_manage_dispatch
  run_manage_dispatch --> run_manage_chain
  run_manage_dispatch --> run_leaf_managed
  run_manage_chain -->|"review"| ghost_review_round
  run_manage_chain -->|"address"| ghost_review_addr
  run_manage_chain -->|"fix-ci"| ghost_ci_fix
  run_manage_chain -->|"rebase, and the restack above"| ghost_run_rebase
  run_manage_chain -->|"land"| ghost_pr_land
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class run_e_manage entry
  class run_manage_resolve,run_snapshot,run_manage_streams,run_manage_dispatch,run_manage_chain step
  class run_need,run_wait,run_manage_hold decision
  class run_leaf_end,run_leaf_managed leaf
  class run_ask_manage ask
  class ghost_review_round,ghost_review_addr,ghost_ci_fix,ghost_run_rebase,ghost_pr_merge,ghost_pr_follow,ghost_pr_land ghost
  class run_snapshot,run_need,run_wait,run_leaf_end,ghost_pr_follow planned
  style flow_run_manage fill:#eef2ff,stroke:#a5b4fc,color:#1e293b
  linkStyle 0,11,13,14,15,16,17,18,19,20,21,22,23 stroke:#334155,stroke-width:1.3px
  linkStyle 1,2,3,4,5,6,7,8,9,10,12 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [The review round and its state](#the-review-round-and-its-state),
  [Addressing feedback](#the-addressing-flow), [Fixing CI](#fixing-ci),
  [Rebasing a pull request or a stack](stacking-and-rebasing.md#the-rebase-flow),
  [Merging when asked](landing-and-merging.md#the-merge-gate),
  [Following up what a pull request left](landing-and-merging.md#following-up-what-a-pull-request-left)
  (planned), [Landing one pull request](landing-and-merging.md#how-the-skills-delegate)
- **Reached from**: [Watching the run](landing-and-merging.md#the-ci-watch-loop),
  [The review round and its state](#the-review-round-and-its-state),
  [Splitting a branch](#splitting-a-branch)
- **Uses**: [Where the developer is needed](#where-the-developer-is-needed)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Where the Developer Is Needed

`pr-surveying` only reads: it reports the pull requests where the developer owes a re-review or an
answer, and starting the re-reviews is `pr-managing --reviewed`. The view
[Stacks, Bulk Runs and Watching](./diagrams/running-pr-stacks.svg) draws both skills. The survey's
steps are drawn below:

<!-- generated: flow run.survey -->

```mermaid
---
title: "Where the developer is needed"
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
  subgraph flow_run_survey["pr-surveying"]
    run_survey_table("One table: the peers' pull requests waiting on a re-review, with the author's replies")
    run_survey_run["pr-surveying:rereviews reads each reviewed pull request; the skill reads each reply"]
    run_survey_need("One table: a re-review due, an answer owed, a held decision, a rebase or conflict decision, a merge decision (planned)")
  end
  run_e_survey(["Which pull requests need my re-review?"])
  run_e_needed(["Where am I needed? (planned)"])
  run_e_survey --> run_survey_run
  run_survey_run --> run_survey_table
  run_e_needed -.-> run_survey_need
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef planned stroke-dasharray:4 3
  class run_e_survey,run_e_needed entry
  class run_survey_table,run_survey_need leaf
  class run_survey_run step
  class run_e_needed,run_survey_need planned
  style flow_run_survey fill:#eef2ff,stroke:#a5b4fc,color:#1e293b
  linkStyle 0,1 stroke:#334155,stroke-width:1.3px
  linkStyle 2 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Reached from**: [Managing and watching](#several-pull-requests),
  [Watching the run](landing-and-merging.md#the-ci-watch-loop)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Creating an Integration Branch

`integration-branch` finds the developer's active integration branch, the one branch under
`integration/` that an open or draft pull request names and whose pull request into `main` the
developer opened, and stops where two or more of the developer's are active, naming each with its
pull requests. Another developer's branch is reported and used only where the request names it. With
none active, it creates the branch from `origin/main` with a draft pull request to `main`. It
repoints the developer's pull requests based on `main` at the active branch, and new work and new
pull requests then base on it. The skill's steps are drawn below:

<!-- generated: flow run.integration -->

```mermaid
---
title: "Creating an integration branch and repointing at it"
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
  subgraph flow_run_integration["integration-branch"]
    run_integration_find["Find the developer's active branch under integration/, whose pull request into main is theirs"]
    run_integration_q{{"How many of the developer's integration branches are active?<br/><i>skill decides</i>"}}
    run_integration_leaf_many("Two or more: stopped, each one named with its pull requests")
    run_integration_w_create[/"Push integration/<slug> from its seed, and open its draft pull request<br/><i>via github</i>"/]
    run_integration_w_repoint[/"Repoint the developer's pull requests based on main at the branch<br/><i>via github</i>"/]
    run_integration_leaf_base("New work and new pull requests base on the integration branch")
  end
  run_e_integration(["Create an integration branch, or repoint my pull requests at it"])
  run_e_integration --> run_integration_find
  run_integration_find --> run_integration_q
  run_integration_q -->|"two or more"| run_integration_leaf_many
  run_integration_q -->|"none: create"| run_integration_w_create
  run_integration_q -->|"one: repoint"| run_integration_w_repoint
  run_integration_w_create --> run_integration_leaf_base
  run_integration_w_repoint --> run_integration_leaf_base
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  class run_e_integration entry
  class run_integration_find step
  class run_integration_q decision
  class run_integration_leaf_many,run_integration_leaf_base leaf
  class run_integration_w_create,run_integration_w_repoint write
  style flow_run_integration fill:#eef2ff,stroke:#a5b4fc,color:#1e293b
  linkStyle 0,1,2,3,4,5,6 stroke:#334155,stroke-width:1.3px
```

- **Uses**: [Pull request ownership](../index.md#pull-request-ownership)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Hooks on the Pull Request Flows

The hooks below act on the calls the skills make, whichever skill makes them. The
[hook registrations](../../ai/settings/hooks/index.md#the-registrations) give each one's full
behavior, and `.claude/settings.json` registers every one but `conflict-paths`, which the
`conflict-resolver` agent's own definition registers:

| Hook                       | When it runs                                                        | What it does on the flows                                                                                          |
| -------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `review-routing`           | A typed review command, or a `Skill` call naming a review skill     | Opens a capture for a third-party or built-in review, so its posts are held for `pr-reviewing`                     |
| `review-procedure`         | The review's `Skill`, `Agent` and diff-read calls, and every `Stop` | Records the steps of a `pr-reviewing` run, and holds a turn that skipped a step or composed nothing from a capture |
| `review-scope`             | A read of a pull request's diff                                     | Lists the changed files and hands the session the chunk protocol for reading them                                  |
| `review-write-gate`        | A `Bash` call that writes to a pull request                         | Classes the write, and refuses a review under a capture or a reply, comment or edit the ledger has not recorded    |
| `reconcile-review-ledgers` | A session start, and a call that writes review feedback             | Starts the reconciliation of stale review ledgers                                                                  |
| `pr-feedback-reminder`     | A prompt that acts on a pull request's feedback                     | Reminds the session to invoke `pr-addressing`                                                                      |
| `pr-claim-gate`            | A write to a pull request's branch or state                         | Refuses only a force push that pins no lease, and advises on a write beside a session writing to the branch        |
| `local-verifying-gate`     | A `git push`                                                        | Reports, or under `deny` holds, a push whose tree no `local-verifying` run covered                                 |
| `rule-reminder`            | A GitHub write and a pull request create                            | Attaches the rules that govern the write, and never reads its body                                                 |
| `conflict-paths`           | A write by the `conflict-resolver` agent                            | Admits a write only to a path the rebase left unmerged                                                             |

## Pull Request Work No Skill Owns

Creating a pull request, marking a draft ready, writing or refreshing its body and linking its
issues are done by the session itself, under the committed rules and the template in
`.github/pull_request_template.md`, with no skill. The skills that would own that work, and the
watch beside them, are planned:

- **A skill that creates and describes a pull request and scans its issues**: (planned)
- **A skill that follows up what a merged pull request left**: (planned)
- **A watch on a schedule that reacts to a pull request's feedback and state**: (planned)

The subsections [Creating a Pull Request](#creating-a-pull-request),
[Marking a Draft Ready](#marking-a-draft-ready),
[Pushing, and the Step After Any Push](#pushing-and-the-step-after-any-push) and
[Writing and Refreshing the Body](#writing-and-refreshing-the-body) draw the session's own steps
beside the planned skills.

### Creating a Pull Request

The session creates a pull request itself: it picks the base, surveys the open pull requests and
trial-merges, and the `rule-reminder` hook holds the session's first create on the rules that govern
it. A draft starts no CI run and no watch. A pull request can also be created in the GitHub UI or
with `gh`, outside any session.

A `pr-creating` skill that resolves the branch and its base, records ownership, chooses draft or
ready and gates the body on the template is (planned). The steps are drawn below:

<!-- generated: flow pr.create -->

```mermaid
---
title: "Creating a pull request"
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
  subgraph flow_pr_create["session"]
    pr_create_start["pr-creating resolves the branch and its base, and records ownership (planned)<br/><i>pr-creating</i>"]
    pr_create_mode{{"Draft or ready? (a draft unless asked) (planned)<br/><i>developer decides · pr-creating</i>"}}
    pr_create_gate{{"Create gate: does the body follow the template? (planned)<br/><i>hook decides · pr-create-gate</i>"}}
    pr_w_create[/"Create the pull request<br/><i>via github</i>"/]
    pr_leaf_draft("A draft exists: CI skips, and no watch starts<br/><i>github</i>")
    pr_create_base["The session picks the base, surveys open pull requests and trial-merges"]
    pr_create_hold{{"rule-reminder: is this the session's first create?<br/><i>hook decides · rule-reminder</i>"}}
  end
  pr_e_create(["Create a pull request for this"])
  pr_e_draft(["Open a draft pull request"])
  ghost_link_scan["Finding the issues"]
  ghost_pr_push["Pushing, and the step after any push"]
  ghost_pr_describe["Writing and refreshing the body"]
  ghost_pr_ready["Marking a draft ready"]
  ghost_pr_follow["Following up what a pull request left (planned)"]
  pr_e_create -.-> pr_create_start
  pr_e_draft -.-> pr_create_start
  pr_create_start -.->|"which issues does the work close or advance?"| ghost_link_scan
  pr_create_mode -.->|"a draft"| pr_create_gate
  pr_create_mode -.->|"ready: verify first"| ghost_pr_push
  pr_create_gate -.->|"denied, naming the rule the body broke"| ghost_pr_describe
  pr_create_gate -.->|"passes"| pr_w_create
  pr_w_create -->|"a draft"| pr_leaf_draft
  pr_w_create -->|"ready"| ghost_pr_ready
  pr_e_create --> pr_create_base
  pr_e_draft --> pr_create_base
  pr_create_base -->|"which issue does the work belong to?"| ghost_link_scan
  pr_create_hold -->|"the first: denied once, with its rules"| ghost_pr_describe
  pr_create_hold -->|"a repeat, or a later create"| pr_w_create
  pr_w_create -.->|"a follow-up"| ghost_pr_follow
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class pr_e_create,pr_e_draft entry
  class pr_create_start,pr_create_base step
  class pr_create_mode,pr_create_gate,pr_create_hold decision
  class pr_w_create write
  class pr_leaf_draft leaf
  class ghost_link_scan,ghost_pr_push,ghost_pr_describe,ghost_pr_ready,ghost_pr_follow ghost
  class pr_create_start,pr_create_mode,pr_create_gate,ghost_pr_follow planned
  style flow_pr_create fill:#eff6ff,stroke:#93c5fd,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,14 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 7,8,9,10,11,12,13 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Finding the issues](../issues/index.md#finding-the-issues),
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push),
  [Writing and refreshing the body](#writing-and-refreshing-the-body),
  [Marking a draft ready](#marking-a-draft-ready),
  [Following up what a pull request left](landing-and-merging.md#following-up-what-a-pull-request-left)
  (planned)
- **Reached from**: [Writing and refreshing the body](#writing-and-refreshing-the-body),
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push),
  [Following up what a pull request left](landing-and-merging.md#following-up-what-a-pull-request-left)
  (planned), [Splitting a branch](#splitting-a-branch)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership)
- **Outside events**: A pull request is created in the GitHub UI or with gh: noticed by
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push) · the next Claude
  action that pushes or opens it, [Watching the run](landing-and-merging.md#the-ci-watch-loop) · CI
  and commitlint, if ready and into a listed branch,
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push) · no hook sees a call
  Claude did not make,
  [Does it close a milestoned issue?](../issues/index.md#does-it-close-a-milestoned-issue) ·
  pr-issue-link, if ready and into a listed branch
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Marking a Draft Ready

The session records ownership of the pull request before it marks the draft ready. An open pull
request starts CI and its reviewers. A draft can also be marked ready in the GitHub UI. The steps
are drawn below:

<!-- generated: flow pr.ready -->

```mermaid
---
title: "Marking a draft ready"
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
  subgraph flow_pr_ready["session"]
    pr_leaf_open("An open pull request: CI and reviewers start<br/><i>github</i>")
    pr_ready_start["The asked session owns the pull request; pr-claim-gate refuses only an unpinned force push"]
    pr_w_ready[/"Mark the draft ready<br/><i>via github</i>"/]
  end
  pr_e_ready(["Mark the draft ready"])
  ghost_link_scan["Finding the issues"]
  pr_e_ready --> pr_ready_start
  pr_ready_start -->|"is there an issue, and what does the work now finish?"| ghost_link_scan
  pr_w_ready --> pr_leaf_open
  pr_ready_start --> pr_w_ready
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  class pr_e_ready entry
  class pr_leaf_open leaf
  class pr_ready_start step
  class pr_w_ready write
  class ghost_link_scan ghost
  style flow_pr_ready fill:#eff6ff,stroke:#93c5fd,color:#1e293b
  linkStyle 0,1,2,3 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Finding the issues](../issues/index.md#finding-the-issues)
- **Reached from**: [Pushing, and the step after any push](#pushing-and-the-step-after-any-push),
  [Creating a pull request](#creating-a-pull-request)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership)
- **Outside events**: A draft is marked ready in the GitHub UI: noticed by
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push) · no scan, no body
  refresh, no local verification, [Watching the run](landing-and-merging.md#the-ci-watch-loop) · CI
  and commitlint start, if into a listed branch,
  [Does it close a milestoned issue?](../issues/index.md#does-it-close-a-milestoned-issue) ·
  pr-issue-link, if into a listed branch
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Pushing, and the Step After Any Push

The session pushes without force, and the `pre-push` hook checks whether the pull request is a draft
and whether its typecheck passes; a failure is reported, and nothing changes on GitHub. Commits
pushed from a terminal pass through the same hook. After a push, nothing re-reads the body until a
session next pushes. A push step that runs `local-verifying` on what its ledger lacks, and a check
after any push of whether the head has moved past the head the links were judged at, are (planned).
The steps are drawn below:

<!-- generated: flow pr.push -->

```mermaid
---
title: "Pushing, and the step after any push"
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
  subgraph flow_pr_push["session"]
    pr_verify["local-verifying runs what the ledger lacks, crediting checks CI already passed (planned)<br/><i>local-verifying</i>"]
    pr_verify_q{{"Did verification pass? (planned)<br/><i>script decides · pr-pushing</i>"}}
    pr_leaf_unverified("Stopped: the failure is reported, and nothing changes on GitHub<br/><i>pre-push hook</i>")
    pr_push_q{{"Is the pull request a draft?<br/><i>script decides · pre-push hook</i>"}}
    pr_w_push[/"Push, never forced<br/><i>via git</i>"/]
    pr_afterpush{{"After any push: has the head moved past the head the links were judged at? (planned)<br/><i>script decides · pr-pushing</i>"}}
    pr_push_typecheck{{"pre-push: does the planned typecheck pass?<br/><i>hook decides · pre-push hook</i>"}}
  end
  pr_e_push(["Push this"])
  pr_leaf_nothing("Nothing re-reads the body until a session next pushes")
  ghost_pr_create["Creating a pull request"]
  ghost_pr_ready["Marking a draft ready"]
  ghost_link_scan["Finding the issues"]
  ghost_pr_describe["Writing and refreshing the body"]
  ghost_review_addr["Addressing feedback"]
  pr_verify -.-> pr_verify_q
  pr_verify_q -.->|"passed, creating"| ghost_pr_create
  pr_verify_q -.->|"passed, marking ready"| ghost_pr_ready
  pr_verify_q -.->|"passed, pushing"| pr_w_push
  pr_verify_q -.->|"failed"| pr_leaf_unverified
  pr_e_push --> pr_push_q
  pr_push_q -->|"a draft: no verification unless asked"| pr_w_push
  pr_push_q -.->|"open: verify first, once for several quick pushes"| pr_verify
  pr_w_push -.-> pr_afterpush
  pr_afterpush -.->|"yes: re-judge only what the new commits could change"| ghost_link_scan
  pr_afterpush -.->|"no: a rebase with the same patch id changes nothing"| ghost_pr_describe
  pr_w_push -->|"addressing: the body is corrected first"| ghost_review_addr
  pr_push_q -->|"open and ready"| pr_push_typecheck
  pr_push_typecheck -->|"passes"| pr_w_push
  pr_push_typecheck -->|"fails"| pr_leaf_unverified
  pr_w_push -->|"an open or draft pull request: read the body"| ghost_pr_describe
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class pr_e_push entry
  class pr_verify step
  class pr_verify_q,pr_push_q,pr_afterpush,pr_push_typecheck decision
  class pr_leaf_unverified,pr_leaf_nothing leaf
  class pr_w_push write
  class ghost_pr_create,ghost_pr_ready,ghost_link_scan,ghost_pr_describe,ghost_review_addr ghost
  class pr_verify,pr_verify_q,pr_afterpush planned
  style flow_pr_push fill:#eff6ff,stroke:#93c5fd,color:#1e293b
  linkStyle 0,1,2,3,4,7,8,9,10 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 5,6,11,12,13,14,15 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Creating a pull request](#creating-a-pull-request),
  [Marking a draft ready](#marking-a-draft-ready),
  [Finding the issues](../issues/index.md#finding-the-issues),
  [Writing and refreshing the body](#writing-and-refreshing-the-body),
  [Addressing feedback](#the-addressing-flow)
- **Reached from**: [Writing and refreshing the body](#writing-and-refreshing-the-body),
  [Creating a pull request](#creating-a-pull-request), [Addressing feedback](#the-addressing-flow)
- **Outside events**: Commits are pushed from a terminal: noticed by
  [Managing and watching](#several-pull-requests) · a watch that is running,
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push) · the next Claude
  action on the pull request,
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push) · the body and the
  links stay as they were, [Watching the run](landing-and-merging.md#the-ci-watch-loop) · CI runs,
  if open, ready and into a listed branch
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Writing and Refreshing the Body

The session writes the body from the template, or corrects what a push made false, so the body is
true for the head. A `pr-describer` agent that keeps the body and the issue links true for each head
is (planned). The steps are drawn below:

<!-- generated: flow pr.describe -->

```mermaid
---
title: "Writing and refreshing the body"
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
  subgraph flow_pr_describe["session"]
    pr_leaf_current("The body and the links are true for this head (planned)<br/><i>pr-describing</i>")
    pr_describe[["pr-describer drafts the title and body, or corrects only what the change made false; pr-describing writes it (planned)<br/><i>pr-describer</i>"]]
    pr_describe_hand["The session writes the body from the template, or corrects what a push made false"]
    pr_leaf_body("The body is true for this head")
  end
  pr_e_describe(["Update the description"])
  ghost_pr_create["Creating a pull request"]
  ghost_pr_push["Pushing, and the step after any push"]
  pr_describe -.->|"creating"| ghost_pr_create
  pr_describe -.->|"marking ready"| ghost_pr_push
  pr_describe -.->|"refreshing"| pr_leaf_current
  pr_e_describe -.-> pr_describe
  pr_describe_hand -->|"creating"| ghost_pr_create
  pr_e_describe --> pr_describe_hand
  pr_describe_hand -->|"refreshing"| pr_leaf_body
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class pr_e_describe entry
  class pr_leaf_current,pr_leaf_body leaf
  class pr_describe agent
  class pr_describe_hand step
  class ghost_pr_create,ghost_pr_push ghost
  class pr_leaf_current,pr_describe planned
  style flow_pr_describe fill:#eff6ff,stroke:#93c5fd,color:#1e293b
  linkStyle 0,1,2,3 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 4,5,6 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Creating a pull request](#creating-a-pull-request),
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push)
- **Reached from**: [Recording the rulings](../issues/index.md#recording-the-rulings) (planned),
  [Creating a pull request](#creating-a-pull-request),
  [Pushing, and the step after any push](#pushing-and-the-step-after-any-push),
  [Fixing CI](#fixing-ci),
  [Judging what the pull request finishes](../issues/index.md#judging-what-the-pull-request-finishes)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->
