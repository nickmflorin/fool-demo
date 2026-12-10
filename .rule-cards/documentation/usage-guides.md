<!-- Generated from .rule-library/documentation/usage-guides.md by `yarn rules:build` — edit the library file, never this one. Rule body: c5b5eba5608c -->

# Usage Guides

A usage guide is a page under `docs/wiki/reference/usage-guides/` that tells a developer how to work
with one development tool, workflow or process in this repository: what it is, and what the
developer does with it.

## What a Usage Guide Targets
- **Every guide targets exactly one thing a developer uses to build this software**: one tool, one workflow or one process, such as local verification, the Stop hooks or reviewing a pull request.
- **The target is development tooling or a development process, never a component, a feature, a package's internals or the product itself.**
- **A page with no single target is not a usage guide.**
- **One target has one guide.**
- **A usage guide is created in this directory and nowhere else under `docs/`.**

## What a Guide Holds
- **A guide opens by saying what its target is and when a developer reaches for it**, before any command.
- **A guide explains a concept only as far as using the target needs.**
- **A guide is written from the side of the developer using the target**: what they type or ask for, the choices they have, what each choice changes and what comes back.
- **A guide puts the common cases first, as tables, example invocations and diagrams, ahead of prose.**
- **A guide links the reference page for every detail and never copies it.**
- **Detail a guide needs that no reference page holds is written in the reference module that owns the target, or on the declaration it describes**, as `docs/wiki/practices/documentation/reference-value.md` decides, and the guide links to it.
- **A guide states no convention.**
- **A guide covers only what a developer can use today**, so it carries no `(planned)` content.

## The Directory Stays Flat
- **Every guide is one page directly in `docs/wiki/reference/usage-guides/`, and the directory holds no child directory.**
- **A guide that outgrows one page is carrying reference detail.**
- **The file is named for its target in hyphen-case, with no `guide` or `usage-guide` in the name.**
- **The page's title is the target's name followed by `Usage Guide`.**
- **A new guide is added to the `## Sections` list of the directory's `index.md` in the same change.**

Full rule: .rule-library/documentation/usage-guides.md
