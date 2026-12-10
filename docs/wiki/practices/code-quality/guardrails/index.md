# Guardrails

This module holds the conventions that govern the machine checks code answers to: when an ESLint
rule may be disabled, the one contract every mechanism that withdraws a check follows, and how a
spelling finding is resolved.

## Sections

1. [Escape Hatches](./escape-hatches.md): One contract for every mechanism that withdraws a machine
   check, with a named target, a `--` reason, a removal condition and an owner
2. [ESLint](./eslint.md): The disable discipline at every scope, where every rule is `Never` by
   default, a closed catalog holds the exceptions, and each directive and config-level exemption is
   justified
3. [Spelling](./spelling.md): How a CSpell finding is resolved, by fixing it, adding a real word to
   the project dictionary, or suppressing it at the narrowest scope, in that order

## Content

A check that reports on code is only worth what its exceptions leave of it. The pages in this module
are the code-side half of the guardrails: what a writer may do when a check disagrees with the code
in front of them. How each check is configured across the workspaces is the monorepo-side half,
[Monorepo → guardrails/](../../monorepo/guardrails/index.md).

### What Belongs Here

This module holds the rules for satisfying, suppressing or exempting a machine check from inside the
code it reads.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                  | It goes here instead                                             |
| ----------------------------------------- | ---------------------------------------------------------------- |
| How a check is configured per workspace   | [Monorepo → guardrails/](../../monorepo/guardrails/index.md)     |
| Which checker runs when, and on whose ask | [Verification Commands](../../workflow/verification-commands.md) |
