# Guardrails

This module holds the conventions that govern how the repository's checkers are configured across
the workspaces: where the ESLint and Prettier configuration lives, which parts a workspace may
declare for itself, and which checks CI owes a step to.

## Sections

1. [CI Runs a Superset of What Runs Locally](./ci-superset.md): Every check that exists locally runs
   in a workflow, by checker and never necessarily by script, and CI never depends on the local
   runner
2. [ESLint](./eslint.md): Lint configuration lives once in `@tooling/eslint`; a workspace spreads
   the base and adds only what is local
3. [Prettier](./prettier.md): Formatting configuration is root-only: the single `.prettierrc.yaml`,
   the single `.prettierignore`, what a per-workspace override costs, and how packages outside the
   yarn workspace toolchain reach the root binary without vendoring a second copy

## Content

Each checker answers the same question differently: whether its configuration belongs to the
repository or to the workspace. Prettier sees the whole repository at once, so its configuration is
root-only; ESLint builds a type program per workspace, so each workspace spreads a shared base. The
ESLint and Prettier pages record which answer each checker gets and why, and the CI superset page
records where every check has to run whichever answer its checker gets. What a writer may do when a
check disagrees with their code is the code-side half,
[Code Quality → guardrails/](../../code-quality/guardrails/index.md).

### What Belongs Here

This module holds the rules about where a checker's configuration lives, what a workspace may
declare for it, and where a check has to run.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                           | It goes here instead                                                 |
| ---------------------------------- | -------------------------------------------------------------------- |
| When a single rule may be disabled | [Code Quality → guardrails/](../../code-quality/guardrails/index.md) |
| Which rules are deferred, and why  | [Reference → ESLint](../../../reference/workflows/eslint/index.md)   |
