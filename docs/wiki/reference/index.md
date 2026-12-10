# Reference

This division describes how the monorepo and its packages actually work. It is the descriptive half
of the wiki.

## Sections

1. [architecture/](./architecture/index.md): How the tooling workspaces are layered, with a diagram
2. [workflows/](./workflows/index.md): How work moves through the repository, such as how a pull
   request is reviewed, rebased and merged, which checks run at each boundary a change crosses, and
   what the git hooks and the ESLint catalog hold
3. [monorepo/](./monorepo/index.md): How the monorepo is organized and operated, such as what a
   workspace is and where it lives, which compiler each consumer runs and the traps a local
   environment sets
4. [scripts/](./scripts/index.md): Every script the root `package.json` declares, and a page for
   each family of them
5. [testing/](./testing/index.md): How the repository's test runs measure and report what they cover
6. [workspaces/](./workspaces/index.md): One page per package: what it does, how it is structured,
   and how it works
7. [ai/](./ai/index.md): How the repository's own AI tooling is built, such as the rule trees, the
   hooks, the context budget, MCP and skills
8. [Codebase Index](./codebase-index.md): Every package, its name, how it is built and what it is,
   generated from the manifests by `yarn docs:index`
9. [External Sources](./external-sources.md): The one external documentation site that is
   authoritative for each domain of the stack

## Structure

Child modules at this level are `[subject]/`, one per system a reader arrives already knowing they
need, whether that is a layer of the tooling, a capability that crosses packages, or the tooling
built around the repository itself. Beneath them the axis shifts, and each module that shifts it
says so: `workspaces/` re-organizes onto `[folder-group]/`, `workflows/` onto `[work-item]/` and
`[checking-mechanism]/`, and `ai/` onto `[mechanism]/`. A single system with nothing beneath it is a
page inside the module that owns it, never a directory at this level. The generated codebase index
and the external sources page sit at this level as pages, because each spans every module.

## Content

A page in this division explains a system as it currently stands (what the parts are, how they fit,
what happens when the system runs) so a developer can understand something they did not build. The
one allowance is a generated diagram, which may draw a part that does not exist as a marked
placeholder, as [Diagrams](../practices/documentation/diagrams.md) sets out.

**No page under `reference/` mirrors, by design.** None has a counterpart in `.claude/rules/` or
`.github/instructions/`, and none should acquire one. The rule trees exist to state what code must
do; a description of how a hook behaves is not an instruction, and shipping it as one would put an
agent in the position of "following" a paragraph that asks nothing of it. Mirroring is the exclusive
property of [practices/](../practices/index.md).

Mirroring is also the test for whether a page is in the right division. A page under `reference/`
that seems to want a mirror is prescriptive and belongs under `practices/`, so it moves there rather
than being mirrored in place. A reference page may link freely into `practices/`; the reverse
direction is constrained, because a practices page's body has to read correctly from three different
depths.

### What Belongs Here

This division holds descriptions of current state, which covers what exists, how it is arranged, and
what happens when it runs.

### What Does Not

Neighboring kinds of content have homes of their own:

| Not this                                | It goes here instead                |
| --------------------------------------- | ----------------------------------- |
| A convention code is expected to follow | [practices/](../practices/index.md) |
