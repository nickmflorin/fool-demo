# Testing

This module describes how the repository's test runs measure and report what they cover.

## Sections

1. [Coverage Instrumentation](./coverage-instrumentation.md): Which transform carries each
   workspace's TypeScript to the istanbul instrumenter, how Vite's TypeScript transform can discard
   an `istanbul ignore` hint before the Vitest provider reads it, and the plugin that marks the hint
   for it

## Content

A page in this module follows one part of a test run from the code under test to the number a run
reports.

### What Belongs Here

This module describes how coverage is instrumented and read as the repository's configuration
stands.

### What Does Not

Neighboring subjects have homes of their own:

- **How one workspace tests its own code**: the workspace's page under
  [Workspaces](../workspaces/index.md)
- **Which checks run when a change crosses a boundary**: [Checks](../workflows/checks/index.md)
- **What a test must do to count as written well**: [Practices](../../practices/index.md)
