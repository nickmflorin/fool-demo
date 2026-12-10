<!-- Rule-sync: 79ac2f4a2a90 -->

# Workspace Documentation

<!-- illustrative-names: @larder/example -->

A workspace of any kind keeps its reference, practices and rules in modules under its folder group,
and its root README only points at the reference module.

## What a Workspace Is Here

This page uses the word **workspace** for any project the repository slots into a folder group,
which is wider than a yarn workspace. A yarn workspace, a Python project, a Rust project and an
image build each occupy one slot in one folder group, and each needs somewhere to document itself.
The taxonomy page
[The Workspace Model](../../reference/monorepo/structure/taxonomy.md#a-project-carries-a-manifest-and-a-workspace-is-a-project-yarn-manages)
separates a project from a yarn workspace for the toolchain's sake, and that separation says nothing
about where documentation goes: a reader looking for what a project is should not have to know which
toolchain owns it.

## Where a Workspace's Material Lives

Everything the repository writes about one workspace sits in three trees. Each tree places a module
at `workspaces/<folder-group>/<name>/`, where the folder group is the one the project's kind places
it in and the name is its directory name:

| Tree               | Holds                                           | A module sits at                                        |
| ------------------ | ----------------------------------------------- | ------------------------------------------------------- |
| The reference wiki | What the workspace is and how it works          | `docs/wiki/reference/workspaces/<folder-group>/<name>/` |
| The practices wiki | Conventions that belong to this workspace alone | `docs/wiki/practices/workspaces/<folder-group>/<name>/` |
| The rule library   | The rules those practices pages argue           | `.rule-library/workspaces/<folder-group>/<name>/`       |

The three trees share one path shape, offset by one segment, so a practices page, its rule and the
rule's generated mirror under `.github/instructions/` stay findable from one another. Putting the
folder group in the path makes the monorepo's own organization the documentation's organization: a
reader who knows a project is a command-line tool looks under `clis/`, and the same directory name
holds it in the source tree and in all three documentation trees.

A module is created at that path in its first commit, never at a flat path with a move planned. Each
folder group's directory carries its own `index.md`.

```text
Correct: a command-line tool's reference module sits under its folder group.
  docs/wiki/reference/workspaces/clis/roster-export/index.md
  docs/wiki/reference/workspaces/clis/roster-export/scripts.md

Disallowed: the module sits flat, with no folder group naming its kind.
  docs/wiki/reference/workspaces/roster-export/index.md
  docs/wiki/reference/workspaces/roster-export/scripts.md

Disallowed: a page named for the workspace beside an index that only lists it.
  docs/wiki/reference/workspaces/clis/roster-export/index.md
  docs/wiki/reference/workspaces/clis/roster-export/roster-export.md
```

A subsystem is a page inside its workspace's module and never a directory beside it. A directory at
that level claims to be a workspace, and a second directory for the same workspace splits the
reader's search in two.

## The Shape of a Reference Module

The workspace's primary information sits in the `index.md`, and everything past it is split out into
pages named for their subjects. A page named for the workspace grew into the longest page in its
module and kept growing, because nothing gave a new subject anywhere else to go. A split makes the
index short enough to read in one sitting and gives each subject a page a reader can link to.

The api service's module, split this way, holds an index and one page per subject:

```text
docs/wiki/reference/workspaces/services/api/
├── index.md             Sections, Content, Stack, Commands, Boundary, Source Layout, Consumers
├── scripts.md           what sits behind the commands
├── testing.md           how the suites run and what a pass says
├── environment.md       the variables the workspace turns on
├── migrations.md        a subject specific to this workspace
└── item-fidelity.md   a feature or domain the workspace owns
```

The index follows [Index Pages](./index-pages.md) through its `## Content` section, since it is also
the module's boundary statement, and carries the workspace's own sections after it. A section named
`## Structure` is avoided in the index, because [Index Pages](./index-pages.md) gives that heading
to the axis of child modules, so the source arrangement is `## Source Layout`.

The index names a command and links the page that explains what sits behind it, and never repeats
that page. A page is a subject and never a heading: a subject that is one paragraph stays in the
index, and one that outgrows a section becomes a page.

The index follows this template:

```markdown
# @larder/example

One sentence saying what the workspace is, and one saying what this page holds.

## Sections

1. [Scripts](./scripts.md): What sits behind the commands below
2. [Testing](./testing.md): How the suites run

## Content

The package lives at `packages/example` and is a yarn workspace.

### What Belongs Here

The package's identity: its stack, commands, boundary, layout and consumers.

### What Does Not

| Not this                                  | It goes here instead                    |
| ----------------------------------------- | --------------------------------------- |
| A convention its code must follow         | The practices wiki                      |
| A dated decision, plan or spec about it   | The engineering journal                 |
| Instructions aimed at an agent editing it | Its own `CLAUDE.md`, alongside the code |

## Stack

What the workspace is built on, as a short list.

## Commands

The scripts a developer runs day to day, in one fenced block.

## Boundary

What a module has to be to belong here, and a table of what a reader might expect here that lives
elsewhere, each row naming where it goes.

## Source Layout

How the source is arranged, naming the axis and never listing what fills it.

## Consumers

Who depends on the workspace.
```

Every other page follows this template:

```markdown
# Scripts

A paragraph saying what this page covers and what a reader leaves knowing.

## The First Subject

The subject, argued once.

## The Second Subject

The next one, linking back to [the commands](./index.md#commands) where they are listed.
```

A module that still keeps its description in a page named for the workspace converts when a change
already edits it. `yarn docs:scripts:check` reads the module's `index.md` and the pages beside it,
or the page named for the workspace where one remains, so a script counts as documented when any
page of the module names it.

## Why the README Only Points

The repository checks the reference tree more than it checks a README. The documentation validators
walk it for paths that no longer exist, links that no longer resolve, directories with no boundary
statement, indexes with no declared axis and transitional regions past their expiry, and the
sweeping skills read it page by page against the code it describes. A README sits in no zone, so
none of that reaches it. Content placed in a README is content nothing audits, and it drifts from
the code while the audited page beside it stays true.

A README that restates its module is also a second copy of the same facts, and a second copy goes
wrong silently. Keeping the README to a name, one sentence and a link leaves nothing in it to drift,
and the content a reader wants reaches them through a page the repository keeps true. Content
someone wants in a README goes in the reference module, in the same change.

```markdown
<!-- Correct: the README names the project and sends the reader to the module. -->

# roster-export

A command-line tool that exports an item's roster. Its documentation is
[the roster-export reference](../../docs/wiki/reference/workspaces/clis/roster-export/index.md).

<!-- Disallowed: the README carries the commands and the configuration, which the module holds. -->

# roster-export

Run `uv sync`, then `uv run roster-export --help`. Set `ROSTER_BUCKET` before the first run.
```

## What Checks It

`yarn docs:scripts:check` checks where a module sits. It fails a directory directly under any of the
three trees that is not a folder group, which catches a module of any kind written flat, and fails a
yarn workspace whose `workspace.docs` differs from the path its `workspace.target` gives, so the
module's folder group and name both follow the manifest.

```text
Correct: the manifest's target and its docs field name the same place.
  "target": { "path": "clis/roster-export" }
  "docs": "docs/wiki/reference/workspaces/clis/roster-export"

Disallowed: the docs field names a flat module, which the check reports.
  "target": { "path": "clis/roster-export" }
  "docs": "docs/wiki/reference/workspaces/roster-export"
```

Nothing checks the README. The review lens in `.rule-library/review-focus/` raises a workspace-root
README that restates its reference module as a finding, and that is its only enforcement.
