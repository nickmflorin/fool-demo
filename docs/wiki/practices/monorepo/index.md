# Monorepo

This module holds the conventions governing how the monorepo itself is configured: where a piece of
configuration is allowed to live, which files own it, and what a workspace may and may not declare
for itself. These conventions bind every workspace alike; a convention that binds one workspace by
name is a page under [workspaces/](../workspaces/index.md).

## Sections

1. [Adding a Workspace](./adding-a-workspace.md): What a new workspace declares before the
   repository can see it, what its sub-type changes about that, and every surface outside it that
   lists workspaces by hand
2. [dependencies/](./dependencies/index.md): How external dependency versions are declared, shared
   and enforced across the workspaces
3. [guardrails/](./guardrails/index.md): Where each checker's configuration lives: ESLint spread per
   workspace from one shared base, and Prettier root-only
4. [Scripts](./scripts.md): What a new hook is registered and written as, what typechecks it, and
   why it fails open
5. [structure/](./structure/index.md): What a workspace is and what it contains: its classification,
   where its sources live, which tsconfig it extends, which scripts it declares, which manifest
   fields are its own to choose, and what a package may know about its consumer

## Structure

Child modules at this level are `[concern]/`, one per concern the monorepo's own rules govern. A
concern earns a directory when it needs several pages, or when it is a distinct question the rest of
this module does not ask and is expected to accumulate pages of its own; anything smaller stays a
page, because promoting it later moves one file and rewrites its links. `dependencies/` is a
directory because version declaration and graph direction argue separately, `guardrails/` is one
because each checker settles the repository-or-workspace question on its own terms, and `structure/`
is one because a workspace's classification, layout, manifest, configuration and scripts are five
subjects a reader arrives at separately.

## Content

The recurring question in a workspace monorepo is whether a setting belongs to the repository or to
the package, and the answer is rarely a preference. It follows from whether the tool consuming it
can see the whole repository at once. Where the answer is "the repository", a local override is a
defect even when it works. That is exactly the case that needs writing down, because nothing stops
it.

The same question reaches past configuration into the code, where nothing stops it either: a value
one package owns can be written into another that merely uses it, and no manifest, type or suite
reports the duplicate. [Zones of Responsibility](./structure/packages/zones-of-responsibility.md)
answers the question for code.

### What Belongs Here

This module holds the rules about where configuration lives, what a workspace may declare, and which
package owns a given value or responsibility.

### What Does Not

Two neighboring subjects are documented under Reference rather than in this module:

| Not this                              | It goes here instead                                          |
| ------------------------------------- | ------------------------------------------------------------- |
| What the configuration currently _is_ | [Reference → Monorepo](../../reference/monorepo/index.md)     |
| What a single package does            | [Reference → Workspaces](../../reference/workspaces/index.md) |
