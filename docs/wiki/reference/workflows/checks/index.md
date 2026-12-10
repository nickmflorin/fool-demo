# Checks

This module describes the checks the repository runs as a change crosses a boundary, and what
narrows each one to what changed.

## Sections

1. [schedule/](./schedule/index.md): Which checks run after an edit, at Stop, at a commit and at a
   push, in which posture, how a changed file is traced to the workspaces whose checks it runs, and
   what each invocation costs

## Structure

Child modules at this level are `[check-concern]/`, one per concern of how the checks are run. The
checkers' own pages are not children here: [ESLint](../eslint/index.md) and
[Git Hooks](../git-hooks/index.md) are siblings of this module under Workflows.

## Content

A page in this module describes what is checked and when, as the committed configuration stands.

### What Belongs Here

This module describes the order of the check triggers, the posture each check runs in and the scope
each one is narrowed to.

### What Does Not

Neighboring subjects have homes of their own:

- **What a rule requires of code**: [Practices](../../../practices/index.md)
- **How a Claude Code hook that runs a trigger is registered**:
  [Hooks](../../ai/settings/hooks/index.md)
- **What runs at each git boundary**: [Git Hooks](../git-hooks/index.md)
- **Which ESLint rules are judged useful but not yet enableable**: [ESLint](../eslint/index.md)
