# Pull Request Workflows

This module describes how a pull request is reviewed, addressed, rebased, landed and merged, how the
skills that carry it call one another, and the vocabulary a review uses.

## Sections

1. [Skill Map](./skill-map.md): Which skill a request enters at, how the review, addressing, CI,
   splitting and bulk skills call the agents, scripts and skills beneath them, and the hooks that
   act on those calls
2. [A Feedback Item's Path to GitHub](./feedback-path.md): How a review, a reply, a comment and an
   edit reach a pull request through the recorded posting route, how a third-party review is
   captured, and what the review-write gate refuses
3. [Stacking and Rebasing](./stacking-and-rebasing.md): How open pull requests group into streams,
   the steps a rebase runs, the path a conflict takes to the conflict-resolver agent and the
   developer, and when a rebased branch is verified
4. [Landing and Merging](./landing-and-merging.md): Which skill takes a request to watch CI, merge
   or land a pull request, how they delegate, why a push waits for a run, the watch's lines and what
   the merge gate holds
5. [vocabulary/](./vocabulary/index.md): The severity ladder, the classification tree, a finding's
   properties, how its severity is computed, and the feedback item

## Structure

Child modules at this level are `[shared-subject]/`, one per subject that several pull request flows
read, such as the terms a review uses. A single flow is a page in this module and never a directory.

## Content

Each flow page follows one request from the skill that takes it to the state it ends in. The
[flow web](../flow-web/index.md) draws the same flows step by step, beside the steps that are only
planned. The views that cover pull requests are embedded under Flow Diagrams below.

### What Belongs Here

This module describes the flows a pull request goes through and the terms those flows share.

### What Does Not

Neighboring subjects have homes of their own:

- **What one pull request skill does**: [Skills](../../ai/skills/index.md)
- **How a review is run, posted and submitted by a contributor**:
  [Code Review](../../../practices/workflow/code-review.md)

## The Flows

The flow web groups the pull request flows into clusters, and the flows of one cluster spread over
several pages of this module, so each cluster's map sits on this index. A map draws the cluster's
flows and the other clusters they touch, and the list under it links each flow to the section that
draws it step by step. The clusters that cover pull requests are:

1. **Pull Request Lifecycle**: the flows of one pull request, from its creation to its merge and
   what it leaves to follow up
2. **Stacks, Bulk Runs and Watching**: the flows that act on more than one pull request or branch at
   a time
3. **Review and Addressing**: the reviewer's half of a review and the author's answer to it
4. **CI**: the flows that bring a pull request's checks to green, on GitHub and locally

### Pull Request Lifecycle

The lifecycle cluster follows one pull request from its creation to its merge and the follow-up
after it. Its map is drawn below:

<!-- generated: cluster pr -->

```mermaid
---
title: "Pull request lifecycle"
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
  f_pr_create["Creating a pull request"]
  f_pr_ready["Marking a draft ready"]
  f_pr_push["Pushing, and the step after any push"]
  f_pr_describe["Writing and refreshing the body"]
  f_pr_merge["Merging when asked"]
  f_pr_follow["Following up what a pull request left (planned)"]
  f_pr_land["Landing one pull request"]
  c_shared["Shared services"]
  c_link["Linking a pull request to its issues"]
  c_run["Stacks, bulk runs and watching"]
  c_file["Issue filing"]
  c_groom["Grooming, sizing and splitting"]
  c_review["Review and addressing"]
  c_ci["CI"]
  f_pr_create -.-> c_shared
  f_pr_create --> c_link
  c_link --> f_pr_describe
  f_pr_describe --> f_pr_create
  f_pr_describe --> f_pr_push
  f_pr_create --> f_pr_push
  f_pr_push --> f_pr_create
  f_pr_push --> f_pr_ready
  f_pr_create --> f_pr_describe
  f_pr_create --> f_pr_ready
  f_pr_ready --> c_link
  f_pr_push --> c_link
  f_pr_push --> f_pr_describe
  f_pr_push -.-> c_run
  f_pr_ready -.-> f_pr_push
  f_pr_merge -.-> c_shared
  f_pr_merge -.-> c_file
  f_pr_merge -.-> c_run
  f_pr_merge -.-> c_groom
  f_pr_follow -.-> c_review
  f_pr_follow -.-> f_pr_create
  c_run --> f_pr_merge
  c_run -.-> f_pr_follow
  c_review --> f_pr_push
  f_pr_push --> c_review
  f_pr_land -.-> c_shared
  f_pr_land --> f_pr_merge
  f_pr_land -.-> c_review
  f_pr_land -.-> c_run
  f_pr_land -.-> c_ci
  c_ci --> f_pr_land
  f_pr_merge --> f_pr_land
  c_run --> f_pr_land
  c_ci --> f_pr_describe
  f_pr_ready -.-> c_shared
  c_run --> f_pr_create
  f_pr_create -.-> f_pr_follow
  f_pr_create -.-> c_ci
  f_pr_push -.-> c_ci
  f_pr_ready -.-> c_ci
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_pr fill:#eff6ff,stroke:#93c5fd
  classDef planned stroke-dasharray:4 3
  class f_pr_create,f_pr_ready,f_pr_push,f_pr_describe,f_pr_merge,f_pr_follow,f_pr_land flow
  class c_shared,c_link,c_run,c_file,c_groom,c_review,c_ci ghost
  class f_pr_create,f_pr_ready,f_pr_push,f_pr_describe,f_pr_merge,f_pr_follow,f_pr_land cluster_pr
  class f_pr_follow planned
  linkStyle 0,15,25,27,28,29,34 stroke:#64748b,stroke-width:1.5px,stroke-dasharray:2 4
  linkStyle 1,2,3,4,5,6,7,8,9,10,11,12,21,23,24,26,30,31,32,33,35 stroke:#334155,stroke-width:1.3px
  linkStyle 13,14,16,17,18,37,38,39 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:6 4
  linkStyle 19,20,22,36 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- [Creating a pull request](skill-map.md#creating-a-pull-request): `session`
- [Marking a draft ready](skill-map.md#marking-a-draft-ready): `session`
- [Pushing, and the step after any push](skill-map.md#pushing-and-the-step-after-any-push):
  `session`
- [Writing and refreshing the body](skill-map.md#writing-and-refreshing-the-body): `session`
- [Merging when asked](landing-and-merging.md#the-merge-gate): `pr-merging`
- [Following up what a pull request left](landing-and-merging.md#following-up-what-a-pull-request-left)
  (planned): `pr-following-up`
- [Landing one pull request](landing-and-merging.md#how-the-skills-delegate): `pr-landing`
- **Touches**: [Shared services](../index.md#shared-services),
  [Linking a pull request to its issues](../issues/index.md#linking-a-pull-request-to-its-issues),
  [Stacks, bulk runs and watching](#stacks-bulk-runs-and-watching),
  [Issue filing](../issues/index.md#filing-an-issue),
  [Grooming, sizing and splitting](../issues/index.md#grooming),
  [Review and addressing](#review-and-addressing), [CI](#ci)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Stacks, Bulk Runs and Watching

The stacks cluster holds the flows that act on several pull requests or branches at once, such as
rebasing a stack or splitting a branch. Its map is drawn below:

<!-- generated: cluster run -->

```mermaid
---
title: "Stacks, bulk runs and watching"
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
  f_run_rebase["Rebasing a pull request or a stack"]
  f_run_router["Rebasing many through their sessions"]
  f_run_split["Splitting a branch"]
  f_run_manage["Managing and watching"]
  f_run_survey["Where the developer is needed"]
  f_run_integration["Creating an integration branch and repointing at it"]
  c_pr["Pull request lifecycle"]
  c_shared["Shared services"]
  c_review["Review and addressing"]
  c_ci["CI"]
  c_pr -.-> f_run_manage
  c_pr -.-> f_run_survey
  c_pr -.-> f_run_rebase
  f_run_router --> f_run_rebase
  f_run_rebase -.-> c_shared
  f_run_rebase -.-> f_run_manage
  f_run_manage --> c_review
  f_run_manage --> c_ci
  f_run_manage --> f_run_rebase
  f_run_manage --> c_pr
  c_review --> f_run_manage
  c_review -.-> f_run_survey
  c_ci -.-> f_run_manage
  f_run_rebase --> c_ci
  f_run_split --> f_run_rebase
  f_run_split --> f_run_manage
  f_run_manage -.-> f_run_survey
  c_ci -.-> f_run_survey
  f_run_split --> c_pr
  f_run_integration -.-> c_shared
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_run fill:#eef2ff,stroke:#a5b4fc
  class f_run_rebase,f_run_router,f_run_split,f_run_manage,f_run_survey,f_run_integration flow
  class c_pr,c_shared,c_review,c_ci ghost
  class f_run_rebase,f_run_router,f_run_split,f_run_manage,f_run_survey,f_run_integration cluster_run
  linkStyle 0,1,2,5,11,12,17 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:6 4
  linkStyle 3,6,7,8,9,10,13,14,15,18 stroke:#334155,stroke-width:1.3px
  linkStyle 4,16,19 stroke:#64748b,stroke-width:1.5px,stroke-dasharray:2 4
```

- [Rebasing a pull request or a stack](stacking-and-rebasing.md#the-rebase-flow): `pr-rebasing`
- [Rebasing many through their sessions](stacking-and-rebasing.md#routing-a-bulk-request):
  `pr-rebasing`
- [Splitting a branch](skill-map.md#splitting-a-branch): `pr-splitting-branches`
- [Managing and watching](skill-map.md#several-pull-requests): `pr-managing`
- [Where the developer is needed](skill-map.md#where-the-developer-is-needed): `pr-surveying`
- [Creating an integration branch and repointing at it](skill-map.md#creating-an-integration-branch):
  `integration-branch`
- **Touches**: [Pull request lifecycle](#pull-request-lifecycle),
  [Shared services](../index.md#shared-services), [Review and addressing](#review-and-addressing),
  [CI](#ci)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Review and Addressing

The review cluster holds both halves of a review: the reviewer's round and post, and the author's
answer to the feedback. Its map is drawn below:

<!-- generated: cluster review -->

```mermaid
---
title: "Review and addressing"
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
  f_review_round["The review round and its state"]
  f_review_compose["Composing one review"]
  f_review_post["Posting by mode"]
  f_review_capture["A third-party or built-in review"]
  f_review_addr["Addressing feedback"]
  f_review_answer["Replying, and the answered check"]
  f_review_reconcile["Reconciling the review ledgers"]
  c_pr["Pull request lifecycle"]
  c_run["Stacks, bulk runs and watching"]
  c_shared["Shared services"]
  c_file["Issue filing"]
  c_ci["CI"]
  c_pr --> f_review_answer
  c_run --> f_review_round
  c_run --> f_review_addr
  f_review_round --> f_review_compose
  f_review_round --> f_review_answer
  f_review_compose --> f_review_post
  f_review_post --> f_review_addr
  f_review_capture --> f_review_round
  f_review_addr -.-> c_shared
  f_review_addr --> f_review_answer
  f_review_addr --> c_file
  f_review_answer -.-> c_shared
  f_review_addr -.-> c_run
  f_review_round --> c_run
  c_ci -.-> f_review_addr
  f_review_round -.-> c_shared
  f_review_post -.-> c_shared
  f_review_post --> f_review_round
  f_review_post --> f_review_answer
  f_review_round -.-> f_review_post
  f_review_addr --> c_ci
  f_review_addr --> c_pr
  c_pr --> f_review_addr
  f_review_answer --> f_review_capture
  f_review_answer --> f_review_post
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_review fill:#f5f3ff,stroke:#c4b5fd
  class f_review_round,f_review_compose,f_review_post,f_review_capture,f_review_addr,f_review_answer,f_review_reconcile flow
  class c_pr,c_run,c_shared,c_file,c_ci ghost
  class f_review_round,f_review_compose,f_review_post,f_review_capture,f_review_addr,f_review_answer,f_review_reconcile cluster_review
  linkStyle 0,1,2,3,4,5,6,7,9,10,13,17,18,20,21,22,23,24 stroke:#334155,stroke-width:1.3px
  linkStyle 8,11,15,16 stroke:#64748b,stroke-width:1.5px,stroke-dasharray:2 4
  linkStyle 12,14,19 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:6 4
```

- [The review round and its state](skill-map.md#the-review-round-and-its-state): `pr-reviewing`
- [Composing one review](skill-map.md#composing-one-review): `pr-reviewing`
- [Posting by mode](skill-map.md#posting-by-mode):
  `pr-submitting-review, through pr-peer-reviewing and pr-self-reviewing`
- [A third-party or built-in review](feedback-path.md#a-third-party-or-built-in-review-run):
  `review-routing`
- [Addressing feedback](skill-map.md#the-addressing-flow): `pr-addressing`
- [Replying, and the answered check](feedback-path.md#a-one-off-reply-comment-or-edit):
  `pr-feedback`
- [Reconciling the review ledgers](feedback-path.md#the-review-ledger): `pr-reconciling-reviews`
- **Touches**: [Pull request lifecycle](#pull-request-lifecycle),
  [Stacks, bulk runs and watching](#stacks-bulk-runs-and-watching),
  [Shared services](../index.md#shared-services),
  [Issue filing](../issues/index.md#filing-an-issue), [CI](#ci)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### CI

The CI cluster holds the flows that bring a pull request's checks to green, on GitHub and locally.
Its map is drawn below:

<!-- generated: cluster ci -->

```mermaid
---
title: "CI"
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
  f_ci_fix["Fixing CI"]
  f_ci_watch["Watching the run"]
  f_ci_local["Verifying locally"]
  c_run["Stacks, bulk runs and watching"]
  c_review["Review and addressing"]
  c_pr["Pull request lifecycle"]
  c_link["Linking a pull request to its issues"]
  c_shared["Shared services"]
  c_run --> f_ci_fix
  f_ci_watch -.-> c_review
  f_ci_watch -.-> c_run
  c_review --> f_ci_local
  c_pr -.-> f_ci_watch
  f_ci_watch --> c_pr
  c_run --> f_ci_local
  c_run --> f_ci_watch
  f_ci_fix --> c_link
  f_ci_fix --> c_pr
  f_ci_fix -.-> c_shared
  f_ci_fix -.-> f_ci_local
  f_ci_fix --> f_ci_watch
  f_ci_watch -.-> c_shared
  f_ci_watch -.-> f_ci_fix
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_ci fill:#fff7ed,stroke:#fdba74
  class f_ci_fix,f_ci_watch,f_ci_local flow
  class c_run,c_review,c_pr,c_link,c_shared ghost
  class f_ci_fix,f_ci_watch,f_ci_local cluster_ci
  linkStyle 0,3,5,6,7,8,9,12 stroke:#334155,stroke-width:1.3px
  linkStyle 1,2 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:6 4
  linkStyle 4,10,11,13,14 stroke:#64748b,stroke-width:1.5px,stroke-dasharray:2 4
```

- [Fixing CI](skill-map.md#fixing-ci): `pr-fixing-ci`
- [Watching the run](landing-and-merging.md#the-ci-watch-loop): `pr-watching-ci`
- [Verifying locally](skill-map.md#verifying-locally): `local-verifying`
- **Touches**: [Stacks, bulk runs and watching](#stacks-bulk-runs-and-watching),
  [Review and addressing](#review-and-addressing),
  [Pull request lifecycle](#pull-request-lifecycle),
  [Linking a pull request to its issues](../issues/index.md#linking-a-pull-request-to-its-issues),
  [Shared services](../index.md#shared-services)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->
