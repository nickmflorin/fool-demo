# AI Tooling

This module describes how the repository's own AI tooling is built: the rule trees, the hooks, the
MCP servers, the skills, the plugins and the parity mechanism that binds them.

## Sections

1. [Claude Code Loading Mechanics](./claude-code-mechanics.md): Which files reach a session, what
   they cost, when they reload, and what changes in a monorepo
2. [Claude Settings](./settings/index.md): What lives in the checked-in `.claude/settings.json`,
   what stays per-machine, and why each excluded value stays out
3. [rules/](./rules/index.md): How a rule is stored, generated, loaded and checked: the four trees a
   rule spans, every frontmatter field and which of them Claude Code reads, the operations a rule
   loads on, the write gate, the digest that pins a wiki page, and the checks that keep the copies
   level
4. [Hooks](./settings/hooks/index.md): Every hook the settings register: its event, what it checks,
   its timeout, the variable that tunes it, how it fails open, and what it keeps between calls
5. [Hook Overrides](./settings/hooks/overrides.md): Every environment variable a hook reads, with
   its default and values, generated from the override registry
6. [Rule Scope](./rule-scope.md): Every ESLint rule some workspace enables, grouped by whether an
   agent satisfies it while writing, leaves it to the fixer, or meets it only on request; generated
   from the catalog
7. [Skills](./skills/index.md): The committed and per-machine skill tiers, how one is added or
   vendored, and a reference page per skill that needs one
8. [Context Budget](./context-budget.md): What the rule corpus costs a turn, how that is measured,
   and which number a limit on a turn's cost is set from
9. [Sessions](./sessions.md): How the Claude sessions on one machine are told apart: the naming
   convention, the ledger recording the checkout and branch each is working in, what each status
   means, and the session whose checkout was removed underneath it
10. [MCP Servers](./mcp-servers/index.md): The servers `.mcp.json` declares for every contributor,
    what each exposes, the scope model behind a tracked declaration, and a page per server whose
    setup needs one
11. [Plugins](./plugins/index.md): The Claude Code plugins committed in the `@tooling/agents`
    workspace, how the `larder` marketplace registers and enables them, and a module per plugin

## Structure

Child modules at this level are `[mechanism]/`, one per piece of AI tooling with enough surface to
need more than a page. A new page about an existing mechanism belongs inside its module; a page
about the tooling as a whole is a sibling here.

## Content

This module is descriptive: it explains how the AI tooling works. The rules that tooling enforces
are themselves in [practices/](../../practices/index.md), and the distinction is worth holding onto:
a page in this module describes the mirror, while a page in `practices/` is mirrored.

### What Belongs Here

This module describes the rule trees and how parity between them is maintained, the settings and the
hooks they register, the MCP servers, the skills, the plugins, the session ledger and the context
budget.

### What Does Not

Neighboring subjects have homes of their own:

| Not this                                          | It goes here instead                                                |
| ------------------------------------------------- | ------------------------------------------------------------------- |
| A rule an agent must follow                       | [practices/](../../practices/index.md)                              |
| How to run one of these tools, or configure it    | [workspaces/tooling/agents/](../workspaces/tooling/agents/index.md) |
| What a root script is called and what it costs    | [monorepo/scripts/](../scripts/index.md)                            |
| How a pull request moves through these mechanisms | [workflows/](../workflows/index.md)                                 |
