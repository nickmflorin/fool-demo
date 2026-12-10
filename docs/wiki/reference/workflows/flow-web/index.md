# Flow Web

The flow web draws the pull request, issue and milestone flows as one web of entry points, outside
events, decisions, steps, agent calls, writes, questions and end states. One data file, `flow.yaml`,
holds every node and edge, and each flow is drawn from it twice: as a Mermaid diagram in the section
of the workflow pages that documents the flow, and inside one of the SVG views on this page.
`yarn docs:diagram:flows` writes the views and every diagram region a page claims, and
`yarn docs:diagram:flows:check` fails when a committed view or region differs from what the
generator renders, when a build state disagrees with what the repository commits, or when a claim is
missing, doubled or names nothing `flow.yaml` declares. Both forms draw the steps that are built
beside the steps that are only planned, and each box shows which it is.

## Content

This folder is the map of the flows: a reader finds where a request enters, what decides each branch
and where the branch ends.

### What Belongs Here

This folder holds `flow.yaml` and the views rendered from it, and this page holds the table of
clusters and the legend generated from the same file and states how to read both forms of diagram.

### What Does Not

Three neighboring subjects have homes of their own:

- **How a pull request flow runs, in prose and with its diagram**:
  [Pull Request Workflows](../pull-requests/index.md)
- **How an issue or a milestone flow runs, in prose and with its diagram**:
  [Issues](../issues/index.md)
- **What one skill does**: [Skills](../../ai/skills/index.md)

## The Clusters

A cluster is a group of flows that serve one subject, such as filing an issue or reviewing a pull
request, and every flow belongs to one. The table below is generated from `flow.yaml`, one row per
cluster, and links each cluster to its cluster map and each flow to the section that documents it,
beside the requests that enter the cluster:

<!-- generated: flow-web clusters -->

| Cluster                                                                                         | Flows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Entered from                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Pull request lifecycle](../pull-requests/index.md#pull-request-lifecycle)                      | [Creating a pull request](../pull-requests/skill-map.md#creating-a-pull-request), [Marking a draft ready](../pull-requests/skill-map.md#marking-a-draft-ready), [Pushing, and the step after any push](../pull-requests/skill-map.md#pushing-and-the-step-after-any-push), [Writing and refreshing the body](../pull-requests/skill-map.md#writing-and-refreshing-the-body), [Merging when asked](../pull-requests/landing-and-merging.md#the-merge-gate), [Following up what a pull request left](../pull-requests/landing-and-merging.md#following-up-what-a-pull-request-left) (planned), [Landing one pull request](../pull-requests/landing-and-merging.md#how-the-skills-delegate) | Create a pull request for this, Open a draft pull request, Mark the draft ready, Push this, Update the description, Merge this pull request, Follow up what pull request N left, Get this pull request in                                                                                                                                     |
| [Stacks, bulk runs and watching](../pull-requests/index.md#stacks-bulk-runs-and-watching)       | [Rebasing a pull request or a stack](../pull-requests/stacking-and-rebasing.md#the-rebase-flow), [Rebasing many through their sessions](../pull-requests/stacking-and-rebasing.md#routing-a-bulk-request), [Splitting a branch](../pull-requests/skill-map.md#splitting-a-branch), [Managing and watching](../pull-requests/skill-map.md#several-pull-requests), [Where the developer is needed](../pull-requests/skill-map.md#where-the-developer-is-needed), [Creating an integration branch and repointing at it](../pull-requests/skill-map.md#creating-an-integration-branch)                                                                                                       | Rebase this pull request, the stack, or all of mine, Run these actions over my pull requests, Split this branch into pull requests, Which pull requests need my re-review?, Where am I needed?, Create an integration branch, or repoint my pull requests at it                                                                               |
| [Linking a pull request to its issues](../issues/index.md#linking-a-pull-request-to-its-issues) | [Finding the issues](../issues/index.md#finding-the-issues), [Judging what the pull request finishes](../issues/index.md#judging-what-the-pull-request-finishes), [Does it close a milestoned issue?](../issues/index.md#does-it-close-a-milestoned-issue), [Recording the rulings](../issues/index.md#recording-the-rulings) (planned)                                                                                                                                                                                                                                                                                                                                                  | Which issues does this pull request close?, Is issue #n finished?, Gather pull requests into the integration branch                                                                                                                                                                                                                           |
| [Issue filing](../issues/index.md#filing-an-issue)                                              | [Drafting, and the duplicate pass](../issues/index.md#drafting-and-the-duplicate-pass), [Sibling apps, size and the extra-large rule](../issues/index.md#sibling-apps-size-and-the-extra-large-rule) (planned), [Filing](../issues/index.md#filing)                                                                                                                                                                                                                                                                                                                                                                                                                                      | Create an issue for this, Create these issues, Create an issue in milestone M, Create an issue under parent #n, Answer a finding with: file an issue, The improve plugin files an observation, Track an observation on its related issue                                                                                                      |
| [Milestone organization](../issues/index.md#milestones)                                         | [Choosing the milestone](../issues/index.md#choosing-the-milestone), [Work that spans milestones](../issues/index.md#work-that-spans-milestones) (planned), [Creating a milestone, and its sweep](../issues/index.md#creating-a-milestone-and-its-sweep), [A charter for an existing milestone](../issues/index.md#a-charter-for-an-existing-milestone) (planned), [Splitting a milestone along its seams](../issues/index.md#splitting-a-milestone-along-its-seams) (planned), [Consolidating milestones](../issues/index.md#consolidating-milestones) (planned), [A single named change](../issues/index.md#a-single-named-change)                                                     | Create a milestone, Give milestone M a charter, Split milestone M, Consolidate milestones A and B, Move issue #n, or re-parent it, Close milestone M                                                                                                                                                                                          |
| [Grooming, sizing and splitting](../issues/index.md#grooming)                                   | [The grooming run and its checks](../issues/index.md#the-grooming-run-and-its-checks) (planned), [Sizing, and splitting an issue](../issues/index.md#sizing-and-splitting-an-issue) (planned), [Reorganizing a plan's issues](../issues/index.md#reorganizing-a-plans-issues)                                                                                                                                                                                                                                                                                                                                                                                                            | Groom the backlog, Groom, or organize, milestone M, Size these issues, Split issue #n, Sync a plan and reorganize its issues                                                                                                                                                                                                                  |
| [Review and addressing](../pull-requests/index.md#review-and-addressing)                        | [The review round and its state](../pull-requests/skill-map.md#the-review-round-and-its-state), [Composing one review](../pull-requests/skill-map.md#composing-one-review), [Posting by mode](../pull-requests/skill-map.md#posting-by-mode), [A third-party or built-in review](../pull-requests/feedback-path.md#a-third-party-or-built-in-review-run), [Addressing feedback](../pull-requests/skill-map.md#the-addressing-flow), [Replying, and the answered check](../pull-requests/feedback-path.md#a-one-off-reply-comment-or-edit), [Reconciling the review ledgers](../pull-requests/feedback-path.md#the-review-ledger)                                                         | Review pull request N, Review my own pull request, Review the draft pull request, Run /code-review or a third-party review on a pull request, Address the feedback, Reply to this comment, Peer-review pull request N, Finish a stopped review from its handoff, Submit the review: approve, or request changes, Reconcile the review ledgers |
| [CI](../pull-requests/index.md#ci)                                                              | [Fixing CI](../pull-requests/skill-map.md#fixing-ci), [Watching the run](../pull-requests/landing-and-merging.md#the-ci-watch-loop), [Verifying locally](../pull-requests/skill-map.md#verifying-locally)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Fix the CI, Fix the CI and watch it, Fix the CI by establishing an issue for the work, Make it green locally, Watch CI on this pull request                                                                                                                                                                                                   |
| [Shared services](../index.md#shared-services)                                                  | [Pull request ownership](../index.md#pull-request-ownership), [The issue gate](../index.md#the-issue-gate) (planned), [The feedback pipeline](../index.md#the-feedback-pipeline)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                                                                                                                                                                                                                                                                                               |

<!-- /generated -->

## The Diagrams on the Workflow Pages

A page under `docs/wiki/reference/workflows/` claims a flow or a cluster with a pair of region
markers in the section that documents it, and `yarn docs:diagram:flows` writes the diagram between
them. The page's author writes the pair with nothing between them, under a sentence that says what
the diagram shows, and never edits what the generator writes there. A marker on a page outside that
folder, or inside a code block, claims nothing.

### The Region Markers

Each region opens with one of the markers below and closes with the closing marker that
[the diagrams rule](../../../practices/documentation/diagrams.md#a-generated-mermaid-diagram) gives,
which names no region. The generator reads a marker only where it fills a line of its own, so a
marker quoted in a table cell or a sentence, as in the table below, claims nothing:

| Opening marker                             | Claims                             | Allowed on |
| ------------------------------------------ | ---------------------------------- | ---------- |
| `<!-- generated: flow <flow id> -->`       | One flow, once in the whole web    | Any page   |
| `<!-- generated: cluster <cluster id> -->` | One cluster, once in the whole web | Any page   |
| `<!-- generated: flow-web clusters -->`    | The table of clusters              | This page  |
| `<!-- generated: flow-web legend -->`      | The legend of shapes and lines     | This page  |

### What a Region Holds

A region's body depends on whether its marker claims a flow or a cluster, and each body starts with
a Mermaid fence and continues with lines of links under it:

| Region  | The fence                               | The lines under the fence                                                              |
| ------- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| Flow    | The flow's steps                        | **Continues in**, **Reached from**, **Uses**, **Outside events**, **Shapes and lines** |
| Cluster | Each flow of the cluster, left to right | One list item per flow with its owner, then **Touches** and **Shapes and lines**       |

The generator writes each of the link lines only where it has something to link:

- **Continues in**: the flows a path leaves this flow for
- **Reached from**: the flows whose paths enter this flow
- **Uses**: the shared services the flow calls
- **Outside events**: each event outside Claude, with what notices it
- **Touches**: the other clusters whose flows this cluster's flows reach
- **Shapes and lines**: a link to [The Legend](#the-legend)

### The Claim Findings

`yarn docs:diagram:flows:check` reads every marker on the workflow pages against `flow.yaml`, and
fails on each claim finding:

- **Unclaimed**: a flow or a cluster `flow.yaml` declares that no page claims
- **Claimed twice**: a flow or a cluster that two markers claim, on one page or on two
- **Unknown id**: a marker naming a flow or a cluster `flow.yaml` does not declare

The two `flow-web` regions belong to this page rather than to the web, so they never raise an
unclaimed finding. A build state that disagrees with what the repository commits is a finding of its
own, listed under [The Build States](#the-build-states).

## The Views

Each view is one SVG rendered from `flow.yaml`, and this page embeds every view so a reader follows
a flow without opening the files. A view draws several flows together with the edges between them,
and a link on a box works only where the SVG file itself is open, since an image shown inside a page
carries no links. The views are these:

1. **Overview**: every cluster and flow on one page
2. **Creating, Marking Ready, Pushing and Describing**: a pull request from creation to its body
3. **Landing, Merging and Following Up**: one pull request into its base, and what it left
4. **Stacks, Bulk Runs and Watching**: rebasing, splitting, managing and surveying
5. **Linking a Pull Request to Its Issues**: what a pull request closes
6. **Issue Filing**: drafting and filing an issue
7. **Choosing the Milestone**: where a filed issue goes
8. **Creating, Adopting, Splitting and Consolidating Milestones**: changes to the milestones
9. **Grooming, Sizing, Splitting and Reorganizing**: changes to the backlog
10. **Reviewing**: a review round, from composing to posting
11. **Addressing Feedback, Replying and Reconciling**: answering a review
12. **CI**: failing checks, a watched run and local verification
13. **Shared Services**: the sub-flows the other views call

### Overview

The overview draws every cluster and flow on one page, with what owns each flow, the requests that
start it and the detail view that draws it.

![The flow web overview](../diagrams/workflow-overview.svg)

### Creating, Marking Ready, Pushing and Describing

This view follows a pull request from its creation through the step that follows any push and the
writing of its body.

![Creating, marking ready, pushing and describing a pull request](../pull-requests/diagrams/opening-pr.svg)

### Landing, Merging and Following Up

This view draws the landing of one pull request, a merge asked for, and the follow-up of what a
merged pull request left (planned).

![Landing, merging and following up](../pull-requests/diagrams/merging-pr.svg)

### Stacks, Bulk Runs and Watching

This view draws the rebase of one pull request or a stack, the rebase of many through their
sessions, the split of a branch, managing and watching, and the survey of where the developer is
needed.

![Stacks, bulk runs and watching](../pull-requests/diagrams/running-pr-stacks.svg)

### Linking a Pull Request to Its Issues

This view draws how the issues a pull request belongs to are found, how what it finishes is judged,
the closing-link check and the record of the rulings (planned).

![Linking a pull request to its issues](../issues/diagrams/linking-pr-issues.svg)

### Issue Filing

This view draws the drafting of an issue, the duplicate pass and the write, with the sibling apps,
the size and the extra-large rule (planned).

![Issue filing](../issues/diagrams/filing-issue.svg)

### Choosing the Milestone

This view draws how a filed issue is slotted into a milestone, and work that spans two or more
milestones (planned).

![Choosing the milestone](../issues/diagrams/choosing-milestone.svg)

### Creating, Adopting, Splitting and Consolidating Milestones

This view draws a new milestone and a single named change, with a charter for an existing milestone,
a split along seams and a consolidation (planned).

![Creating, adopting, splitting and consolidating milestones](../issues/diagrams/organizing-milestones.svg)

### Grooming, Sizing, Splitting and Reorganizing

This view draws the reorganizing of a plan's issues, with the grooming run and the sizing and
splitting of an issue (planned).

![Grooming, sizing, splitting and reorganizing](../issues/diagrams/grooming-issues.svg)

### Reviewing

This view draws a review round and its state, the composing of one review, its posting by mode, and
the capture of a third-party or built-in review.

![Reviewing](../pull-requests/diagrams/reviewing-pr.svg)

### Addressing Feedback, Replying and Reconciling

This view draws the answering of a review's threads, the check that every thread is answered, and
the reconciling of the review ledgers.

![Addressing feedback, replying and reconciling](../pull-requests/diagrams/addressing-pr-feedback.svg)

### CI

This view draws the fixing of failing checks, the watching of a run and verification on the local
machine.

![CI](../pull-requests/diagrams/fixing-ci.svg)

### Shared Services

This view draws pull request ownership and the feedback pipeline that the other views call, with the
issue gate (planned).

![Shared services](../diagrams/shared-services.svg)

## Reading the Diagrams

The Mermaid diagrams on the workflow pages and the SVG views share one vocabulary: the kinds of
node, the build states and the kinds of edge that `flow.yaml` declares. Each SVG view carries its
own legend, and the Mermaid diagrams share the one on this page.

### The Legend

The legend below is generated from `flow.yaml` and draws each kind of node, the planned mark and
each kind of line as a Mermaid diagram draws them, and the **Shapes and lines** line under every
region links to it:

<!-- generated: flow-web legend -->

```mermaid
---
title: "Shapes and lines"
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
  legend_entry(["request to Claude"])
  legend_event(["event outside Claude"])
  legend_decision{{"decision"}}
  legend_step["step"]
  legend_agent[["agent call"]]
  legend_write[/"write"/]
  legend_ask("question to the developer")
  legend_leaf("end state")
  legend_ghost["continues in another view"]
  legend_planned["Planned, not built yet (planned)"]
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef event fill:#fef9c3,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:5 3
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class legend_entry entry
  class legend_event event
  class legend_decision decision
  class legend_step,legend_planned step
  class legend_agent agent
  class legend_write write
  class legend_ask ask
  class legend_leaf leaf
  class legend_ghost ghost
  class legend_planned planned
```

| Line   | Meaning                       |
| ------ | ----------------------------- |
| `-->`  | flow, labelled by its branch  |
| `-.->` | uses a shared service         |
| `-.->` | what notices an outside event |

<!-- /generated -->

### The Kinds of Node

A node's kind says what the box stands for, and `flow.yaml` declares eight:

| Kind     | Legend label              | What it stands for                                                                                    |
| -------- | ------------------------- | ----------------------------------------------------------------------------------------------------- |
| entry    | request to Claude         | A request the developer makes of Claude                                                               |
| event    | event outside Claude      | Something that happens outside Claude, whose out-edges say what notices it                            |
| decision | decision                  | A question, with who answers it: a script, a skill, an agent, the developer, a hook or GitHub         |
| step     | step                      | Work a skill or a script does                                                                         |
| agent    | agent call                | A call to a read-only agent                                                                           |
| write    | write                     | A change to GitHub or the branch, through the issue gate, the feedback pipeline, a direct call or git |
| ask      | question to the developer | A question put to the developer                                                                       |
| leaf     | end state                 | Where a path ends                                                                                     |

A Mermaid diagram draws each kind in the shape and fill its SVG view gives it, and in the nearest
shape Mermaid has where it has no match: a box's corner is square or round, and the barred rectangle
becomes a parallelogram. A node's second line, in italics, carries the words the SVG prints at the
foot of the same box, such as `script decides` or an owner that differs from the flow's. An `event`
node is never a box in the Mermaid form, since the flow's **Outside events** line names each event
and what notices it.

### The Build States

Every flow and node is either built or planned, and a node that names none takes its flow's. A
planned part is marked by its outline and its text in a Mermaid diagram, never by colour alone:

| State   | In an SVG view                                     | In a Mermaid diagram                                                                    |
| ------- | -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| built   | Solid, with no mark                                | Solid, with no mark                                                                     |
| planned | Faded and dashed, as is every edge that touches it | A dashed outline and `(planned)` after its label, and every edge that touches it dashed |

The `owners` map of `flow.yaml` declares each owner as a `skill`, an `agent`, a `hook` or `other`,
and a step owned by `none` belongs to nobody. `yarn docs:diagram:flows:check` compares those
declarations with the skills, agents and hooks git tracks, and fails on each of these:

- **An owner the map does not declare, or declares and no step names**
- **An owner declared as a kind its committed definition is not**
- **A built step whose skill, agent or hook is not committed**
- **A step that is not built, whose owner is committed and which does not say `extends: true`**: the
  mark says the step adds to something that exists
- **`extends: true` on a built step, or on an owner that is not committed**
- **A committed workflow skill that owns no step**: one whose id starts `pr-`, `integration-`,
  `issue-`, `issues-` or `milestone-`, or `local-verifying`

A skill, an agent or a hook that exists on one machine alone is not committed, so its steps are not
built.

### The Kinds of Edge

An edge's style says how one node reaches the next, and a Mermaid diagram draws only the `flow`
edges inside a flow as lines, turning the rest into the link lines under it:

| Style | Legend label                  | What it means                                                    | In a Mermaid diagram                                                                                                                           |
| ----- | ----------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| flow  | flow, labelled by its branch  | The path a flow takes, with the branch it is on                  | An arrow labelled by its branch, ending at a box for the next flow where it leaves the flow, and a link under **Reached from** where it enters |
| event | what notices an outside event | What picks up an event that happened outside Claude              | A line under **Outside events**                                                                                                                |
| call  | uses a shared service         | A call into a shared sub-flow, drawn in the Shared Services view | A link under **Uses**                                                                                                                          |

### Following an Entry Point

A reader follows one request through the diagrams in four steps:

1. Find the request in [The Clusters](#the-clusters), in the row of the cluster it enters, and
   follow the cluster's link to its cluster map.
2. From the cluster map's list, follow the flow's link to the section that documents it.
3. Read the flow's diagram from the entry, reading each branch label at a decision.
4. Where the path leaves the flow, follow its link under **Continues in**, or under **Uses** for a
   shared service, and pick the path up at the node of the same name.

The SVG views under [The Views](#the-views) are the atlas for a path that crosses several flows,
since each draws several flows together with the edges between them.
