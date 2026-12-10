<!-- cspell:ignore sweepq asis nolink partof -->

# Issue Workflows

This module describes how an issue is filed, placed in a milestone, linked to the pull request that
does its work and kept in order, and how a milestone is created and closed. No skill owns an issue
or milestone flow: the session does most of the work itself, under the committed rules, and the
steps a skill would take are planned.

## Sections

This module has no child pages for its flows: each flow is described in a section of this page,
after `## Content`. Its only child module holds the generated views of those flows.

1. [Issue Flow Diagrams](./diagrams/index.md): the generated SVG views of the issue, milestone and
   issue-linking flows

## Structure

Child modules at this level are `[view-set]/`, one per set of generated views of the flows this
module describes. A flow is a section of this page and never a child module, and the views of pull
request flows belong to the pull request module's own set.

## Content

Every flow on this page starts from a request to Claude, from a pull request's CI check, or from a
script that files an issue for a reason of its own. The rules that bind the session's own steps are
[Work Attribution](../../../practices/workflow/work-attribution.md), which has every pull request
link an issue and every issue carry a milestone, and
[Issue Details Follow Decisions](../../../practices/workflow/issue-details-follow-decisions.md).
Each section draws its flows step by step, in diagrams generated from the
[flow web](../flow-web/index.md), which also draws them as SVG views.

### What Belongs Here

This module describes the order each issue and milestone flow runs in, what starts it and where it
ends.

### What Does Not

Neighboring subjects have homes of their own:

- **What a pull request does once its issues are linked**:
  [Pull Request Workflows](../pull-requests/index.md)
- **What one skill does**: [Skills](../../ai/skills/index.md)
- **What a contributor must do when filing an issue or opening a pull request**:
  [Work Attribution](../../../practices/workflow/work-attribution.md)

## Filing an Issue

The session files an issue itself when the developer asks for one, or for several, or answers a
finding with "file an issue". The planned filing steps are:

- **An `issue-creating` skill and an `issue-matcher` agent that run a duplicate pass, ask which
  sibling apps an issue applies to, size it and split an extra-large one**: (planned)
- **An issue gate that applies every change as a row of one plan the developer approves once**:
  (planned)

The cluster map draws the filing flows, each linked to its subsection, and the clusters they reach:

<!-- generated: cluster file -->

```mermaid
---
title: "Issue filing"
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
  f_file_draft["Drafting, and the duplicate pass"]
  f_file_shape["Sibling apps, size and the extra-large rule (planned)"]
  f_file_apply["Filing"]
  c_pr["Pull request lifecycle"]
  c_link["Linking a pull request to its issues"]
  c_ms["Milestone organization"]
  c_shared["Shared services"]
  c_groom["Grooming, sizing and splitting"]
  c_review["Review and addressing"]
  c_pr -.-> f_file_apply
  c_link --> f_file_draft
  f_file_apply --> c_link
  f_file_draft -.-> f_file_shape
  f_file_shape -.-> c_ms
  c_ms --> f_file_apply
  f_file_apply --> c_shared
  f_file_draft -.-> c_groom
  f_file_draft -.-> c_link
  f_file_apply -.-> f_file_draft
  f_file_apply -.-> c_groom
  c_review --> f_file_draft
  f_file_draft --> c_ms
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_file fill:#f0fdf4,stroke:#86efac
  classDef planned stroke-dasharray:4 3
  class f_file_draft,f_file_shape,f_file_apply flow
  class c_pr,c_link,c_ms,c_shared,c_groom,c_review ghost
  class f_file_draft,f_file_shape,f_file_apply cluster_file
  class f_file_shape planned
  linkStyle 0,7,8,9,10 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:6 4
  linkStyle 1,2,5,6,11,12 stroke:#334155,stroke-width:1.3px
  linkStyle 3,4 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- [Drafting, and the duplicate pass](#drafting-and-the-duplicate-pass): `session`
- [Sibling apps, size and the extra-large rule](#sibling-apps-size-and-the-extra-large-rule)
  (planned): `issue-creating`
- [Filing](#filing): `session`
- **Touches**: [Pull request lifecycle](../pull-requests/index.md#pull-request-lifecycle),
  [Linking a pull request to its issues](#linking-a-pull-request-to-its-issues),
  [Milestone organization](#milestones), [Shared services](../index.md#shared-services),
  [Grooming, sizing and splitting](#grooming),
  [Review and addressing](../pull-requests/index.md#review-and-addressing)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Drafting, and the Duplicate Pass

The session drafts each issue from a template under `.github/ISSUE_TEMPLATE/` (a task, a bug or a
deferred item), and each template prompts for the milestone. An issue filed by hand on GitHub meets
no check until a pull request closing it reads its milestone. The diagram draws the drafting flow,
from each request to a draft, with the duplicate pass planned:

<!-- generated: flow file.draft -->

```mermaid
---
title: "Drafting, and the duplicate pass"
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
  subgraph flow_file_draft["session"]
    file_draft["issue-creating reads the docs, the code, the issues and the milestones, and drafts from a template (planned)<br/><i>issue-creating</i>"]
    file_dup["The duplicate detector shortlists near titles, open and closed, and the briefs against one another (planned)<br/><i>duplicate detector</i>"]
    file_match[["issue-matcher rules each near match (planned)<br/><i>issue-matcher</i>"]]
    file_rel{{"How does the draft relate to an existing issue? (planned)<br/><i>agent decides · issue-creating</i>"}}
    file_ask_overlap("It shares an acceptance criterion: narrow the draft, file it as a child, or file it as it is? (planned)<br/><i>issue-creating</i>")
    file_leaf_dup("A duplicate of an open issue: not filed, and the existing one is linked to the work the brief came from (planned)<br/><i>issue-creating</i>")
    file_ask_closed("A duplicate of a closed issue, shown with its state: go on with the draft? (planned)<br/><i>issue-creating</i>")
    file_hand["The session drafts the issue from a template"]
  end
  file_e_one(["Create an issue for this"])
  file_e_many(["Create these issues"])
  file_e_named(["Create an issue in milestone M"])
  file_e_child(["Create an issue under parent #n"])
  file_e_answer(["Answer a finding with: file an issue"])
  file_e_improve(["The improve plugin files an observation (planned)<br/><i>issue-creating</i>"])
  file_leaf_nothing("Nothing checks it until pr-issue-link reads its milestone on a closing pull request")
  ghost_file_shape["Sibling apps, size and the extra-large rule (planned)"]
  ghost_ms_slot["Choosing the milestone"]
  file_e_one -.-> file_draft
  file_e_many -.->|"each brief, in one plan"| file_draft
  file_e_named -.->|"--milestone"| file_draft
  file_e_child -.->|"names a parent"| file_draft
  file_e_answer -.->|"the deferred template, the source work passed as related"| file_draft
  file_e_improve -.-> file_draft
  file_draft -.-> file_dup
  file_dup -.-> file_match
  file_match -.-> file_rel
  file_rel -.->|"unrelated, or related: its milestone becomes a candidate"| ghost_file_shape
  file_rel -.->|"it overlaps"| file_ask_overlap
  file_rel -.->|"it duplicates an open issue: dropped once the developer says yes"| file_leaf_dup
  file_rel -.->|"it duplicates a closed issue"| file_ask_closed
  file_ask_overlap -.-> ghost_file_shape
  file_ask_closed -.->|"yes: the draft continues"| ghost_file_shape
  file_e_one --> file_hand
  file_e_many -->|"each brief"| file_hand
  file_e_named -->|"into that milestone"| file_hand
  file_e_child -->|"under the parent"| file_hand
  file_e_answer --> file_hand
  file_hand --> ghost_ms_slot
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class file_e_one,file_e_many,file_e_named,file_e_child,file_e_answer,file_e_improve entry
  class file_draft,file_dup,file_hand step
  class file_match agent
  class file_rel decision
  class file_ask_overlap,file_ask_closed ask
  class file_leaf_dup,file_leaf_nothing leaf
  class ghost_file_shape,ghost_ms_slot ghost
  class file_e_improve,file_draft,file_dup,file_match,file_rel,file_ask_overlap,file_leaf_dup,file_ask_closed,ghost_file_shape planned
  style flow_file_draft fill:#f0fdf4,stroke:#86efac,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 15,16,17,18,19,20 stroke:#334155,stroke-width:1.3px
```

- **Continues in**:
  [Sibling apps, size and the extra-large rule](#sibling-apps-size-and-the-extra-large-rule)
  (planned), [Choosing the milestone](#choosing-the-milestone)
- **Reached from**: [Finding the issues](#finding-the-issues),
  [Does it close a milestoned issue?](#does-it-close-a-milestoned-issue),
  [Addressing feedback](../pull-requests/skill-map.md#the-addressing-flow),
  [Judging what the pull request finishes](#judging-what-the-pull-request-finishes)
- **Outside events**: An issue is filed by hand on GitHub: noticed by
  [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned) · the next grooming
  run: no milestone, [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned) ·
  the next grooming run: xl with no children,
  [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned) · the next grooming
  run: a duplicate,
  [Judging what the pull request finishes](#judging-what-the-pull-request-finishes) · when a pull
  request links it, [Drafting, and the duplicate pass](#drafting-and-the-duplicate-pass) · at
  filing: the template only prompts
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Sibling Apps, Size and the Extra-Large Rule

Asking which sibling apps an issue applies to, sizing it and splitting an extra-large issue into
children are (planned). The diagram draws the flow:

<!-- generated: flow file.shape -->

```mermaid
---
title: "Sibling apps, size and the extra-large rule (planned)"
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
  subgraph flow_file_shape["issue-creating"]
    file_app{{"Does the brief name an app? (planned)<br/><i>skill decides</i>"}}
    file_sib[["Siblings from the codebase index; issue-matcher rules which already have the change (planned)<br/><i>issue-matcher</i>"]]
    file_ask_sib("Which sibling apps does it apply to? One parent, one child per app (planned)")
    file_size{{"What size? (from the brief, or one question) (planned)<br/><i>developer decides</i>"}}
    file_split["xl: issue-splitting drafts two or more children, and the issue becomes their parent (planned)<br/><i>issue-splitting</i>"]
  end
  ghost_ms_slot["Choosing the milestone"]
  file_app -.->|"no, or --no-siblings"| file_size
  file_app -.->|"yes"| file_sib
  file_sib -.-> file_ask_sib
  file_ask_sib -.-> file_size
  file_size -.->|"xs to l"| ghost_ms_slot
  file_size -.->|"xl"| file_split
  file_split -.-> ghost_ms_slot
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class file_app,file_size decision
  class file_sib agent
  class file_ask_sib ask
  class file_split step
  class ghost_ms_slot ghost
  class file_app,file_sib,file_ask_sib,file_size,file_split planned
  style flow_file_shape fill:#f0fdf4,stroke:#86efac,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1,2,3,4,5,6 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Choosing the milestone](#choosing-the-milestone)
- **Reached from**: [Drafting, and the duplicate pass](#drafting-and-the-duplicate-pass)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Filing

The session files each issue through `mcp__github__issue_write`, with its milestone and its parent
link, and the project board's workflow adds it to the board. Three scripts file or touch an issue
for a reason of their own:

- **The `main-red` job in `.github/workflows/ci.yml`**: opens an issue labelled `main-red`, or
  comments on the open one, when CI fails on `main` after a merge or on its schedule
- **The `improve` plugin**: records an observation against a related issue it was matched to, as
  [A Candidate Matched to a Tracked Issue](../../ai/plugins/improve/ledger.md#a-candidate-matched-to-a-tracked-issue)
  sets out
- **`docs-syncing-plan`**: on the developer's word, narrows and closes a plan's partly done issues
  and files the issues the `plan-analyst` agent proposed for the rest, as
  [the skill's reference page](../../ai/skills/docs-syncing-plan.md) sets out

The diagram draws each route to a filed issue, from the session, the scripts and GitHub itself:

<!-- generated: flow file.apply -->

```mermaid
---
title: "Filing"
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
  subgraph flow_file_apply["session"]
    file_plan{{"Does the run need a plan? (planned)<br/><i>script decides · issue-creating</i>"}}
    file_w_file[/"File the issues: template sections, type, labels, milestone, size, points, parent links (planned)<br/><i>via the issue gate · issue-creating</i>"/]
    file_board{{"Is the project scope present for the board fields? (planned)<br/><i>script decides · issue-creating</i>"}}
    file_leaf_filed("Filed, with the milestone and its one-line reason; a reply of move reopens the milestone (planned)<br/><i>issue-creating</i>")
    file_leaf_incomplete("Filed, and the board fields are reported incomplete (planned)<br/><i>issue-creating</i>")
    file_w_hand[/"File the issue, with its milestone<br/><i>via github</i>"/]
    file_leaf_hand("Filed, and the board workflow adds it<br/><i>github</i>")
    file_w_track[/"Widen the related issue, or add a line to it<br/><i>via github · improve</i>"/]
    file_w_mainred[/"Open a main-red issue, or comment on the open one<br/><i>via github · ci.yml</i>"/]
  end
  file_e_track(["Track an observation on its related issue<br/><i>improve</i>"])
  ghost_link_judge["Judging what the pull request finishes"]
  ghost_shared_gate["The issue gate (planned)"]
  file_leaf_filed -.->|"filed for this pull request"| ghost_link_judge
  file_plan -.->|"no: one to three new issues from the developer's own briefs, applied at once"| file_w_file
  file_plan -.->|"yes: more than three issues, a new milestone, a parent with children, or anything existing changed"| ghost_shared_gate
  file_w_file -.-> file_board
  file_board -.->|"yes"| file_leaf_filed
  file_board -.->|"no"| file_leaf_incomplete
  file_leaf_hand -->|"filed for this pull request"| ghost_link_judge
  file_w_hand --> file_leaf_hand
  file_e_track --> file_w_track
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class file_plan,file_board decision
  class file_w_file,file_w_hand,file_w_track,file_w_mainred write
  class file_leaf_filed,file_leaf_incomplete,file_leaf_hand leaf
  class file_e_track entry
  class ghost_link_judge,ghost_shared_gate ghost
  class file_plan,file_w_file,file_board,file_leaf_filed,file_leaf_incomplete,ghost_shared_gate planned
  style flow_file_apply fill:#f0fdf4,stroke:#86efac,color:#1e293b
  linkStyle 0,1,2,3,4,5 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 6,7,8 stroke:#334155,stroke-width:1.3px
```

- **Continues in**:
  [Judging what the pull request finishes](#judging-what-the-pull-request-finishes),
  [The issue gate](../index.md#the-issue-gate) (planned)
- **Reached from**: [Choosing the milestone](#choosing-the-milestone)
- **Outside events**: An issue is edited, moved or closed by hand: noticed by
  [The issue gate](../index.md#the-issue-gate) (planned) · an apply in flight stops,
  [The issue gate](../index.md#the-issue-gate) (planned) · a proposal put back by hand reads as
  declined, [Drafting, and the duplicate pass](#drafting-and-the-duplicate-pass) · otherwise; GitHub
  closes an issue when a pull request with a closing link merges: noticed by
  [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned) · it may leave its
  milestone with no open issue, [The grooming run and its checks](#the-grooming-run-and-its-checks)
  (planned) · closed on a ruling older than the last push; CI fails on main after a merge or on its
  schedule: noticed by [Filing](#filing)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Milestones

Every issue the session files carries a milestone, and the session also creates, moves and closes
milestones when the developer asks. The planned milestone steps are:

- **A `milestone-creating` skill that drafts a charter, checks it for overlap and sweeps the issues
  that belong under it, and charters an existing milestone**: (planned)
- **`milestone-splitting` and `milestone-consolidating` skills**: (planned)

The cluster map draws the milestone flows, each linked to its subsection, and the clusters they
reach:

<!-- generated: cluster ms -->

```mermaid
---
title: "Milestone organization"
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
  f_ms_slot["Choosing the milestone"]
  f_ms_span["Work that spans milestones (planned)"]
  f_ms_create["Creating a milestone, and its sweep"]
  f_ms_adopt["A charter for an existing milestone (planned)"]
  f_ms_split["Splitting a milestone along its seams (planned)"]
  f_ms_merge["Consolidating milestones (planned)"]
  f_ms_direct["A single named change"]
  c_link["Linking a pull request to its issues"]
  c_file["Issue filing"]
  c_groom["Grooming, sizing and splitting"]
  c_shared["Shared services"]
  c_link --> f_ms_slot
  f_ms_slot --> c_link
  c_file --> f_ms_slot
  f_ms_slot --> c_file
  f_ms_slot --> f_ms_create
  f_ms_slot -.-> f_ms_span
  f_ms_span -.-> f_ms_slot
  f_ms_span -.-> f_ms_merge
  f_ms_create -.-> f_ms_adopt
  f_ms_create -.-> f_ms_merge
  f_ms_create --> f_ms_slot
  f_ms_split -.-> f_ms_create
  f_ms_merge -.-> f_ms_create
  f_ms_merge -.-> f_ms_adopt
  f_ms_direct --> f_ms_create
  f_ms_create -.-> c_groom
  f_ms_create -.-> c_shared
  c_groom -.-> f_ms_adopt
  c_groom -.-> f_ms_split
  c_groom -.-> f_ms_merge
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_ms fill:#fffbeb,stroke:#fcd34d
  classDef planned stroke-dasharray:4 3
  class f_ms_slot,f_ms_span,f_ms_create,f_ms_adopt,f_ms_split,f_ms_merge,f_ms_direct flow
  class c_link,c_file,c_groom,c_shared ghost
  class f_ms_slot,f_ms_span,f_ms_create,f_ms_adopt,f_ms_split,f_ms_merge,f_ms_direct cluster_ms
  class f_ms_span,f_ms_adopt,f_ms_split,f_ms_merge planned
  linkStyle 0,1,2,3,4,10,14 stroke:#334155,stroke-width:1.3px
  linkStyle 5,6,7,8,9,11,12,13,17,18,19 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 15,16 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:6 4
```

- [Choosing the milestone](#choosing-the-milestone): `session`
- [Work that spans milestones](#work-that-spans-milestones) (planned): `issue-creating`
- [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep): `session`
- [A charter for an existing milestone](#a-charter-for-an-existing-milestone) (planned):
  `milestone-creating`
- [Splitting a milestone along its seams](#splitting-a-milestone-along-its-seams) (planned):
  `milestone-splitting`
- [Consolidating milestones](#consolidating-milestones) (planned): `milestone-consolidating`
- [A single named change](#a-single-named-change): `session`
- **Touches**: [Linking a pull request to its issues](#linking-a-pull-request-to-its-issues),
  [Issue filing](#filing-an-issue), [Grooming, sizing and splitting](#grooming),
  [Shared services](../index.md#shared-services)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Choosing the Milestone

The session takes the milestone the request named, or the parent's where the request named a parent,
and otherwise picks an open milestone without asking. Nothing in the repository reads or writes a
milestone's charter. Reading every open charter against the draft and asking where the fit is
unclear are (planned). The diagram draws the choice, with its planned steps marked:

<!-- generated: flow ms.slot -->

```mermaid
---
title: "Choosing the milestone"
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
  subgraph flow_ms_slot["session"]
    ms_slot_start{{"Did the developer name a milestone? (planned)<br/><i>script decides · issue-creating</i>"}}
    ms_slot_exists{{"Does the name match a milestone? (planned)<br/><i>script decides · issue-creating</i>"}}
    ms_slot_out{{"Does its charter exclude the draft in its Out list? (planned)<br/><i>skill decides · issue-creating</i>"}}
    ms_ask_out("File there anyway, pick another, or create one? (planned)<br/><i>issue-creating</i>")
    ms_slot_better{{"Is another milestone the obvious fit, or does the work span two? (planned)<br/><i>skill decides · issue-creating</i>"}}
    ms_slot_parent{{"Does the brief name a parent? (planned)<br/><i>script decides · issue-creating</i>"}}
    ms_read["A reader fetches every open charter, and the skill reads them all against the draft (planned)<br/><i>issue-creating</i>"]
    ms_fit{{"How does the draft fit? (planned)<br/><i>skill decides · issue-creating</i>"}}
    ms_flag{{"What does --ask-milestone say? (planned)<br/><i>script decides · issue-creating</i>"}}
    ms_why{{"Why is the fit unclear? (planned)<br/><i>skill decides · issue-creating</i>"}}
    ms_ask_pick("Which milestone? Each is offered with its reason and open count, and a new one beside them (planned)<br/><i>issue-creating</i>")
    ms_ask_none("None fits (asked even under never): a new milestone, a weak fit, or hold the filing? (planned)<br/><i>issue-creating</i>")
    ms_leaf_held("The filing is held: no issue is filed without a milestone (planned)<br/><i>issue-creating</i>")
    ms_slot_done["The milestone is chosen, with its one-line reason (planned)<br/><i>issue-creating</i>"]
    ms_slot_hand["The session takes the named milestone, or picks an open one unasked"]
  end
  ghost_link_judge["Judging what the pull request finishes"]
  ghost_file_apply["Filing"]
  ghost_ms_create["Creating a milestone, and its sweep"]
  ghost_ms_span["Work that spans milestones (planned)"]
  ms_slot_done -.->|"linking: slotted, then judged"| ghost_link_judge
  ms_slot_done -.->|"filing"| ghost_file_apply
  ms_slot_start -.->|"yes"| ms_slot_exists
  ms_slot_start -.->|"no"| ms_slot_parent
  ms_slot_exists -.->|"yes"| ms_slot_out
  ms_slot_exists -.->|"no: offer to create it"| ms_ask_none
  ms_slot_out -.->|"yes"| ms_ask_out
  ms_slot_out -.->|"no"| ms_slot_better
  ms_ask_out -.->|"there anyway"| ms_slot_done
  ms_ask_out -.->|"another"| ms_read
  ms_ask_out -.->|"a new one"| ghost_ms_create
  ms_slot_better -.->|"neither; or another fits better: filed where named, with one line and the command that would move it"| ms_slot_done
  ms_slot_better -.->|"the work spans the named milestone and another"| ghost_ms_span
  ms_slot_parent -.->|"yes: the parent's milestone, with no question"| ms_slot_done
  ms_slot_parent -.->|"no"| ms_read
  ms_read -.-> ms_fit
  ms_fit -.->|"obvious: one charter covers it"| ms_flag
  ms_fit -.->|"unclear: two or more could hold it, or one with doubt"| ms_why
  ms_fit -.->|"none"| ms_ask_none
  ms_flag -.->|"every"| ms_ask_pick
  ms_flag -.->|"unclear or never: slotted, with one line"| ms_slot_done
  ms_why -.->|"two could hold it, or one with doubt"| ms_ask_pick
  ms_why -.->|"under never: the best fit, with a warning"| ms_slot_done
  ms_why -.->|"its related issues sit in two milestones"| ghost_ms_span
  ms_ask_pick -.->|"an existing one"| ms_slot_done
  ms_ask_pick -.->|"a new one"| ghost_ms_create
  ms_ask_none -.->|"a new one, with no sweep from a filing"| ghost_ms_create
  ms_ask_none -.->|"one of the three nearest, as a weak fit"| ms_slot_done
  ms_ask_none -.->|"hold"| ms_leaf_held
  ms_slot_hand --> ghost_file_apply
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class ms_slot_start,ms_slot_exists,ms_slot_out,ms_slot_better,ms_slot_parent,ms_fit,ms_flag,ms_why decision
  class ms_ask_out,ms_ask_pick,ms_ask_none ask
  class ms_read,ms_slot_done,ms_slot_hand step
  class ms_leaf_held leaf
  class ghost_link_judge,ghost_file_apply,ghost_ms_create,ghost_ms_span ghost
  class ms_slot_start,ms_slot_exists,ms_slot_out,ms_ask_out,ms_slot_better,ms_slot_parent,ms_read,ms_fit,ms_flag,ms_why,ms_ask_pick,ms_ask_none,ms_leaf_held,ms_slot_done,ghost_ms_span planned
  style flow_ms_slot fill:#fffbeb,stroke:#fcd34d,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 29 stroke:#334155,stroke-width:1.3px
```

- **Continues in**:
  [Judging what the pull request finishes](#judging-what-the-pull-request-finishes),
  [Filing](#filing), [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep),
  [Work that spans milestones](#work-that-spans-milestones) (planned)
- **Reached from**:
  [Judging what the pull request finishes](#judging-what-the-pull-request-finishes),
  [Sibling apps, size and the extra-large rule](#sibling-apps-size-and-the-extra-large-rule)
  (planned), [Work that spans milestones](#work-that-spans-milestones) (planned),
  [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep),
  [Drafting, and the duplicate pass](#drafting-and-the-duplicate-pass)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Work That Spans Milestones

Offering to gather work and its related issues that span two or more milestones is (planned). The
diagram draws the flow:

<!-- generated: flow ms.span -->

```mermaid
---
title: "Work that spans milestones (planned)"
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
  subgraph flow_ms_span["issue-creating"]
    ms_ask_span("The work and its related issues span two or more milestones: gather them? (planned)")
  end
  ghost_ms_slot["Choosing the milestone"]
  ghost_ms_merge["Consolidating milestones (planned)"]
  ms_ask_span -.->|"no: filed where chosen, and nothing moves"| ghost_ms_slot
  ms_ask_span -.->|"yes: milestone-consolidating, whose plan carries the moves"| ghost_ms_merge
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class ms_ask_span ask
  class ghost_ms_slot,ghost_ms_merge ghost
  class ms_ask_span,ghost_ms_merge planned
  style flow_ms_span fill:#fffbeb,stroke:#fcd34d,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Choosing the milestone](#choosing-the-milestone),
  [Consolidating milestones](#consolidating-milestones) (planned)
- **Reached from**: [Choosing the milestone](#choosing-the-milestone)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Creating a Milestone, and Its Sweep

The session creates a milestone itself with `gh api`, scoped so it can finish, as one change the
request approves. Nothing checks a new milestone for overlap with another. The diagram draws the
creation, with the planned charter, overlap check and sweep marked:

<!-- generated: flow ms.create -->

```mermaid
---
title: "Creating a milestone, and its sweep"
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
  subgraph flow_ms_create["session"]
    ms_create_draft["milestone-creating drafts the charter: Goal, In, Out and Done When (planned)<br/><i>milestone-creating</i>"]
    ms_create_overlap{{"Does the drafted charter duplicate or overlap an existing milestone? (planned)<br/><i>skill decides · milestone-creating</i>"}}
    ms_ask_existing("Extend the existing milestone, gather the overlapping work, or create the milestone as drafted? (planned)<br/><i>milestone-creating</i>")
    ms_create_sweepq{{"Does it sweep? (on when run directly or from a split; off from a filing) (planned)<br/><i>script decides · milestone-creating</i>"}}
    ms_sweep["The skill names the donor milestones from the charters, reads their open titles and the issues in no milestone, and proposes moves (planned)<br/><i>milestone-creating</i>"]
    ms_confirm[["issue-matcher: does each issue belong under the charter? (planned)<br/><i>issue-matcher</i>"]]
    ms_leaf_stays("An issue not confirmed stays where it is (planned)<br/><i>milestone-creating</i>")
    ms_w_moves[/"Set-milestone rows (a parent moves with its subtree), and an Out entry on each donor charter (planned)<br/><i>via the issue gate · milestone-creating</i>"/]
    ms_w_create[/"A create-milestone row, in the same plan as its moves (planned)<br/><i>via the issue gate · milestone-creating</i>"/]
    ms_leaf_created("The milestone exists, with its charter (planned)<br/><i>milestone-creating</i>")
    ms_create_hand[/"Create the milestone with gh api, scoped so it can finish<br/><i>via github</i>"/]
  end
  ms_e_create(["Create a milestone"])
  ms_leaf_nothing("Nothing notices: no charter, no sweep and no overlap check")
  ghost_ms_adopt["A charter for an existing milestone (planned)"]
  ghost_ms_merge["Consolidating milestones (planned)"]
  ghost_ms_slot["Choosing the milestone"]
  ms_e_create -.-> ms_create_draft
  ms_create_draft -.-> ms_create_overlap
  ms_create_overlap -.->|"neither"| ms_create_sweepq
  ms_create_overlap -.->|"it duplicates or overlaps one"| ms_ask_existing
  ms_ask_existing -.->|"extend: the existing milestone, its charter widened"| ghost_ms_adopt
  ms_ask_existing -.->|"gather: milestone-consolidating"| ghost_ms_merge
  ms_ask_existing -.->|"create it as drafted"| ms_create_sweepq
  ms_create_sweepq -.->|"yes"| ms_sweep
  ms_create_sweepq -.->|"no"| ms_w_create
  ms_sweep -.-> ms_confirm
  ms_confirm -.->|"confirmed"| ms_w_moves
  ms_confirm -.->|"not confirmed"| ms_leaf_stays
  ms_w_moves -.->|"creating: one plan, one approval"| ms_w_create
  ms_w_moves -.->|"consolidating: the emptied milestone closes"| ghost_ms_adopt
  ms_w_create -.-> ms_leaf_created
  ms_w_create -.->|"a filing asked for it"| ghost_ms_slot
  ms_e_create --> ms_create_hand
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class ms_e_create entry
  class ms_create_draft,ms_sweep step
  class ms_create_overlap,ms_create_sweepq decision
  class ms_ask_existing ask
  class ms_confirm agent
  class ms_leaf_stays,ms_leaf_created,ms_leaf_nothing leaf
  class ms_w_moves,ms_w_create,ms_create_hand write
  class ghost_ms_adopt,ghost_ms_merge,ghost_ms_slot ghost
  class ms_create_draft,ms_create_overlap,ms_ask_existing,ms_create_sweepq,ms_sweep,ms_confirm,ms_leaf_stays,ms_w_moves,ms_w_create,ms_leaf_created,ghost_ms_adopt,ghost_ms_merge planned
  style flow_ms_create fill:#fffbeb,stroke:#fcd34d,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 16 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [A charter for an existing milestone](#a-charter-for-an-existing-milestone)
  (planned), [Consolidating milestones](#consolidating-milestones) (planned),
  [Choosing the milestone](#choosing-the-milestone)
- **Reached from**: [Choosing the milestone](#choosing-the-milestone),
  [Splitting a milestone along its seams](#splitting-a-milestone-along-its-seams) (planned),
  [Consolidating milestones](#consolidating-milestones) (planned),
  [A single named change](#a-single-named-change)
- **Outside events**: A milestone is created by hand on GitHub: noticed by
  [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned) · the next grooming
  run, [Choosing the milestone](#choosing-the-milestone) · the next filing reads it by its title and
  issues, [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep) · at creation;
  A milestone is edited, renamed or closed by hand: noticed by
  [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned) · a charter the
  parser can no longer read, [The issue gate](../index.md#the-issue-gate) (planned) · moves put back
  by hand read as declined, [The grooming run and its checks](#the-grooming-run-and-its-checks)
  (planned) · the next grooming run: closed with open issues in it,
  [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep) · otherwise
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### A Charter for an Existing Milestone

Drafting a charter for an existing milestone from its title, its description and its issue titles is
(planned). The diagram draws the flow:

<!-- generated: flow ms.adopt -->

```mermaid
---
title: "A charter for an existing milestone (planned)"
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
  subgraph flow_ms_adopt["milestone-creating"]
    ms_adopt_draft["Drafts a charter from the title, the description and the issue titles (planned)"]
    ms_w_charter[/"An edit-charter row (planned)<br/><i>via the issue gate</i>"/]
    ms_leaf_chartered("The charter is in place (planned)")
    ms_w_close[/"A close-milestone row (planned)<br/><i>via the issue gate · issues-grooming</i>"/]
  end
  ms_e_adopt(["Give milestone M a charter (planned)"])
  ms_e_adopt -.-> ms_adopt_draft
  ms_adopt_draft -.-> ms_w_charter
  ms_w_charter -.-> ms_leaf_chartered
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef planned stroke-dasharray:4 3
  class ms_e_adopt entry
  class ms_adopt_draft step
  class ms_w_charter,ms_w_close write
  class ms_leaf_chartered leaf
  class ms_e_adopt,ms_adopt_draft,ms_w_charter,ms_leaf_chartered,ms_w_close planned
  style flow_ms_adopt fill:#fffbeb,stroke:#fcd34d,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1,2 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Reached from**: [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep),
  [Consolidating milestones](#consolidating-milestones) (planned),
  [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Splitting a Milestone Along Its Seams

Splitting a milestone into milestones that are each a separate deliverable is (planned). The diagram
draws the flow:

<!-- generated: flow ms.split -->

```mermaid
---
title: "Splitting a milestone along its seams (planned)"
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
  subgraph flow_ms_split["milestone-splitting"]
    ms_split_marker{{"Was a split declined, with no issue gained since? (planned)<br/><i>script decides</i>"}}
    ms_split_read["Reads its open titles and the charters of its neighbors (planned)"]
    ms_split_seams{{"Are there clusters that are separate deliverables, each with its own Done When? (planned)<br/><i>skill decides</i>"}}
    ms_leaf_asis("Left as it is, whatever its size (planned)")
  end
  ms_e_split(["Split milestone M (planned)"])
  ghost_ms_create["Creating a milestone, and its sweep"]
  ms_e_split -.-> ms_split_marker
  ms_split_marker -.->|"yes: not judged again"| ms_leaf_asis
  ms_split_marker -.->|"no"| ms_split_read
  ms_split_read -.-> ms_split_seams
  ms_split_seams -.->|"no"| ms_leaf_asis
  ms_split_seams -.->|"yes: once per child, its cluster as the candidates"| ghost_ms_create
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class ms_e_split entry
  class ms_split_marker,ms_split_seams decision
  class ms_split_read step
  class ms_leaf_asis leaf
  class ghost_ms_create ghost
  class ms_e_split,ms_split_marker,ms_split_read,ms_split_seams,ms_leaf_asis planned
  style flow_ms_split fill:#fffbeb,stroke:#fcd34d,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1,2,3,4,5 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep)
- **Reached from**: [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Consolidating Milestones

Consolidating two milestones into one is (planned). The diagram draws the flow:

<!-- generated: flow ms.merge -->

```mermaid
---
title: "Consolidating milestones (planned)"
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
  subgraph flow_ms_merge["milestone-consolidating"]
    ms_merge_read["Reads both charters and both sets of open titles (planned)"]
    ms_merge_how{{"Which resolution fits? (planned)<br/><i>skill decides</i>"}}
  end
  ms_e_merge(["Consolidate milestones A and B (planned)"])
  ghost_ms_create["Creating a milestone, and its sweep"]
  ghost_ms_adopt["A charter for an existing milestone (planned)"]
  ms_e_merge -.-> ms_merge_read
  ms_merge_read -.-> ms_merge_how
  ms_merge_how -.->|"one absorbs the other: each issue confirmed against the survivor; both give work to a new milestone"| ghost_ms_create
  ms_merge_how -.->|"both stay: sharper Out lists, or a contradiction edited out"| ghost_ms_adopt
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class ms_e_merge entry
  class ms_merge_read step
  class ms_merge_how decision
  class ghost_ms_create,ghost_ms_adopt ghost
  class ms_e_merge,ms_merge_read,ms_merge_how,ghost_ms_adopt planned
  style flow_ms_merge fill:#fffbeb,stroke:#fcd34d,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1,2,3 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep),
  [A charter for an existing milestone](#a-charter-for-an-existing-milestone) (planned)
- **Reached from**: [Work that spans milestones](#work-that-spans-milestones) (planned),
  [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep),
  [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### A Single Named Change

The session moves an issue to another milestone or another parent through the GitHub tools, and
closes a milestone with `gh api`, each as one change the request approves. The diagram draws each
route:

<!-- generated: flow ms.direct -->

```mermaid
---
title: "A single named change"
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
  subgraph flow_ms_direct["session"]
    ms_direct["One row through the gate, the request as its approval (planned)<br/><i>issue-creating</i>"]
    ms_direct_close["One row through the gate, the request as its approval, with no sweep (planned)<br/><i>milestone-creating</i>"]
    ms_direct_w_close[/"A close-milestone row (planned)<br/><i>via the issue gate · milestone-creating</i>"/]
    ms_direct_hand[/"Set the milestone or the parent through the GitHub tools<br/><i>via github</i>"/]
    ms_direct_close_hand[/"Close the milestone with gh api<br/><i>via github</i>"/]
  end
  ms_e_move(["Move issue #n, or re-parent it"])
  ms_e_close(["Close milestone M"])
  ghost_ms_create["Creating a milestone, and its sweep"]
  ms_e_move -.-> ms_direct
  ms_direct -.->|"a move or a re-parent"| ghost_ms_create
  ms_e_close -.-> ms_direct_close
  ms_direct_close -.-> ms_direct_w_close
  ms_e_move --> ms_direct_hand
  ms_e_close --> ms_direct_close_hand
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class ms_e_move,ms_e_close entry
  class ms_direct,ms_direct_close step
  class ms_direct_w_close,ms_direct_hand,ms_direct_close_hand write
  class ghost_ms_create ghost
  class ms_direct,ms_direct_close,ms_direct_w_close planned
  style flow_ms_direct fill:#fffbeb,stroke:#fcd34d,color:#1e293b
  linkStyle 0,1,2,3 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 4,5 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Creating a milestone, and its sweep](#creating-a-milestone-and-its-sweep)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Linking a Pull Request to Its Issues

Every pull request links the issues its work belongs to, and the body's lines decide which of them
close when it merges. The planned linking steps are:

- **A `pr-scanning-issues` skill that finds the issues a pull request belongs to and records each
  ruling on the pull request**: (planned)
- **Judging each acceptance criterion through the `issue-matcher` agent, and splitting an issue the
  work only partly finishes**: (planned)

The cluster map draws the linking flows, each linked to its subsection, and the clusters they reach:

<!-- generated: cluster link -->

```mermaid
---
title: "Linking a pull request to its issues"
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
  f_link_scan["Finding the issues"]
  f_link_judge["Judging what the pull request finishes"]
  f_link_check["Does it close a milestoned issue?"]
  f_link_record["Recording the rulings (planned)"]
  c_pr["Pull request lifecycle"]
  c_file["Issue filing"]
  c_ms["Milestone organization"]
  c_groom["Grooming, sizing and splitting"]
  c_ci["CI"]
  c_pr --> f_link_scan
  f_link_record -.-> c_pr
  f_link_scan -.-> f_link_record
  f_link_scan --> f_link_judge
  f_link_scan --> c_file
  c_file --> f_link_judge
  f_link_judge --> c_ms
  c_ms --> f_link_judge
  f_link_judge --> f_link_check
  f_link_check --> c_file
  f_link_check -.-> f_link_record
  c_groom --> f_link_scan
  c_ci --> f_link_scan
  c_pr -.-> f_link_check
  f_link_judge --> c_file
  f_link_judge --> c_pr
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_link fill:#fdf2f8,stroke:#f9a8d4
  classDef planned stroke-dasharray:4 3
  class f_link_scan,f_link_judge,f_link_check,f_link_record flow
  class c_pr,c_file,c_ms,c_groom,c_ci ghost
  class f_link_scan,f_link_judge,f_link_check,f_link_record cluster_link
  class f_link_record planned
  linkStyle 0,3,4,5,6,7,8,9,11,12,14,15 stroke:#334155,stroke-width:1.3px
  linkStyle 1,2,10 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 13 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:6 4
```

- [Finding the issues](#finding-the-issues): `session`
- [Judging what the pull request finishes](#judging-what-the-pull-request-finishes): `session`
- [Does it close a milestoned issue?](#does-it-close-a-milestoned-issue): `pr-issue-link`
- [Recording the rulings](#recording-the-rulings) (planned): `pr-scanning-issues`
- **Touches**: [Pull request lifecycle](../pull-requests/index.md#pull-request-lifecycle),
  [Issue filing](#filing-an-issue), [Milestone organization](#milestones),
  [Grooming, sizing and splitting](#grooming), [CI](../pull-requests/index.md#ci)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Finding the Issues

The session names the issue a pull request's work belongs to when it creates the pull request, and
files one where none exists. The diagram draws the search, with its planned steps marked:

<!-- generated: flow link.scan -->

```mermaid
---
title: "Finding the issues"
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
  subgraph flow_link_scan["session"]
    link_scan["pr-scanning-issues: attribution.mts applies what it can prove (a closing link, a commit scope, a branch name, a referenced pull request) (planned)<br/><i>pr-scanning-issues</i>"]
    link_marker{{"Is there a ruling marker, and was it written for this head? (planned)<br/><i>script decides · pr-scanning-issues</i>"}}
    link_match[["issue-matcher: which open issues does the work satisfy or advance? (planned)<br/><i>issue-matcher</i>"]]
    link_count{{"How many issues does the work belong to? (planned)<br/><i>skill decides · pr-scanning-issues</i>"}}
    link_cap{{"Is the change a feat, fix, perf or test? (planned)<br/><i>script decides · pr-scanning-issues</i>"}}
    link_ask_file("File the missing issue now? (planned)<br/><i>pr-scanning-issues</i>")
    link_leaf_nolink("No link is needed: the check exempts the type (planned)<br/><i>pr-scanning-issues</i>")
    link_leaf_missing("The issue is named as missing, and pr-issue-link fails (planned)<br/><i>pr-scanning-issues</i>")
    link_w_reparent[/"A set-parent row, where an issue belongs under another parent (planned)<br/><i>via the issue gate · pr-scanning-issues</i>"/]
    link_hand["The session names the issue the work belongs to"]
  end
  link_e_scan(["Which issues does this pull request close? (planned)<br/><i>pr-scanning-issues</i>"])
  groom_e_done(["Is issue #n finished? (planned)<br/><i>pr-scanning-issues</i>"])
  ghost_link_record["Recording the rulings (planned)"]
  ghost_link_judge["Judging what the pull request finishes"]
  ghost_file_draft["Drafting, and the duplicate pass"]
  link_e_scan -.-> link_scan
  link_scan -.-> link_marker
  link_marker -.->|"yes, for this head: nothing is judged again"| ghost_link_record
  link_marker -.->|"none, or the head moved"| link_match
  link_match -.-> link_count
  link_match -.->|"an issue belongs under another parent"| link_w_reparent
  link_count -.->|"none"| link_cap
  link_count -.->|"one or more"| ghost_link_judge
  link_cap -.->|"no"| link_leaf_nolink
  link_cap -.->|"yes"| link_ask_file
  link_ask_file -.->|"yes: issue-creating, with the related issues the scan found"| ghost_file_draft
  link_ask_file -.->|"no"| link_leaf_missing
  groom_e_done -.->|"the scan on each pull request linked to the issue"| link_scan
  link_hand -->|"none exists: file one"| ghost_file_draft
  link_hand -->|"one exists"| ghost_link_judge
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class link_e_scan,groom_e_done entry
  class link_scan,link_hand step
  class link_marker,link_count,link_cap decision
  class link_match agent
  class link_ask_file ask
  class link_leaf_nolink,link_leaf_missing leaf
  class link_w_reparent write
  class ghost_link_record,ghost_link_judge,ghost_file_draft ghost
  class link_e_scan,link_scan,link_marker,link_match,link_count,link_cap,link_ask_file,link_leaf_nolink,link_leaf_missing,link_w_reparent,groom_e_done,ghost_link_record planned
  style flow_link_scan fill:#fdf2f8,stroke:#f9a8d4,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 13,14 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Recording the rulings](#recording-the-rulings) (planned),
  [Judging what the pull request finishes](#judging-what-the-pull-request-finishes),
  [Drafting, and the duplicate pass](#drafting-and-the-duplicate-pass)
- **Reached from**:
  [Creating a pull request](../pull-requests/skill-map.md#creating-a-pull-request),
  [Marking a draft ready](../pull-requests/skill-map.md#marking-a-draft-ready),
  [Pushing, and the step after any push](../pull-requests/skill-map.md#pushing-and-the-step-after-any-push),
  [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned),
  [Fixing CI](../pull-requests/skill-map.md#fixing-ci)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Judging What the Pull Request Finishes

The session judges whether the work finishes each issue, and the judgment decides the line the body
carries:

- **Finished**: `Closes #n` in the body
- **Finished another way**: the issue body is amended to describe what was built, then `Closes #n`
- **Only advanced**: `Part of #n` in the body
- **Part of the concept undone**: a scope question to the developer

The diagram draws the judgment, with its planned steps marked:

<!-- generated: flow link.judge -->

```mermaid
---
title: "Judging what the pull request finishes"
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
  subgraph flow_link_judge["session"]
    link_ready{{"Does each issue have a milestone and acceptance criteria? (planned)<br/><i>script decides · pr-scanning-issues</i>"}}
    link_verdict[["issue-matcher rules each acceptance criterion: done, done differently, or not done (planned)<br/><i>issue-matcher</i>"]]
    link_outcome{{"What do the verdicts add up to? (planned)<br/><i>agent decides · pr-scanning-issues</i>"}}
    link_w_amend[/"Amend the issue body to describe what was built, keeping its concept (planned)<br/><i>via the issue gate · pr-scanning-issues</i>"/]
    link_rest{{"Is the rest still wanted? (the developer says, where the skill cannot tell) (planned)<br/><i>skill decides · pr-scanning-issues</i>"}}
    link_ask_scope("Scope question on a gap in the concept, never a silent drop")
    link_split["issue-splitting narrows the issue to what this pull request does; a new issue carries the rest, same milestone and parent (planned)<br/><i>issue-splitting</i>"]
    link_w_split[/"The narrowed issue and the new issue (planned)<br/><i>via the issue gate · pr-scanning-issues</i>"/]
    link_w_closes[/"Closes #n in the body<br/><i>via github</i>"/]
    link_w_partof[/"Part of #n in the body, and a comment on the issue saying what this pull request does (planned)<br/><i>via the issue gate · pr-scanning-issues</i>"/]
    link_judge_hand{{"Does the work finish the issue, finish it another way, or leave part?<br/><i>skill decides</i>"}}
    link_w_amend_hand[/"Amend the issue body to describe what was built<br/><i>via github</i>"/]
    link_w_partof_hand[/"Part of #n in the body<br/><i>via github</i>"/]
  end
  ghost_ms_slot["Choosing the milestone"]
  ghost_link_check["Does it close a milestoned issue?"]
  ghost_file_draft["Drafting, and the duplicate pass"]
  ghost_pr_describe["Writing and refreshing the body"]
  link_ready -.->|"yes"| link_verdict
  link_ready -.->|"no milestone: slotted now, by reading every charter"| ghost_ms_slot
  link_ready -.->|"no criteria: judged against the concept, and asked where unclear"| link_outcome
  link_verdict -.-> link_outcome
  link_outcome -.->|"every criterion done as written"| link_w_closes
  link_outcome -.->|"every criterion done, some differently"| link_w_amend
  link_outcome -.->|"some not done"| link_rest
  link_w_amend -.-> link_w_closes
  link_rest -.->|"yes: a later pull request in this stack finishes it"| link_w_partof
  link_rest -.->|"yes: as separate work"| link_split
  link_rest -.->|"no longer wanted"| link_ask_scope
  link_ask_scope -.->|"dropped, and the issue says so"| link_w_amend
  link_ask_scope -.->|"kept"| link_split
  link_split -.-> link_w_split
  link_w_split -.->|"Closes the narrowed issue"| link_w_closes
  link_w_closes --> ghost_link_check
  link_w_partof -.-> ghost_link_check
  link_judge_hand -->|"finished"| link_w_closes
  link_judge_hand -->|"finished another way"| link_w_amend_hand
  link_w_amend_hand --> link_w_closes
  link_judge_hand -->|"only advanced"| link_w_partof_hand
  link_judge_hand -->|"part of the concept left undone"| link_ask_scope
  link_ask_scope -->|"file the rest"| ghost_file_draft
  link_w_closes -->|"the body carries the line"| ghost_pr_describe
  link_w_partof_hand -->|"the body carries the line"| ghost_pr_describe
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class link_ready,link_outcome,link_rest,link_judge_hand decision
  class link_verdict agent
  class link_w_amend,link_w_split,link_w_closes,link_w_partof,link_w_amend_hand,link_w_partof_hand write
  class link_ask_scope ask
  class link_split step
  class ghost_ms_slot,ghost_link_check,ghost_file_draft,ghost_pr_describe ghost
  class link_ready,link_verdict,link_outcome,link_w_amend,link_rest,link_split,link_w_split,link_w_partof planned
  style flow_link_judge fill:#fdf2f8,stroke:#f9a8d4,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,16 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 15,17,18,19,20,21,22,23,24 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Choosing the milestone](#choosing-the-milestone),
  [Does it close a milestoned issue?](#does-it-close-a-milestoned-issue),
  [Drafting, and the duplicate pass](#drafting-and-the-duplicate-pass),
  [Writing and refreshing the body](../pull-requests/skill-map.md#writing-and-refreshing-the-body)
- **Reached from**: [Finding the issues](#finding-the-issues), [Filing](#filing),
  [Choosing the milestone](#choosing-the-milestone)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Does It Close a Milestoned Issue?

The `issue-link` job of `.github/workflows/pr-issue-link.yml` checks the result on every pull
request that is not a draft and targets a branch the workflow lists. It passes where the pull
request is exempt or closes an issue that carries a milestone, and fails otherwise.

The check reads GitHub's own closing links, so a number typed in the body without a closing keyword
does not count. A pull request is exempt where it carries the `no-issue` label or its title's
conventional-commit type is not one whose work can be capitalized. On an integration branch, a
closing keyword in a member closes nothing when the member merges, so the `integration-batch` skill
writes one closing line for each member's issue into the integration pull request's body. The
diagram draws the check:

<!-- generated: flow link.check -->

```mermaid
---
title: "Does it close a milestoned issue?"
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
  subgraph flow_link_check["pr-issue-link"]
    link_closes{{"pr-issue-link: exempt, or does it close a milestoned issue?<br/><i>script decides</i>"}}
    link_ask_slice("It only advances issues: give this slice a child issue of its own? (planned)<br/><i>pr-scanning-issues</i>")
    link_leaf_checkfails("pr-issue-link fails until a closing issue has a milestone, or no-issue is applied")
    link_base{{"Is the base the default branch? (planned)<br/><i>script decides · pr-scanning-issues</i>"}}
    link_ask_panel("A closing keyword does not link on another base: the developer links it from the Development panel (planned)<br/><i>pr-scanning-issues</i>")
    link_w_integration[/"A closing line for each member's issue in the integration body<br/><i>via github · integration-batch</i>"/]
    link_leaf_passes("pr-issue-link passes")
  end
  link_e_gather(["Gather pull requests into the integration branch<br/><i>integration-batch</i>"])
  ghost_file_draft["Drafting, and the duplicate pass"]
  ghost_link_record["Recording the rulings (planned)"]
  link_closes -.->|"yes, or the type is exempt"| link_base
  link_closes -.->|"no: it only advances issues"| link_ask_slice
  link_ask_slice -.->|"yes: a child of the issue it advances, in the parent's milestone"| ghost_file_draft
  link_ask_slice -.->|"no: a later pull request is to close it"| link_leaf_checkfails
  link_base -.->|"yes"| ghost_link_record
  link_base -.->|"no: a stacked or integration base"| link_ask_panel
  link_ask_panel -.-> ghost_link_record
  link_e_gather --> link_w_integration
  link_closes -->|"yes, or exempt"| link_leaf_passes
  link_closes -->|"no"| link_leaf_checkfails
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class link_closes,link_base decision
  class link_ask_slice,link_ask_panel ask
  class link_leaf_checkfails,link_leaf_passes leaf
  class link_w_integration write
  class link_e_gather entry
  class ghost_file_draft,ghost_link_record ghost
  class link_ask_slice,link_base,link_ask_panel,ghost_link_record planned
  style flow_link_check fill:#fdf2f8,stroke:#f9a8d4,color:#1e293b
  linkStyle 0,1,2,3,4,5,6 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 7,8,9 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Drafting, and the duplicate pass](#drafting-and-the-duplicate-pass),
  [Recording the rulings](#recording-the-rulings) (planned)
- **Reached from**:
  [Judging what the pull request finishes](#judging-what-the-pull-request-finishes),
  [Creating a pull request](../pull-requests/skill-map.md#creating-a-pull-request),
  [Marking a draft ready](../pull-requests/skill-map.md#marking-a-draft-ready)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Recording the Rulings

Recording each ruling on the pull request, in a hidden marker that names the head it judged, is
(planned). The diagram draws the flow:

<!-- generated: flow link.record -->

```mermaid
---
title: "Recording the rulings (planned)"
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
  subgraph flow_link_record["pr-scanning-issues"]
    link_record[/"A hidden marker on the pull request: the head judged, and each ruling per criterion (planned)<br/><i>via the feedback pipeline</i>"/]
    link_done["The lines the body carries are settled, and control returns to the caller (planned)"]
  end
  ghost_pr_describe["Writing and refreshing the body"]
  link_done -.->|"the caller writes the lines with the body"| ghost_pr_describe
  link_record -.-> link_done
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class link_record write
  class link_done step
  class ghost_pr_describe ghost
  class link_record,link_done planned
  style flow_link_record fill:#fdf2f8,stroke:#f9a8d4,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**:
  [Writing and refreshing the body](../pull-requests/skill-map.md#writing-and-refreshing-the-body)
- **Reached from**: [Finding the issues](#finding-the-issues),
  [Does it close a milestoned issue?](#does-it-close-a-milestoned-issue)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## Grooming

Grooming keeps the backlog's issues and milestones in order. No skill grooms the backlog, and the
one reorganization that runs is a plan's. The planned grooming steps are:

- **An `issues-grooming` skill that finds stale, overlapping, misplaced and finished issues and
  milestones, and an `issue-splitting` skill**: (planned)
- **An `issue-sizing` skill that sizes an unsized issue**: (planned)

The cluster map draws the grooming flows, each linked to its subsection, and the clusters they
reach:

<!-- generated: cluster groom -->

```mermaid
---
title: "Grooming, sizing and splitting"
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
  f_groom_run["The grooming run and its checks (planned)"]
  f_groom_size["Sizing, and splitting an issue (planned)"]
  f_groom_plan["Reorganizing a plan's issues"]
  c_pr["Pull request lifecycle"]
  c_file["Issue filing"]
  c_ms["Milestone organization"]
  c_link["Linking a pull request to its issues"]
  c_shared["Shared services"]
  c_pr -.-> f_groom_run
  c_file -.-> f_groom_run
  c_ms -.-> f_groom_run
  f_groom_run -.-> f_groom_size
  f_groom_run -.-> c_ms
  f_groom_run -.-> c_link
  f_groom_size -.-> f_groom_run
  f_groom_run -.-> c_shared
  classDef flow fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef cluster_groom fill:#f0fdfa,stroke:#5eead4
  classDef planned stroke-dasharray:4 3
  class f_groom_run,f_groom_size,f_groom_plan flow
  class c_pr,c_file,c_ms,c_link,c_shared ghost
  class f_groom_run,f_groom_size,f_groom_plan cluster_groom
  class f_groom_run,f_groom_size planned
  linkStyle 0,1,2 stroke:#1d4ed8,stroke-width:1.5px,stroke-dasharray:4 3
  linkStyle 3,4,5,6 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
  linkStyle 7 stroke:#64748b,stroke-width:1.5px,stroke-dasharray:4 3
```

- [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned): `issues-grooming`
- [Sizing, and splitting an issue](#sizing-and-splitting-an-issue) (planned): `issue-sizing`
- [Reorganizing a plan's issues](#reorganizing-a-plans-issues): `docs-syncing-plan`
- **Touches**: [Pull request lifecycle](../pull-requests/index.md#pull-request-lifecycle),
  [Issue filing](#filing-an-issue), [Milestone organization](#milestones),
  [Linking a pull request to its issues](#linking-a-pull-request-to-its-issues),
  [Shared services](../index.md#shared-services)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### The Grooming Run and Its Checks

A grooming run that finds stale, overlapping, misplaced and finished issues and milestones, and
writes its changes as one editable plan, is (planned). The diagram draws the flow:

<!-- generated: flow groom.run -->

```mermaid
---
title: "The grooming run and its checks (planned)"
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
  subgraph flow_groom_run["issues-grooming"]
    groom_scope["issues-grooming: the scope, the checks named or the nine defaults, and the budget of milestones read (planned)"]
    groom_stale["stale: the thresholds and exemptions, and an open issue whose linked pull request merged (planned)<br/><i>classify</i>"]
    groom_overlap[["overlap: the detector shortlists, and issue-matcher rules satisfies or duplicates (planned)<br/><i>issue-matcher</i>"]]
    groom_moves[["moves: the skill reads every charter against each issue, and issue-matcher confirms (planned)<br/><i>issue-matcher</i>"]]
    groom_tree{{"tree: what is wrong with the tree? (planned)<br/><i>script decides</i>"}}
    groom_charters["charters: each open milestone the parser cannot read (planned)<br/><i>classify</i>"]
    groom_splits["milestone-splits: each milestone the budget reaches, largest first (planned)"]
    groom_pairs{{"milestone-overlap and milestone-conflicts: does one reading of every charter name a pair? (planned)<br/><i>skill decides</i>"}}
    groom_finished{{"finished-milestones: an open one with no open issue left and Done When holding, or a closed one still holding an open issue? (planned)<br/><i>skill decides</i>"}}
    groom_done["done: issues whose work landed, linked or not, and merged pull requests whose links were judged before their last push (planned)"]
    groom_siblings[["siblings (opt-in): a child per sibling app not yet covered (planned)<br/><i>issue-matcher</i>"]]
    groom_w_rows[/"One editable plan: each row with its reason, and a header that says what was read (planned)<br/><i>via the issue gate</i>"/]
    groom_leaf_clean("Nothing is proposed (planned)")
  end
  groom_e_backlog(["Groom the backlog (planned)"])
  groom_e_ms(["Groom, or organize, milestone M (planned)"])
  ghost_groom_size["Sizing, and splitting an issue (planned)"]
  ghost_ms_adopt["A charter for an existing milestone (planned)"]
  ghost_ms_split["Splitting a milestone along its seams (planned)"]
  ghost_ms_merge["Consolidating milestones (planned)"]
  ghost_link_scan["Finding the issues"]
  groom_e_backlog -.-> groom_scope
  groom_e_ms -.->|"--milestone"| groom_scope
  groom_scope -.-> groom_stale
  groom_scope -.-> groom_overlap
  groom_scope -.-> groom_moves
  groom_scope -.-> groom_tree
  groom_scope -.-> groom_charters
  groom_scope -.-> groom_splits
  groom_scope -.-> groom_pairs
  groom_scope -.-> groom_finished
  groom_scope -.->|"listing by default, judging opt-in"| groom_done
  groom_scope -.->|"opt-in"| groom_siblings
  groom_scope -.->|"size, opt-in"| ghost_groom_size
  groom_stale -.->|"a ping, a grace period or a close"| groom_w_rows
  groom_overlap -.->|"a merge, or a close as a duplicate"| groom_w_rows
  groom_moves -.->|"a set-milestone row"| groom_w_rows
  groom_tree -.->|"an xl leaf with no children"| ghost_groom_size
  groom_tree -.->|"a child outside its parent's milestone, or a fourth level"| groom_w_rows
  groom_charters -.-> ghost_ms_adopt
  groom_splits -.-> ghost_ms_split
  groom_pairs -.->|"yes"| ghost_ms_merge
  groom_pairs -.->|"no"| groom_leaf_clean
  groom_finished -.->|"an open one finished: close it"| ghost_ms_adopt
  groom_finished -.->|"a closed one with an open issue: a set-milestone row into the one that fits"| groom_w_rows
  groom_finished -.->|"neither"| groom_leaf_clean
  groom_done -.->|"judging, opt-in: the scan on each pull request listed"| ghost_link_scan
  groom_siblings -.-> groom_w_rows
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class groom_e_backlog,groom_e_ms entry
  class groom_scope,groom_stale,groom_charters,groom_splits,groom_done step
  class groom_overlap,groom_moves,groom_siblings agent
  class groom_tree,groom_pairs,groom_finished decision
  class groom_w_rows write
  class groom_leaf_clean leaf
  class ghost_groom_size,ghost_ms_adopt,ghost_ms_split,ghost_ms_merge,ghost_link_scan ghost
  class groom_e_backlog,groom_e_ms,groom_scope,groom_stale,groom_overlap,groom_moves,groom_tree,groom_charters,groom_splits,groom_pairs,groom_finished,groom_done,groom_siblings,groom_w_rows,groom_leaf_clean,ghost_groom_size,ghost_ms_adopt,ghost_ms_split,ghost_ms_merge planned
  style flow_groom_run fill:#f0fdfa,stroke:#5eead4,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [Sizing, and splitting an issue](#sizing-and-splitting-an-issue) (planned),
  [A charter for an existing milestone](#a-charter-for-an-existing-milestone) (planned),
  [Splitting a milestone along its seams](#splitting-a-milestone-along-its-seams) (planned),
  [Consolidating milestones](#consolidating-milestones) (planned),
  [Finding the issues](#finding-the-issues)
- **Reached from**: [Sizing, and splitting an issue](#sizing-and-splitting-an-issue) (planned)
- **Uses**: [The issue gate](../index.md#the-issue-gate) (planned)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Sizing, and Splitting an Issue

Sizing an issue no person has sized, and splitting an issue into children, are (planned). The
diagram draws the flow:

<!-- generated: flow groom.size -->

```mermaid
---
title: "Sizing, and splitting an issue (planned)"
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
  subgraph flow_groom_size["issue-sizing"]
    groom_sizing{{"issue-sizing: a leaf with no size a person set? Which size? (planned)<br/><i>skill decides</i>"}}
    groom_leaf_kept("A value a person set stands, and a parent takes none (planned)")
    groom_issuesplit["issue-splitting drafts at least two children of xs to l, each checked against existing issues (planned)<br/><i>issue-splitting</i>"]
  end
  groom_e_size(["Size these issues (planned)"])
  groom_e_split(["Split issue #n (planned)<br/><i>issue-splitting</i>"])
  ghost_groom_run["The grooming run and its checks (planned)"]
  groom_sizing -.->|"no"| groom_leaf_kept
  groom_sizing -.->|"xs to l: a size and points"| ghost_groom_run
  groom_sizing -.->|"xl"| groom_issuesplit
  groom_issuesplit -.-> ghost_groom_run
  groom_e_size -.-> groom_sizing
  groom_e_split -.-> groom_issuesplit
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  classDef planned stroke-dasharray:4 3
  class groom_e_size,groom_e_split entry
  class groom_sizing decision
  class groom_leaf_kept leaf
  class groom_issuesplit step
  class ghost_groom_run ghost
  class groom_e_size,groom_e_split,groom_sizing,groom_leaf_kept,groom_issuesplit,ghost_groom_run planned
  style flow_groom_size fill:#f0fdfa,stroke:#5eead4,color:#1e293b,stroke-dasharray:4 3
  linkStyle 0,1,2,3,4,5 stroke:#334155,stroke-width:1.3px,stroke-dasharray:4 3
```

- **Continues in**: [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned)
- **Reached from**: [The grooming run and its checks](#the-grooming-run-and-its-checks) (planned)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

### Reorganizing a Plan's Issues

The `docs-syncing-plan` skill reports, through the `plan-analyst` agent, the plan's partly done
issues and the open items no issue covers, and on the developer's word splits and files them. The
diagram draws the reorganization:

<!-- generated: flow groom.plan -->

```mermaid
---
title: "Reorganizing a plan's issues"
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
  subgraph flow_groom_plan["docs-syncing-plan"]
    groom_plan_report[["plan-analyst proposes issue splits, and issues for uncovered items<br/><i>plan-analyst</i>"]]
    groom_plan_ask("Write the whole batch?")
    groom_plan_w[/"Narrow and close split issues, and file the rest<br/><i>via github</i>"/]
  end
  groom_e_plan(["Sync a plan and reorganize its issues"])
  groom_e_plan --> groom_plan_report
  groom_plan_report --> groom_plan_ask
  groom_plan_ask -->|"on the word"| groom_plan_w
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  class groom_e_plan entry
  class groom_plan_report agent
  class groom_plan_ask ask
  class groom_plan_w write
  style flow_groom_plan fill:#f0fdfa,stroke:#5eead4,color:#1e293b
  linkStyle 0,1,2 stroke:#334155,stroke-width:1.3px
```

- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->
