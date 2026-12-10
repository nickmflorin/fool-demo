<!-- Generated from .rule-library/documentation/workspace-documentation.md by `yarn rules:build` — edit the library file, never this one. Rule body: 79ac2f4a2a90 -->

# Workspace Documentation

A **workspace**, for this rule, is any project the repository slots into a folder group: a yarn
workspace, a Python or Rust project, or an image build. Everything the repository writes about one
workspace sits in three trees, each organized by folder group, and the workspace's own directory
carries a pointer and nothing else.

## Where a Workspace's Material Lives
- **Keep a workspace's reference in `docs/wiki/reference/workspaces/<folder-group>/<name>/`, its practices that belong to it alone in `docs/wiki/practices/workspaces/<folder-group>/<name>/`, and the rules those practices argue in `.rule-library/workspaces/<folder-group>/<name>/`.**
- **`<folder-group>` is the folder group the project's kind places it in: `apps`, `services`, `clis`, `packages`, `ui` or `tooling`.**
- **`<name>` is the project's directory name at its target path.**
- **A module is created at that path in its first commit, never at a flat path with a move planned.**
- **A reference module is an `index.md` that carries the workspace's primary information, and a page beside it for each subject that needs more than a paragraph.**
- **There is no page named for the workspace (`<name>/<name>.md`).**
- **A subsystem is a page inside its workspace's module, never a directory beside it.**
- **A module that still keeps its text in `<name>/<name>.md` converts in a change that already edits it, never in a sweep.**

## The Shape of a Reference Module
- **The module's `index.md` carries the primary information, and nothing longer than a paragraph or one short list of any single subject.**
- **Every other subject is a page beside it, named for the subject in hyphen-case and listed in the index's `## Sections`.**
- **The index follows `docs/wiki/practices/documentation/index-pages.md` through `## Content`, then carries these sections in this order, leaving out any that does not apply.**
- **`## Stack` holds what the workspace is built on.**
- **`## Commands` holds the scripts a developer runs day to day, in one fenced block.**
- **`## Boundary` holds what a module has to be to belong, and for each thing a reader might expect that lives elsewhere, where it goes.**
- **`## Source Layout` holds how the source is arranged, by naming the axis and never listing what fills it.**
- **`## Consumers` holds who depends on the workspace.**
- **A page opens with its title and a paragraph saying what it covers, then holds its subject in `##` sections.**
- **A page is a subject and never a heading.**
- **The index names a command and links the page that explains what sits behind it, and never repeats that page.**

## The README Points
- **A workspace's root `README.md` carries its name, one sentence saying what it is, and a link to its reference module.**
- **It holds no setup steps, commands, configuration tables, layout or description beyond that sentence.**
- **Content someone wants in a README goes in the reference module, in the same change.**

Full rule: .rule-library/documentation/workspace-documentation.md
