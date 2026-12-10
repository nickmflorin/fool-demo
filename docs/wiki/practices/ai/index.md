# AI

This module holds the conventions that govern the AI harness's own corpus: the rules, skills, agents
and hooks that steer a session.

## Sections

1. [Agent Frontmatter](./agent-frontmatter.md): An agent definition pins its model and effort,
   declares in `models` the pairs it may run at, admits its own pin, and carries no frontmatter key
   Claude Code does not document
2. [Plugins](./plugins.md): A Claude Code plugin is for a capability bundling several components
   behind one switch with its own state; it lives in `plugins/<name>/`, its runtime imports only
   `node:` built-ins, its own files and an npm package the root manifest declares, and its state
   stays per developer
3. [Rule Granularity](./rule-granularity.md): Every rule governs one construct, decided from the
   code it applies to, so one write gate could target it alone; a rule mixing constructs is split
   before it is extended

## Content

The harness's corpus is text an agent reads rather than code a program runs, and its conventions
decide how that corpus is divided so each piece reaches the session that needs it.

### What Belongs Here

This module holds the rules about how the harness's rules, skills, agents, hooks and plugins are
divided and shaped.

### What Does Not

Three neighboring subjects have modules of their own:

| Not this                                     | It goes here instead                         |
| -------------------------------------------- | -------------------------------------------- |
| How a rule's or a page's prose is written    | [documentation/](../documentation/index.md)  |
| How a session conducts itself while it works | [workflow/](../workflow/index.md)            |
| How the harness's mechanisms currently work  | [reference/ai/](../../reference/ai/index.md) |
