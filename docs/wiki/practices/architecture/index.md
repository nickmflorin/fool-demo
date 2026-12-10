# Architecture

This module holds the conventions that decide where a responsibility lives and what shape carries
it, across modules, workspaces and domains.

## Sections

1. [Data Exchange](./data-exchange/index.md): How a fact crosses the boundary between the api and
   its clients: a failure is a refusal the api returns or a standard error it throws, and an enum
   the schema carries is generated for a consumer rather than redeclared
2. [Domain Placement](./domain-placement.md): Code is placed and split by the domain and the
   specificity of what it does, never by which caller first needed it
3. [Server First](./server-first.md): The service that owns a fact owns every decision about it, and
   a client sends one request per intent, computes, tracks, sequences and classifies nothing the
   server holds, and reads each answer in the shape the API defines
4. [The Validation Doctrine](./validation-doctrine.md): The client and the server each validate
   every input, the client prevents every failure it could know of and treats a server-side
   rejection of one as its own defect, and only a fact the server alone holds reaches the user, as a
   declared refusal
5. [Tooling Models](./tooling-models.md): In the tooling workspaces, all logic over the repository
   is a method or a property on a model in `tooling/monorepo/src/model/`, a hook, a script or a
   validator holds only the flow of its process, and `@tooling/lib` knows no other workspace's
   subject

## Structure

Child modules at this level are `[subject]/`, one per cross-cutting subject whose rules span several
workspaces. A new kind of rule inside an existing subject is a page within it, never a sibling here,
and the pages beside the child modules are rules that stand on their own.

## Content

Architecture is a domain of its own beside code-quality and monorepo because it answers a question
neither of them can. [code-quality/](../code-quality/index.md) governs how code reads once it is
written: its names, its size, its comments, how one module's files are arranged.
[monorepo/](../monorepo/index.md) governs what a workspace declares: its manifest, its sub-type, its
dependencies and its configuration. Each answers within its own frame, a file or a workspace.
Neither decides which module or workspace a piece of behavior belongs to in the first place, or
whether it is a function, a method on a model or the flow of an entry point, and those decisions cut
across every frame at once. A declaration placed in the wrong domain can read well and declare
nothing wrong, and still be in the wrong place.

The pages here are architectural rather than organizational. A rule of code organization says which
file a declaration sits in once its home is known; a rule here decides the home and the shape.

### What Belongs Here

This module holds the rules that decide which domain, workspace and module a responsibility belongs
to, and what kind of construct carries it there.

### What Does Not

Three neighboring subjects have modules of their own:

| Not this                                                 | It goes here instead                      |
| -------------------------------------------------------- | ----------------------------------------- |
| How code reads, and how one module's files are arranged  | [code-quality/](../code-quality/index.md) |
| What a workspace declares, and where a tooling file sits | [monorepo/](../monorepo/index.md)         |
| How a session conducts itself                            | [workflow/](../workflow/index.md)         |
