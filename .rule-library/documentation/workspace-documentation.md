---
description:
  'A workspace of any kind keeps its reference, practices and rules in modules under its folder
  group, and its root README only points at the reference module'
paths:
  - '<folder-group>/**/README.md'
  - 'docs/wiki/reference/workspaces/**/*.md'
  - 'docs/wiki/practices/workspaces/**/*.md'
  - '.rule-library/workspaces/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/workspace-documentation.md -->

# Workspace Documentation

A **workspace**, for this rule, is any project the repository slots into a folder group: a yarn
workspace, a Python or Rust project, or an image build. Everything the repository writes about one
workspace sits in three trees, each organized by folder group, and the workspace's own directory
carries a pointer and nothing else.

## Where a Workspace's Material Lives

Each tree holds a workspace's material in a module at a path built from its folder group and name:

| Tree               | Holds                                           | A module sits at                                        |
| ------------------ | ----------------------------------------------- | ------------------------------------------------------- |
| The reference wiki | What the workspace is and how it works          | `docs/wiki/reference/workspaces/<folder-group>/<name>/` |
| The practices wiki | Conventions that belong to this workspace alone | `docs/wiki/practices/workspaces/<folder-group>/<name>/` |
| The rule library   | The rules those practices pages argue           | `.rule-library/workspaces/<folder-group>/<name>/`       |

The list sets what fills each placeholder and how a module at its path is shaped, and names what
`yarn docs:scripts:check` fails and where `yarn rules:build` writes the mirror:

- **Keep a workspace's reference in `docs/wiki/reference/workspaces/<folder-group>/<name>/`, its
  practices that belong to it alone in `docs/wiki/practices/workspaces/<folder-group>/<name>/`, and
  the rules those practices argue in `.rule-library/workspaces/<folder-group>/<name>/`.**
- **`<folder-group>` is the folder group the project's kind places it in: `apps`, `services`,
  `clis`, `packages`, `ui` or `tooling`.**
- **`<name>` is the project's directory name at its target path.**
- **A module is created at that path in its first commit, never at a flat path with a move
  planned.**
- `yarn docs:scripts:check` fails a directory directly under a tree that is not a folder group, and
  a yarn workspace whose `workspace.docs` differs from `docs/wiki/reference/workspaces/` followed by
  its `workspace.target` path.
- **A reference module is an `index.md` that carries the workspace's primary information, and a page
  beside it for each subject that needs more than a paragraph.** Each folder group's directory
  carries its own `index.md`.
- **There is no page named for the workspace (`<name>/<name>.md`).** What such a page would hold
  sits in the module's `index.md`, and everything past the primary information is split out of it
  into its own page.
- **A subsystem is a page inside its workspace's module, never a directory beside it.**
- **A module that still keeps its text in `<name>/<name>.md` converts in a change that already edits
  it, never in a sweep.** `yarn docs:scripts:check` reads either shape until it has.
- The rule library's mirror under `.github/instructions/workspaces/` takes the same path, and
  `yarn rules:build` writes it.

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

## The Shape of a Reference Module

A reference module is its `index.md` and the pages beside it, shaped this way:

- **The module's `index.md` carries the primary information, and nothing longer than a paragraph or
  one short list of any single subject.** It is the first page a reader meets.
- **Every other subject is a page beside it, named for the subject in hyphen-case and listed in the
  index's `## Sections`.**
- **The index follows `docs/wiki/practices/documentation/index-pages.md` through `## Content`, then
  carries these sections in this order, leaving out any that does not apply.**

| Section            | Holds                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| `## Stack`         | What the workspace is built on                                                                                  |
| `## Commands`      | The scripts a developer runs day to day, in one fenced block                                                    |
| `## Boundary`      | What a module has to be to belong, and for each thing a reader might expect that lives elsewhere, where it goes |
| `## Source Layout` | How the source is arranged, by naming the axis and never listing what fills it                                  |
| `## Consumers`     | Who depends on the workspace                                                                                    |

- **`## Stack` holds what the workspace is built on.**
- **`## Commands` holds the scripts a developer runs day to day, in one fenced block.**
- **`## Boundary` holds what a module has to be to belong, and for each thing a reader might expect
  that lives elsewhere, where it goes.**
- **`## Source Layout` holds how the source is arranged, by naming the axis and never listing what
  fills it.**
- **`## Consumers` holds who depends on the workspace.**

The pages beside the index, and the index's links to them, follow these constraints:

- **A page opens with its title and a paragraph saying what it covers, then holds its subject in
  `##` sections.**
- **A page is a subject and never a heading.** Scripts, testing, environment, one feature or one
  domain each get a page, and a subject that is a single paragraph stays in the index.
- **The index names a command and links the page that explains what sits behind it, and never
  repeats that page.**

```text
Correct: the index holds the primary information, and each subject is a page beside it.
  docs/wiki/reference/workspaces/services/api/
  ├── index.md             Sections, Content, Stack, Commands, Boundary, Source Layout, Consumers
  ├── scripts.md           what sits behind the commands
  ├── testing.md           how the suites run and what a pass says
  ├── environment.md       the variables the workspace turns on
  ├── migrations.md        a subject specific to this workspace
  └── item-fidelity.md   a feature or domain the workspace owns

Disallowed: the index holds every subject itself, so a reader scrolls past testing and migrations
to reach the commands.
  docs/wiki/reference/workspaces/services/api/
  └── index.md             Stack, Commands, Boundary, then testing, environment and every other subject
```

## The README Points

The reference module is where a workspace is documented, and its README only sends a reader there:

- **A workspace's root `README.md` carries its name, one sentence saying what it is, and a link to
  its reference module.**
- **It holds no setup steps, commands, configuration tables, layout or description beyond that
  sentence.**
- **Content someone wants in a README goes in the reference module, in the same change.**

```markdown
<!-- Correct: the README names the project and sends the reader to the module. -->

# roster-export

A command-line tool that exports an item's roster. Its documentation is
[the roster-export reference](../../docs/wiki/reference/workspaces/clis/roster-export/index.md).

<!-- Disallowed: the README carries the commands and the configuration, which the module holds. -->

# roster-export

Run `uv sync`, then `uv run roster-export --help`. Set `ROSTER_BUCKET` before the first run.
```
