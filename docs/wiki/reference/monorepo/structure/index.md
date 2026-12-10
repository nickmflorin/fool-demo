# Workspace Structure

This module describes what a workspace is and what it contains: the model the taxonomy rests on,
which root directory holds which kind of workspace, what the shared TypeScript configs supply, and
what each script in the shared script vocabularies is called.

## Sections

1. [Workspace Layout](./layout.md): Which root directory holds which kind of workspace, why the
   layout is organized that way, and how a workspace outside its folder group is read
2. [Workspace Scripts](./scripts.md): The glossary of the script surface: what each script is
   called, what it does, and whether it belongs at the root, in a workspace, or in both
3. [The Workspace Model](./taxonomy.md): What a workspace is, the two categories every one belongs
   to, and the sub-types that decide where it lives and what it is called
4. [Shared TypeScript Configurations](./typescript.md): What each config in `@tooling/tsconfig`
   supplies, and which one a workspace extends

## Structure

Pages at this level are `[subject].md`, one per subject of workspace structure a rule cites, and the
module has no child modules.

## Content

This module is the descriptive face of
[Practices → structure/](../../../practices/monorepo/structure/index.md), and the two are deliberate
mirror images: a topic with both faces is two pages at the same path in each division, so a reader
on either side can find the other by swapping one segment.

The division between them is the one [Practices](../../../practices/index.md) states: this module
says how things are, and the practices module says how they should be written. The vocabulary is
defined in this module and used in the practices one: a rule saying a new workspace is created at
its target would have to define target, folder group and sub-type before it could say anything, so
it defines none of them and cites this module instead.

Every page in this module has a practices page at its path, and not every practices page has one
here: the practices `manifests.md` is prescriptive with nothing to describe. One pair breaks the
swap: the folder groups this module's `layout.md` describes are argued in the practices
`folder-groups.md`, and the practices `layout.md` sets what sits inside a workspace. The mirror
binds the topics both divisions carry, and says nothing about the rest.

### What Belongs Here

This module describes what a workspace is, how the repository is laid out, and what the shared
configuration supplies, stated so that a rule can cite it rather than restate it.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                         | It goes here instead                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------ |
| A rule about what a workspace must declare       | [Practices → structure/](../../../practices/monorepo/structure/index.md) |
| The generated inventory of every package         | [Codebase Index](../../codebase-index.md)                                |
| What one named workspace holds and how to run it | [Reference → Workspaces](../../workspaces/index.md)                      |
