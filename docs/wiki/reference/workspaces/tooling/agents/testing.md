# Testing

This page describes how the package's suite is held to coverage, which files the coverage gate
excludes, and why each exclusion exists.

## The Coverage Bar

The suite holds every module under `src/` to 100% coverage apart from the files `vitest.config.mts`
excludes by path: the files of the `local-verifying` entry that no spec imports, the skill's
`schemas.mts`, `lint-delta/baseline.mts`, `coverage-delta/delta.mts`,
`coverage-delta/vitest-runs.mts` (the last three under `src/skills/local-verifying/scripts/`) and
every entry point, which [The Entry Points](#the-entry-points) covers. Apart from the entry's
`types.mts` and the skill's `schemas.mts`, which declare the shapes the others share, each
orchestrates the real checkout, resolving its root and running git, Yarn and the checkers against
it, so a spec cannot run one against a scratch tree. The exclusion is a stopgap: none of them takes
the dependencies it reaches for as parameters, and the modules they draw their logic from, such as
the catalog, the verdicts, the lint findings and the coverage selection, are held to the bar.

## The Entry Points

Every `exec.mts` under `src/` is excluded too, by the one `**/exec.mts` pattern, and that exclusion
is permanent: each runs only as a process of its own, which the instrumentation never sees, and each
only calls into a module beside it.
