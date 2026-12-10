# @tooling/testing

This package holds what every workspace's test runner reads and that depends on no workspace itself:
the test worker cap, the coverage scope and the coverage-hint plugin, the git isolation a tooling
suite runs under, and the scratch directory a spec writes into.

A module belongs here when a runner config or a spec needs it and it imports no workspace. A module
that needs git beyond the one probe that lists the repository-addressing variables belongs to
`@tooling/github`, and one every tooling module reads outside a suite (the repository root, the
styled console output) to `@tooling/lib`.

What it holds and how each part works is
[Reference → @tooling/testing](../../docs/wiki/reference/workspaces/tooling/testing/index.md).
