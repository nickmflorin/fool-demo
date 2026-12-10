# Testing

This module holds the rules that decide what a test suite may reach and how the suites divide
between unit and integration runs. That line is an architectural boundary, so it has a module of its
own, while the conventions for how a spec is written sit under code quality.

## Sections

1. [Unit Test Scope](./unit-test-scope.md): A unit test exercises its code and code-only
   dependencies alone; a test that reaches the network or a service, needs a running database,
   starts a server, or runs a real tool is an integration test, and mocking comes first

## Content

The pages in this module set the boundary between a unit test and an integration test, and with it
which suite a test belongs to and which run CI gives it.

### What Belongs Here

This module holds the rules about the reach of a test suite: what a unit test may touch past its own
code, when a test belongs in an integration suite instead, and what enforces the line.

### What Does Not

Two neighboring subjects are covered elsewhere:

| Not this                                   | It goes here instead                                           |
| ------------------------------------------ | -------------------------------------------------------------- |
| How a spec is placed, divided and asserted | [code-quality/testing/](../code-quality/testing/index.md)      |
| Which test scripts a workspace declares    | [monorepo/structure/scripts](../monorepo/structure/scripts.md) |
