# Tooling

This module gives each project in the `tooling/` folder group a module of its own: the repository's
own tooling, which configures, checks, formats and documents every other workspace and runs no
product code.

## Sections

1. [@tooling/agents](./agents/index.md): the agent-facing surface the hooks and skills read, holding
   the check schedule, the hook override registry and the change classifier
2. [@tooling/cspell](./cspell/index.md): the project dictionaries and the driver that audits, checks
   and fixes them
3. [@tooling/docs](./docs/index.md): the codebase index generator, the docs-structure and
   transitional-region checks, and the architecture-diagram and design-token generators
4. [@tooling/eslint](./eslint/index.md): the shared ESLint configuration every workspace spreads,
   plus the lint CLI support it ships
5. [@tooling/github](./github/index.md): the pipeline's own scripts, which are the affected-job
   selection, the issue-link and reviewer-label gates and the annotation publisher, and every module
   that runs `git` or `gh`
6. [@tooling/lib](./lib/index.md): what every tooling module reads and that depends on no workspace
   but `@larder/node-lib`, such as the repository root, the error hierarchy, the format readers and
   the validator runner
7. [@tooling/monorepo](./monorepo/index.md): the workspace graph the repository's own tooling reads,
   made of the taxonomy, the manifest reader, the dependents graph and the structure validators
8. [@tooling/prettier](./prettier/index.md): the Prettier checks and the checkout-aware writer,
   published as the `prettier-all`, `prettier-changed` and `prettier-write` bins
9. [@tooling/scenario](./scenario/index.md): the command that seeds, inspects and resets the demo's
   GitHub content, with the patch files its branches are built from
10. [@tooling/testing](./testing/index.md): what every test runner config reads, which is the worker
    cap, the coverage scope and hint plugin, the git isolation a suite runs under, and a scratch
    directory for a spec
11. [@tooling/tsconfig](./tsconfig/index.md): the shared TypeScript configurations every workspace
    extends

## Structure

Child modules at this level are `[project]/`, one per documented project the `tooling/` folder group
holds, named for the project's directory at its target path. A subsystem inside a project is a page
within that project's module, never a directory beside it.

## Content

A module here describes one project as it stands, as [Workspaces](../index.md) explains for every
folder group.

### What Belongs Here

This module holds one module per project in the `tooling/` folder group, each describing what the
project does, how it is structured and how it works.

### What Does Not

Three neighboring subjects have homes of their own:

| Not this                                         | It goes here instead                                             |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| A project in another folder group                | That folder group's module under [Workspaces](../index.md)       |
| A convention one of these projects follows       | [Practices → Workspaces](../../../practices/workspaces/index.md) |
| What a folder group is, and which kinds it holds | [Workspace Layout](../../monorepo/structure/layout.md)           |
