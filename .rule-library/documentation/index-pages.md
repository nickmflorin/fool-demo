---
description:
  'index.md pages follow a fixed shape: title, description, numbered Sections, a Structure section
  naming the child-module axis, then Content with What Belongs Here and What Does Not'
paths:
  - '**/index.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['docs:axes:check', 'docs:boundaries:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.structure']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/index-pages.md -->

# Index Page Structure

<!-- illustrative-paths: docs/assets/design -->

Every `index.md` in the repository follows one shape, in every tree and at every depth:

```markdown
# The Title

Brief description of the module and what it is for.

## Sections

1. [Child Page](./child-page.md): brief description
2. [Child Module](./child-module/index.md): brief description

## Structure

Child modules at this level are `[domain]/`, one per subject area the rules govern. A new kind of
rule inside an existing domain is a page within it, never a sibling here.

## Content

Brief explanation.

### What Belongs Here

...

### What Does Not

...
```

- **The title is the module's name, not a sentence.**
- **The description is one short paragraph directly under the title, with no heading of its own.**
- **`## Sections` comes before any boundary statement or argument and lists every child page and
  child module as a numbered list, never bulleted, each entry a link and a brief description joined
  by a colon.**
- **`## Structure` names the axis the child modules are organized on.** It is required of every
  index whose directory holds at least one child directory, and it sits between the contents and the
  argument.
- **`## Content` carries a brief explanation, then `### What Belongs Here` and `### What Does Not`
  as third-level headings beneath it.**
- **Under `docs/`, every `index.md` carries both boundary headings, and `yarn docs:boundaries:check`
  fails a directory without them; `docs/assets/design/` is exempt.**
- **Outside `docs/`, include both boundary headings whenever the boundary is relevant to the module,
  which is nearly always.**
- **Everything else opens a new second-level heading after `## Content`.**

An index names and links its children and never carries content a child page should own. It may
carry only the **contract its children share**: a terminology every page depends on, an invariant
every leaf answers to, the thresholds and the taxonomy the leaves are filed under. Content moves to
the index when moving it to any child would leave its siblings citing that child for something the
whole module decided, and it sits after `## Content`.

- **An index names and links its children and never carries content a child page should own.**
- **An index carries only the contract its children share: a terminology every page depends on, an
  invariant every leaf answers to, the thresholds and the taxonomy the leaves are filed under.**
- **Move content to the index when moving it to any child would leave its siblings citing that child
  for something the whole module decided, and place it after `## Content`.**

A workspace's reference module is the one exception: its `index.md` is also the workspace's primary
page, so after `## Content` it carries the workspace's stack, commands, boundary, source layout and
consumers, as `docs/wiki/practices/documentation/workspace-documentation.md` states. It names its
source arrangement `## Source Layout`, because `## Structure` is this rule's heading for the axis of
child modules.

- **A workspace's reference module `index.md` carries, after `## Content`, the workspace's stack,
  commands, boundary, source layout and consumers.**
- **Name a workspace reference module's source arrangement `## Source Layout`, because
  `## Structure` is this rule's heading for the axis of child modules.**

## Declaring the Axis

Name the slot. Never list the children that have filled it, because a list decides nothing about
what may be added next:

- **Name the slot, and never list the children that have filled it.**

```markdown
<!-- Correct: the slot is named, so the next addition is mechanical rather than a judgment call. -->

## Structure

Child modules at this level are `[domain]/`, one per technology or subject area the rules govern. A
new kind of rule inside an existing domain is a page within it, not a sibling here.
```

```markdown
<!-- Disallowed: an enumeration of what exists, which is what the Sections list already carries. -->

## Structure

The children are `react/`, `typescript/` and `testing/`.
```

- **Write the placeholder in backticks, in lowercase hyphen-case, with the trailing slash that marks
  a module: `[zone]/`, `[workspace]/`, `[procedure-family]/`.** Bare `[domain]` renders as a broken
  link reference, and the backticked form is what the checker reads.
- **Declare an axis at every level, and state a shift at both ends**: `docs/wiki/` is organized on
  `[division]/` and `docs/wiki/practices/` beneath it on `[domain]/`, so the parent says its
  children re-organize below and the child says what it re-organized onto.
- **State the negative case**: name the thing that looks like a sibling and is really a page, or a
  directory one level further down.
- **The axis describes the children, never the module itself.** An index with no child modules may
  state the axis its pages sit on and is not obliged to; a trailing-slash placeholder there claims
  child modules that do not exist.

`yarn docs:axes:check` runs `tooling/docs/src/wiki/validation/validate-docs-structure/exec.mts`,
which fails an index that parents child modules and carries no `## Structure` section, and fails one
whose section names no `` `[placeholder]/` ``, as two separate reports. Subtrees listed in that
script's `AxisRolloutPending` array are held at a note rather than an error; delete the entry as
each subtree complies.

- **Delete an entry from the `AxisRolloutPending` array as each subtree complies.**
