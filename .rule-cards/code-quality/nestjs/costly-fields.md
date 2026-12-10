<!-- Generated from .rule-library/code-quality/nestjs/costly-fields.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4baffb996275 -->

# Costly Fields

A costly field is one that costs work to compute beyond the row it sits on, such as a total over
other rows. On a GraphQL surface it resolves on selection, and its REST twin always carries it.

## A Costly Field Resolves on Selection
- **A costly GraphQL field is never switched on by an argument that leaves it nullable for "not asked".**
- **A costly field is a `@ResolveField`, resolved only when a query selects it.**
- **Its type is what it can actually answer**: non-null where every parent has a value, and nullable only where a parent genuinely has none.
- **It is batched per request**, through a request-scoped DataLoader, so a list costs a fixed number of queries whatever its length.
- **Its field resolver lives in a resolver class apart from the operation resolver**, so the operation resolver stays a singleton while the loader is request-scoped.

### A Loader Whose Answer Depends on More Than the Row
- **The loader is keyed by everything the answer depends on beyond the row's id**, such as the caller's tenant, id and role, with one batch per such key, so a cached answer never crosses callers.
- **A key missing from the batch result rejects that key's load with an `Error` naming it, never a default value**: the batch's keys are invariant ids, so a miss is a defect, per `docs/wiki/practices/code-quality/style/lookup-misses.md`.
- **The field resolver reads the loader and holds no logic of its own**: every decision about the answer sits in the service the batch calls.

## The REST Twin Always Carries a Costly Field
- **The REST twin always includes a costly field**, because REST has no field selection.
- **The field sits on the REST response type and not on the GraphQL object type's own projection**, which keeps the parity `docs/wiki/practices/code-quality/nestjs/api-surfaces.md` requires: the same data from the same service.

## Arguments That Shape the Rows
- **An argument that filters, sorts or pages rows is not a switch for a field, and this rule does not reach it.**

Full rule: .rule-library/code-quality/nestjs/costly-fields.md
