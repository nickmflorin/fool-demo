# Code Quality

<!-- illustrative-names: @larder/api-contract -->

This module holds the conventions that govern the code itself. They cover how it reads, how it is
named, and how it is commented.

## Sections

1. [API Client Calls](./api-client-calls.md): The api is called through the clients
   `@larder/api-contract/client` exports, in a form whose payload type the committed schema or a
   runtime schema proves, with a rule for each form
2. [Async Concurrency](./async-concurrency.md): Independent awaits run together, a dependent request
   chains inside its own promise, no started promise waits behind another await, and a request only
   one branch reads starts in that branch
3. [Check Tables](./check-tables.md): Several conditions that each yield a finding are a
   module-scope table of typed check objects run by one declarative pass, never a loop or an
   if-chain that pushes to an array
4. [Collections](./collections.md): An array the code did not create is reordered by copy, a
   repeated lookup goes through a `Set` or a `Map` built once, and a constant regular expression
   never shares its `lastIndex` through `test` or `exec`
5. [Data Transformations](./data-transformations.md): The original model travels through a flow
   unchanged, and a derivation is applied by the last consumer that needs it, never at an
   intermediate step
6. [Database Migrations](./database-migrations.md): A migration declares no transaction property and
   no statement that cannot run inside one, stays small and idempotent, and is never edited once
   applied
7. [Dates and Times](./date-time.md): Luxon is the only date library; no arithmetic on `Date`, and
   the zone is fixed where the value enters
8. [Deprecated APIs](./deprecated-apis.md): New code uses what a `@deprecated` tag names instead,
   and only code carried across unchanged keeps the old call
9. [Dependency Decisions](./dependency-decisions.md): Compare a vetted package against hand-rolling
   before writing either; breadth or depth earns the dependency
10. [code-organization/](./code-organization/index.md): What a file is called, what a module folder
    holds, and how code inside one module imports code in the same module
11. [Environment Variables](./environment-variables.md): Production code reads the environment
    through its declaration, `process.env` is read once per app and never in a package, and every
    variable declares a schema
12. [error-handling/](./error-handling/index.md): A `try` wraps one expected failure, a `catch`
    never loses the original, a module throws its own classes, and an expected failure is part of
    the return type
13. [External References](./external-references.md): Issue numbers, ticket ids and tracker links
    never appear in a comment, a string, or a test title; the three places they still do; and a
    pointer to a gitignored path appears nowhere a reader meets it
14. [guardrails/](./guardrails/index.md): The machine checks code answers to (ESLint disables,
    escape hatches and spelling), and the one contract every mechanism that withdraws a check
    follows
15. [Iteration Passes](./iteration-passes.md): Work over one source is one pass, so two loops or
    chains over one collection collapse into one that produces every result, and a `filter` feeding
    one other call is folded into that call
16. [nestjs/](./nestjs/index.md): A NestJS api as ports and adapters, with services at the core,
    controllers and resolvers as the adapters over them, and GraphQL as the surface REST mirrors
17. [react-router/](./react-router/index.md): React Router framework-mode conventions: route
    authentication, route error boundaries, route containers, loader waterfalls and search-param
    writes
18. [react/](./react/index.md): Component structure, props, state and render behavior
19. [Readability](./readability.md): Optimize for the reader with the fewest bindings, passes and
    transforms, no novelty, nesting before joined conditions, distinct names and short variable
    liveness
20. [Reuse Before Creating](./reuse-before-creating.md): Find the existing primitive first, treat a
    near-miss as a hit, and never reuse into an architecture that is wrong
21. [Personal References](./personal-references.md): No developer name, email or handle appears in a
    tracked file or in outbound text, and work is written from the standpoint of any developer who
    picks it up
22. [Spread Order](./spread-order.md): In an object literal and a JSX element, position states
    precedence: a default goes before a spread, a value the code owns goes after it, and a spread
    never only restates
23. [style/](./style/index.md): Comments, function declarations, lookup misses, source text, strings
    and variable naming
24. [testing/](./testing/index.md): Spec file boundaries, parameterized cases, test harnesses
25. [typescript/](./typescript/index.md): Types, declarations, narrowing and naming
26. [Variable Economy](./variable-economy.md): A binding stays only where it does work a reader
    needs, a collection is one declared expression, no binding aliases a value already in reach, and
    a result returns as the expression that produces it
27. [Web Storage Access](./web-storage-access.md): Web storage is read after hydration, through an
    accessor that cannot throw, under a versioned key, and holds only the fields the browser reads
    back

## Structure

Child modules at this level are `[subject]/`: one per framework, language or discipline that a group
of code rules shares, such as a UI framework, the type system or testing. A rule about code in
general, which no such group shares, is a page at this level rather than a module of its own.

The axis shifts at this level. The parent, [practices/](../index.md), is organized on `[domain]/`,
and code-quality is one domain; below here the domain is fixed at the code itself, and the subject
is what distinguishes one child module from the next.

## Content

Each child module listed under Sections carries its own index naming its rules.

### What Belongs Here

This module holds the rules about how code is written and read.

### What Does Not

Three neighboring subjects have modules of their own:

| Not this                      | It goes here instead                        |
| ----------------------------- | ------------------------------------------- |
| How a session conducts itself | [workflow/](../workflow/index.md)           |
| Where configuration may live  | [monorepo/](../monorepo/index.md)           |
| How documentation is shaped   | [documentation/](../documentation/index.md) |
