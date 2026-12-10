# Workflows

This module describes how work moves through the repository, from a request to the change that
reaches the default branch, across the skills, hooks, agents and GitHub steps that carry it.

## Sections

1. [pull-requests/](./pull-requests/index.md): How a pull request is reviewed, addressed, rebased,
   landed and merged, how its skills call one another, and the vocabulary a review uses
2. [issues/](./issues/index.md): How an issue is filed, placed in a milestone, linked to its pull
   request and groomed, and how a milestone is created and closed
3. [flow-web/](./flow-web/index.md): The pull request, issue and milestone flows drawn as one web,
   with each step that is built or only planned
4. [checks/](./checks/index.md): Which checks run after an edit, at Stop, at a commit and at a push,
   and what narrows each one to what changed
5. [git-hooks/](./git-hooks/index.md): What runs at each git boundary, how each hook's checks are
   scoped, and how a checkout is kept current after a pull or a branch switch
6. [eslint/](./eslint/index.md): The checkers as they stand, with the running catalog of ESLint
   rules judged useful but not yet enableable, and what unblocks each

## Structure

Child modules at this level are `[work-item]/`, one per kind of item that moves through the
repository, `[checking-mechanism]/`, one per mechanism that checks a change as it crosses a
boundary, and `flow-web/`, the one drawing that spans the work items. A milestone groups issues
rather than moving on its own, so its flows sit in the issues module rather than a sibling. A
mechanism that serves several kinds of item and is not a check, such as the Claude Code hooks or the
rule trees, is described under `ai/` and is never a child of this module. A flow that several others
call, such as pull request ownership, is documented on this page under Shared Services.

## Content

A page in this module follows one flow across the mechanisms that carry it, in the order they run,
and links to the page that describes each mechanism. The checking modules describe what each
mechanism runs and what it is scoped to.

### What Belongs Here

This module describes the order of each flow, what starts it, what decides each branch and where it
ends.

### What Does Not

Neighboring subjects have homes of their own:

- **How a single Claude Code hook or rule works**: [AI Tooling](../ai/index.md)
- **What one skill does**: [Skills](../ai/skills/index.md)
- **What a contributor must do at a step**: [practices/](../../practices/index.md)

## Shared Services

A shared service is a flow that several other flows call instead of repeating its steps, so no work
item's module owns it and this page documents it. The services are:

1. **Pull request ownership**: records which session owns a pull request, and what a session writing
   beside it is asked to do
2. **The issue gate (planned)**: checks every proposed issue change before it is applied
3. **The feedback pipeline**: renders and posts what a session says on a pull request

The services together are drawn as one map:

<!-- generated: cluster shared -->

```mermaid
---
title: "Shared services"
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
  f_shared_claim["Pull request ownership"]
  f_shared_gate["The issue gate (planned)"]
  f_shared_pipe["The feedback pipeline"]
  c_pr["Pull request lifecycle"]
  c_run["Stacks, bulk runs and watching"]
  c_file["Issue filing"]
  c_ms["Milestone organization"]
  c_groom["Grooming, sizing and splitting"]
  c_review["Review and addressing"]
  c_ci["CI"]
  c_pr -.-> f_shared_claim
  c_run -.-> f_shared_claim
  c_file -.-> f_shared_gate
  c_ms -.-> f_shared_gate
  c_groom -.-> f_shared_gate
  c_review -.-> f_shared_claim
  c_review -.-> f_shared_pipe
  c_ci -.-> f_shared_claim
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_shared fill:#f8fafc,stroke:#cbd5e1
  classDef planned stroke-dasharray:4 3
  class f_shared_claim,f_shared_gate,f_shared_pipe flow
  class c_pr,c_run,c_file,c_ms,c_groom,c_review,c_ci ghost
  class f_shared_claim,f_shared_gate,f_shared_pipe cluster_shared
  class f_shared_gate planned
  linkStyle 0,1,5,6,7 stroke:#64748b,stroke-width:1.5px,stroke-dasharray:2 4
  linkStyle 2 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 3 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:4 3
  linkStyle 4 stroke:#64748b,stroke-width:1.5px,stroke-dasharray:4 3
```

- [Pull request ownership](#pull-request-ownership):
  `pr-attention check, the replay grace, and the pr-claim-gate hook`
- [The issue gate](#the-issue-gate) (planned): `issue gate`
- [The feedback pipeline](#the-feedback-pipeline):
  `pr-feedback, pr-submitting-review and the review-write gate`
- **Touches**: [Pull request lifecycle](pull-requests/index.md#pull-request-lifecycle),
  [Stacks, bulk runs and watching](pull-requests/index.md#stacks-bulk-runs-and-watching),
  [Issue filing](issues/index.md#filing-an-issue),
  [Milestone organization](issues/index.md#milestones),
  [Grooming, sizing and splitting](issues/index.md#grooming),
  [Review and addressing](pull-requests/index.md#review-and-addressing),
  [CI](pull-requests/index.md#ci)
- **Shapes and lines**: [The Legend](flow-web/index.md#the-legend)

<!-- /generated -->

### Pull Request Ownership

The session the developer asked to work on a pull request owns it, and `pr-attention check` records
that. A session writing on the branch beside the owner is sent one checkpoint, a rewrite waits a
bounded grace for it, and the `pr-claim-gate` hook refuses only a force push that pins no lease. The
flows that change a pull request call it, among them creating, marking ready, landing, merging,
rebasing, addressing a review and fixing or watching CI. Ownership is drawn as:

<!-- generated: flow shared.claim -->

```mermaid
---
title: "Pull request ownership"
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
  subgraph flow_shared_claim["pr-attention check, the replay grace, and the pr-claim-gate hook"]
    shared_claim{{"Is another session writing on the branch?<br/><i>script decides · pr-attention check</i>"}}
    shared_claim_take["Record ownership for the asked session, and carry on"]
    shared_claim_checkpoint["Send the writing session one checkpoint: commit by path and push now"]
    shared_claim_grace["A rewrite waits the bounded grace: the replay script exits 3 until that session stops writing"]
    shared_claim_refused("pr-claim-gate refuses a force push that pins no lease<br/><i>pr-claim-gate</i>")
  end
  shared_claim -->|"yes"| shared_claim_checkpoint
  shared_claim_checkpoint -->|"a rewrite is next"| shared_claim_grace
  shared_claim_grace -->|"the session stopped writing, or the grace passed"| shared_claim_take
  shared_claim -->|"no"| shared_claim_take
  shared_claim_take -->|"an unpinned force push"| shared_claim_refused
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  class shared_claim decision
  class shared_claim_take,shared_claim_checkpoint,shared_claim_grace step
  class shared_claim_refused leaf
  style flow_shared_claim fill:#f8fafc,stroke:#cbd5e1,color:#1e293b
  linkStyle 0,1,2,3,4 stroke:#334155,stroke-width:1.3px
```

- **Reached from**: [Creating a pull request](pull-requests/skill-map.md#creating-a-pull-request),
  [Merging when asked](pull-requests/landing-and-merging.md#the-merge-gate),
  [Rebasing a pull request or a stack](pull-requests/stacking-and-rebasing.md#the-rebase-flow),
  [Addressing feedback](pull-requests/skill-map.md#the-addressing-flow),
  [The review round and its state](pull-requests/skill-map.md#the-review-round-and-its-state),
  [Posting by mode](pull-requests/skill-map.md#posting-by-mode),
  [Landing one pull request](pull-requests/landing-and-merging.md#how-the-skills-delegate),
  [Fixing CI](pull-requests/skill-map.md#fixing-ci),
  [Watching the run](pull-requests/landing-and-merging.md#the-ci-watch-loop),
  [Marking a draft ready](pull-requests/skill-map.md#marking-a-draft-ready),
  [Creating an integration branch and repointing at it](pull-requests/skill-map.md#creating-an-integration-branch)
- **Shapes and lines**: [The Legend](flow-web/index.md#the-legend)

<!-- /generated -->

### The Issue Gate

The issue gate (planned) treats every change to the issues as a row of one editable plan, checks the
plan against the structural rules and applies the approved rows. The flow for filing an issue and
the flow for reorganizing a plan's issues call it. The gate is drawn as:

<!-- generated: flow shared.gate -->

```mermaid
---
title: "The issue gate (planned)"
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
  subgraph flow_shared_gate["issue gate"]
    shared_gate_plan["The issue gate: every change is a row of one editable plan (planned)"]
    shared_gate_valid{{"Do the structural rules hold? (an xl leaf has two children; a child shares its parent's milestone; three levels at most) (planned)<br/><i>script decides</i>"}}
    shared_gate_refuse("The row is refused (planned)")
    shared_gate_approve("The developer edits the plan and approves it once (planned)")
    shared_gate_drift{{"Did an issue change since the scan? (planned)<br/><i>script decides</i>"}}
    shared_gate_rescan("The apply stops, and asks for a new scan (planned)")
    shared_gate_apply[/"One apply script: milestones, parents, children, then moves, with done-flags (planned)<br/><i>via github</i>"/]
    shared_gate_decline[/"A hidden marker records each declined row, raised again only after a change (planned)<br/><i>via github</i>"/]
    shared_gate_done("Applied, and a second run repeats nothing (planned)")
  end
  shared_gate_plan -.-> shared_gate_valid
  shared_gate_valid -.->|"no"| shared_gate_refuse
  shared_gate_valid -.->|"yes: a dry run, then the plan is shown"| shared_gate_approve
  shared_gate_valid -.->|"yes, and the request or a rule is already the approval"| shared_gate_drift
  shared_gate_approve -.->|"approved rows"| shared_gate_drift
  shared_gate_approve -.->|"declined rows"| shared_gate_decline
  shared_gate_drift -.->|"yes"| shared_gate_rescan
  shared_gate_drift -.->|"no"| shared_gate_apply
  shared_gate_apply -.-> shared_gate_done
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef planned stroke-dasharray:4 3
  class shared_gate_plan step
  class shared_gate_valid,shared_gate_drift decision
  class shared_gate_refuse,shared_gate_rescan,shared_gate_done leaf
  class shared_gate_approve ask
  class shared_gate_apply,shared_gate_decline write
  class shared_gate_plan,shared_gate_valid,shared_gate_refuse,shared_gate_approve,shared_gate_drift,shared_gate_rescan,shared_gate_apply,shared_gate_decline,shared_gate_done planned
  style flow_shared_gate fill:#f8fafc,stroke:#cbd5e1,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1,2,3,4,5,6,7,8 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Reached from**: [Filing](issues/index.md#filing),
  [The grooming run and its checks](issues/index.md#the-grooming-run-and-its-checks) (planned)
- **Shapes and lines**: [The Legend](flow-web/index.md#the-legend)

<!-- /generated -->

### The Feedback Pipeline

The feedback pipeline rates, renders and posts what a session says on a pull request: review
findings, replies, comments and edits. The reply step of the addressing flow calls it, and
`pr-feedback` and `pr-submitting-review` are its two entry routes. The detail of each route is on
[Feedback Path](./pull-requests/feedback-path.md). The pipeline is drawn as:

<!-- generated: flow shared.pipe -->

```mermaid
---
title: "The feedback pipeline"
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
  subgraph flow_shared_pipe["pr-feedback, pr-submitting-review and the review-write gate"]
    shared_pipe_in["Review findings arrive as typed items for submit-review; a reply, comment or edit arrives at pr-feedback as a body"]
    shared_pipe_render["Each item rated within its severity band, same-subject items collapsed across the three parts, then rendered"]
    shared_pipe_event{{"Is an event named or derived?<br/><i>script decides</i>"}}
    shared_pipe_pending("Held as a pending review, and in the ledger")
    shared_pipe_gate{{"Review-write gate: does the ledger record this reply, comment or edit, and does no capture hold a review post?<br/><i>hook decides</i>"}}
    shared_pipe_denied("Denied, naming the pr-feedback command; a review post under a capture is saved")
    shared_pipe_post[/"Posted to GitHub, and the outcome recorded in the review ledger<br/><i>via github</i>"/]
    shared_pipe_dedupe["Deduped against the threads other reviewers already left (planned)"]
    shared_pipe_compgate{{"A review post: does the round record a complete composition? (planned)<br/><i>hook decides</i>"}}
    shared_pipe_marker[/"The hidden state marker is written (planned)<br/><i>via github</i>"/]
  end
  shared_pipe_in --> shared_pipe_render
  shared_pipe_render --> shared_pipe_event
  shared_pipe_event -->|"no: a draft, or a post mode of pending"| shared_pipe_pending
  shared_pipe_event -->|"yes, or it is a reply"| shared_pipe_gate
  shared_pipe_gate -->|"yes"| shared_pipe_post
  shared_pipe_gate -->|"no"| shared_pipe_denied
  shared_pipe_render -.-> shared_pipe_dedupe
  shared_pipe_dedupe -.-> shared_pipe_event
  shared_pipe_gate -.->|"a review post"| shared_pipe_compgate
  shared_pipe_compgate -.->|"yes"| shared_pipe_post
  shared_pipe_compgate -.->|"no"| shared_pipe_denied
  shared_pipe_post -.-> shared_pipe_marker
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef planned stroke-dasharray:4 3
  class shared_pipe_in,shared_pipe_render,shared_pipe_dedupe step
  class shared_pipe_event,shared_pipe_gate,shared_pipe_compgate decision
  class shared_pipe_pending,shared_pipe_denied leaf
  class shared_pipe_post,shared_pipe_marker write
  class shared_pipe_dedupe,shared_pipe_compgate,shared_pipe_marker planned
  style flow_shared_pipe fill:#f8fafc,stroke:#cbd5e1,color:#1e293b
  linkStyle 0,1,2,3,4,5 stroke:#334155,stroke-width:1.3px
  linkStyle 6,7,8,9,10,11 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Reached from**:
  [Replying, and the answered check](pull-requests/feedback-path.md#a-one-off-reply-comment-or-edit)
- **Shapes and lines**: [The Legend](flow-web/index.md#the-legend)

<!-- /generated -->
