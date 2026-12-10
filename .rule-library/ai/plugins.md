---
description:
  'A Claude Code plugin is for a capability bundling several components behind one switch with its
  own state; it lives in tooling/agents/src/plugins/<name>/, shares the tooling layers like any
  other code of that workspace, keeps its specific code in its folder with nothing outside importing
  from it, and keeps its state per developer'
paths:
  - 'tooling/agents/src/plugins/**'
  - 'tooling/agents/.claude-plugin/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/no-external-plugin-folder-imports']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ai.agents', 'architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ai/plugins.md -->

# Plugins

Write a capability as a Claude Code plugin only where it bundles several Claude Code components
behind one switch a developer can turn off and keeps state of its own. Write it under
`tooling/agents/src/plugins/<name>/`, inside the `@tooling/agents` workspace, with its state kept
per developer.

## When a Plugin Is the Right Tool

| The capability                                                                                             | It is                                                             |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Several components (hooks, skills, agents, a CLI, user settings) turned on or off together, with own state | A plugin under `tooling/agents/src/plugins/<name>/`               |
| One convention every edit to some files follows                                                            | A rule under `.rule-library/`                                     |
| A procedure loaded when someone asks for it                                                                | A skill under `.claude/skills/`                                   |
| One hook enforcing a repository rule                                                                       | A hook in `tooling/agents`, registered in `.claude/settings.json` |
| Product code, or tooling code the repository runs                                                          | A workspace                                                       |

- **A capability is a plugin only where several components turn on or off together with state of its
  own.** One convention every edit follows is a rule, a procedure loaded on request is a skill, one
  hook enforcing a repository rule is a hook in `tooling/agents`, and product code or tooling code
  the repository runs is a workspace.
- **Every component of a plugin serves the one capability.** A component that stands alone is the
  rule, skill or hook the table names, never a plugin of one.
- **A repository rule is never enforced from a plugin.** A developer can turn a plugin off, so a
  check every contributor is held to is a hook in `tooling/agents`.

```text
Correct: hooks, skills, an agent and a CLI share one ledger, and a developer turns them off together.
  tooling/agents/src/plugins/review-coach/   (SessionStart and Stop hooks, four skills, an agent,
                                              bin/review-coach)

Disallowed: one hook enforcing a repository rule, packaged where a developer can switch it off.
  tooling/agents/src/plugins/no-main-commits/   (a PreToolUse hook denying a commit on main)
```

```text
Disallowed: a convention every edit follows, shipped as a plugin's skill a session has to invoke.
  tooling/agents/src/plugins/jsdoc-style/skills/jsdoc/SKILL.md

Correct: the convention is a rule, which attaches by path whether anyone asks for it or not.
  .rule-library/code-quality/style/commenting/jsdoc-style.md
```

## A Plugin Shares the Workspace and Keeps Two Boundaries

A plugin is code of the `@tooling/agents` workspace, so every rule reaches it as it reaches any
other code there.

- **The runtime may import** any workspace `@tooling/agents` may import (the tooling layers below
  it, such as `@tooling/lib`, `@tooling/github` and `@tooling/monorepo`) and the workspace's npm
  dependencies, such as `zod` and `js-yaml`.
- **The plugin needs the repository's `yarn install`** in the main checkout, and its hooks fail with
  a module-not-found error until that install has run. A plugin installed from a remote marketplace
  does not work, because Claude Code copies only the plugin's folder into its cache.
- **No rule has a library exception for a plugin.** A rule's library requirement, such as
  `pruneObject`, Luxon or the `@tooling/github` git runner, binds plugin code like any other
  workspace code.
- **Boundary one: code specific to the plugin stays inside its folder.** Review judges this
  boundary.
- **Code general to a domain goes to that domain's workspace or module**, such as a git helper or a
  date function, per `docs/wiki/practices/architecture/domain-placement.md`.
- **Boundary two: nothing outside a plugin's folder imports from it, except the plugin's own specs,
  and one plugin never imports another's folder.** Deleting a plugin is then deleting its folder and
  its spec folder.
- `larder/no-external-plugin-folder-imports` enforces boundary two, in
  `tooling/eslint/src/plugins/larder/rules/import-boundaries/no-external-plugin-folder-imports.mjs`,
  and recognizes a plugin's folder by its `.claude-plugin/plugin.json`.

```typescript
// tooling/agents/src/plugins/review-coach/lib/ledger.mts
// Correct: a tooling layer below the workspace, a workspace dependency and a sibling file.
import { load } from 'js-yaml';

import { git } from '@tooling/github/git/runner';
import type { Ledger } from './types.mts';

// Disallowed: a reach into another plugin's folder.
import { readConfig } from '../../improve/lib/config/config.mts';
```

```typescript
// tooling/agents/src/hooks/session-banner.mts
// Disallowed: a file outside the plugin's folder imports from it.
import { readLedger } from '../plugins/review-coach/lib/ledger.mts';

// tooling/agents/tests/plugins/review-coach/ledger.test.mts
// Correct: the plugin's own spec imports from it.
import { readLedger } from '../../../src/plugins/review-coach/lib/ledger.mts';
```

## Where a Plugin Lives and How It Is Shaped

- **A plugin lives in `tooling/agents/src/plugins/<name>/`**, and
  `tooling/agents/.claude-plugin/marketplace.json` lists it in the `larder` marketplace, each
  entry's `source` a relative path such as `./src/plugins/<name>`. `.claude/settings.json` registers
  the directory `./tooling/agents`.
- **A plugin is not a yarn workspace**: it is a folder of `@tooling/agents`, has no `package.json`
  of its own, and no workspace depends on it.
- The marketplace and the plugin run in place from the main checkout, so a session in a worktree
  runs the main checkout's copy. `claude --plugin-dir tooling/agents/src/plugins/<name>` tries a
  worktree's copy.
- **The Claude Code parts are provider-specific**: the manifest at `.claude-plugin/plugin.json` with
  its `userConfig`, `hooks/hooks.json` and the handlers it names, `skills/` and `agents/`.
- **The core is `lib/` and `bin/`**, the part a provider split keeps.
- **New Claude Code specifics go in the provider-specific parts rather than the core**, and the
  split into a core and an adapter waits for a second provider.
- **A plugin's hooks register in its own `hooks/hooks.json`** and run its own handlers, never
  through `.claude/settings.json` or the `tooling/agents` hook runner.
- **The specs mirror the plugin** under `tooling/agents/tests/plugins/<name>/` like any other
  module, and run in the workspace's own suite, typecheck and lint, with no scripts of their own.
- **The plugin's reference module** is `docs/wiki/reference/ai/plugins/<name>/`, and the plugin's
  `README.md` carries its name, one sentence and a link there, and nothing the module holds.
- **A nested `CLAUDE.md`** in the plugin's folder carries the plugin's local invariants, under the
  root `CLAUDE.md`'s rules for a nested file.

```text
tooling/agents/
├── .claude-plugin/
│   └── marketplace.json        # the larder marketplace
├── src/plugins/<name>/
│   ├── .claude-plugin/
│   │   └── plugin.json         # provider-specific: the manifest and its userConfig
│   ├── agents/                 # provider-specific
│   ├── hooks/                  # provider-specific: hooks.json and its handlers
│   ├── skills/                 # provider-specific
│   ├── bin/                    # the core: the CLI
│   ├── lib/                    # the core
│   ├── CLAUDE.md
│   └── README.md
└── tests/plugins/<name>/       # the plugin's specs, mirroring src/
```

```text
Disallowed: the plugin's hook is registered beside the repository's own, so turning the plugin off
leaves it running.
  .claude/settings.json   Stop: node tooling/agents/src/plugins/<name>/bin/<name> hook stop

Correct: the hook is registered by the plugin, so it switches off with it.
  tooling/agents/src/plugins/<name>/hooks/hooks.json
                          Stop: node ${CLAUDE_PLUGIN_ROOT}/bin/<name> hook stop
```

## A Plugin's State Stays Per Developer

- **A plugin writes its state under `.store/.data.local/<plugin>/`**, which git ignores, so each
  developer's ledger, cache or record is their own.
- **A plugin never writes its state to a tracked file.** It writes a tracked file, such as
  `.claude/settings.json`, only as configuration a developer asks it to write, for them to commit.
- **What the team shares is committed configuration** the plugin reads, such as a YAML file under
  `.claude/<name>/` or a key in `.claude/settings.json`, and a developer opts into it from their own
  `.claude/settings.local.json` or the plugin's `userConfig`.
- A developer turns a plugin off with `"<name>@larder": false` under `enabledPlugins` in their
  `.claude/settings.local.json`, which outranks the committed file.

```text
Correct: the ledger is the developer's, and a committed preset waits for them to opt in.
  .store/.data.local/review-coach/       written by the plugin, ignored by git
  .claude/review-coach/presets/*.yaml    committed, off until listed in .claude/settings.local.json

Disallowed: the plugin records each developer's decisions in a tracked file, so every session's
state lands in every contributor's diff.
  .claude/review-coach/ledger.yaml
```
