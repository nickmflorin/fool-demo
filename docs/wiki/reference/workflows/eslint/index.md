# Guardrails

This module describes the repository's checkers as they stand, beside the rules for configuring them
under [Practices → guardrails/](../../../practices/monorepo/guardrails/index.md).

## Sections

1. [ESLint: Deferred Rules](./eslint-deferred-rules.md): the running catalog of rules judged useful
   but not currently enableable, each with what blocks adoption and what unblocks it

## Content

The practices module says how each checker is configured. This module records what that
configuration leaves out, which nobody is being told to do anything about until the thing blocking
it moves.

### What Belongs Here

This module describes what the checkers' configuration leaves off, and why: each rule deferred until
a blocker clears, with the blocker and the condition that clears it.

### What Does Not

One neighboring subject has a module of its own:

| Not this                                 | It goes here instead                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| Where a checker's configuration may live | [Practices → guardrails/](../../../practices/monorepo/guardrails/index.md) |
