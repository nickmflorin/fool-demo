# Plugins

The Claude Code plugins this repository commits in the `@tooling/agents` workspace: the `larder`
marketplace that registers them, which plugins it lists, and a module for each plugin.

## Sections

1. [The improve plugin](./improve/index.md): what the `improve` plugin records, how it moves a
   finding from a session to a resolution, and its ledger, hooks, skills and CLI
2. [The statusline plugin](./statusline/index.md): the committed status line, its rows and
   indicators, how a developer configures or removes it, and the VS Code panel mod
3. [The pr-progress-panel plugin](./pr-progress-panel/index.md): the pane that shows where each pull
   request an orchestrating session runs stands, and the status file it reads

## Structure

Child modules at this level are `[plugin]/`, one per plugin the marketplace lists, named for the
plugin and holding that plugin's pages. A page about the marketplace or about plugins as a whole is
a page here, never a sibling module.

## Content

This module describes the plugins a session is offered and the marketplace that offers them. It is
descriptive throughout: what a plugin's runtime may import is a practice, not a reference.

### What Belongs Here

This module holds the table of committed plugins, which no single plugin owns, and a module for each
plugin whose behavior a row of that table cannot convey.

### What Does Not

Three neighboring subjects are documented elsewhere:

| Not this                             | It goes here instead                      |
| ------------------------------------ | ----------------------------------------- |
| What a plugin's runtime may import   | [practices/](../../../practices/index.md) |
| The skills under `.claude/skills/`   | [Skills](../skills/index.md)              |
| What the committed settings register | [Claude Settings](../settings/index.md)   |

## Committed Plugins

The plugins below are listed in `tooling/agents/.claude-plugin/marketplace.json`, which declares the
`larder` marketplace, and each is described by its own `.claude-plugin/plugin.json`. The table is
generated from those two files, so a plugin appears here once the marketplace lists it, and a plugin
with a reference module links to it. `yarn docs:plugins-index` rewrites the table, and
`yarn docs:plugins-index:check` fails when the page differs from the manifests.

<!-- generated: plugins -->

| Plugin              | Reference module                                  | What it does                                                                                                                                                                         |
| ------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `improve`           | [improve](./improve/index.md)                     | Records friction and inefficiency observations inside developer-defined focus areas, raises them at the end of the turn, and tracks what was decided and resolved in a local ledger. |
| `pr-progress-panel` | [pr-progress-panel](./pr-progress-panel/index.md) | A pane that shows where each orchestrated pull request stands, read from the session's status file.                                                                                  |
| `statusline`        | [statusline](./statusline/index.md)               | Renders the status line, records what the session is doing for it to show, and sets the VS Code panel indicators.                                                                    |

<!-- /generated -->
