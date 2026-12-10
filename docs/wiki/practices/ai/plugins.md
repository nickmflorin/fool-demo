<!-- Rule-sync: 93721ab43e7e -->

<!-- illustrative-paths: .claude/review-coach/ledger.yaml -->

# Plugins

This page argues when a capability is written as a Claude Code plugin rather than a rule, a skill, a
hook or a workspace, and why a plugin sits in the `@tooling/agents` workspace behind two boundaries,
is shaped around a provider-neutral core, and keeps its state per developer.

## Why a Plugin Is Reserved for a Bundle With a Switch

A plugin is the one unit Claude Code lets a developer turn on and off whole. It packages hooks,
skills, agents, a CLI and user settings behind one entry in `enabledPlugins`, and every piece of it
reads and writes the same state. That is worth its cost only where the pieces genuinely belong
together: a capability whose hooks, skills and CLI share one ledger, and that one developer wants
and another does not.

Each smaller tool is a better fit for anything less:

- **A rule** attaches by path whether anyone asks for it, so a convention every edit follows reaches
  every session. Shipped as a plugin's skill, the same convention reaches only the sessions that
  invoke it.
- **A skill** loads only when asked for, which is what a procedure wants, and it needs no switch of
  its own.
- **A hook in `tooling/agents`** runs for every contributor. A repository rule enforced from a
  plugin stops being enforced the moment a developer turns the plugin off, so a check the whole team
  is held to never lives in one.
- **A workspace** carries product code and the tooling the repository runs, with a manifest, the
  catalog and the layers that govern every workspace. A plugin is not one of its own, and sits
  inside the workspace that carries agent tooling.

```text
Disallowed: one hook enforcing a repository rule, packaged where a developer can switch it off.
  tooling/agents/src/plugins/no-main-commits/   (a PreToolUse hook denying a commit on main)

Correct: hooks, skills, an agent and a CLI share one ledger, and a developer turns them off together.
  tooling/agents/src/plugins/review-coach/   (SessionStart and Stop hooks, four skills, an agent,
                                              bin/review-coach)
```

## Why a Plugin Shares the Workspace and Keeps Two Boundaries

Claude Code loads the `larder` marketplace from a local directory, in place, so a plugin's files run
from the repository itself and Node resolves a bare specifier from the repository's `node_modules`.
A plugin that lives in the `@tooling/agents` workspace therefore reaches everything the workspace
reaches, and the design follows from that:

- **Reuse**: the plugin imports the tooling layers below the workspace (`@tooling/lib`,
  `@tooling/github`, `@tooling/monorepo`) and the workspace's npm dependencies, so a git runner, a
  date function or a schema library is written once for the repository rather than a second time for
  the plugin.
- **One pipeline**: the plugin's specs, typecheck and lint run in the workspace's own suite and
  jobs, so a plugin is held to the same coverage and the same rules as the code beside it, and no
  rule needs an exception for it.
- **A cost**: a remote marketplace copies only the plugin's folder into a cache, where the
  repository's `node_modules` is absent, so a plugin that imports a workspace works only from the
  repository. The install is a requirement, and until `yarn install` has run in the main checkout
  every hook of the plugin fails with a module-not-found error.

A plugin that shares a workspace can still erode into the code around it, so two boundaries keep it
a unit a developer can delete:

1. **Code specific to the plugin stays inside its folder**: the ledger format, the hook handlers and
   the CLI exist for this plugin alone
2. **Nothing outside the plugin's folder imports from it, and one plugin never imports another**:
   the only importer of a plugin is its own spec folder

### Why Code Specific to the Plugin Stays in Its Folder

A helper general to a domain, such as running `git` or formatting a date, is wanted by more than the
plugin, and a copy kept in the plugin drifts from the repository's. Such a helper goes to the
workspace or module that owns its domain, per
[domain placement](../architecture/domain-placement.md), and the plugin imports it. A helper no
other code would reuse stays in the plugin, because moving it out only adds a public surface to
maintain. No tool can tell the two apart, so review judges this boundary.

### Why Nothing Outside Imports From a Plugin

A plugin is switchable, and code that imports it stops working when a developer turns the plugin off
or deletes it. With the second boundary held, deleting a plugin is deleting its folder and its spec
folder, and nothing else breaks. A plugin importing another plugin's folder couples two units that
each have their own switch.

### What Enforces the Boundaries

`larder/no-external-plugin-folder-imports`, in
[`no-external-plugin-folder-imports.mjs`](../../../../tooling/eslint/src/plugins/larder/rules/import-boundaries/no-external-plugin-folder-imports.mjs),
enforces the second boundary. It recognizes a plugin's folder by its `.claude-plugin/plugin.json`
and reports an import of that folder from outside it, apart from the plugin's own specs, and an
import of one plugin's folder from another. Its messages point at this page. The first boundary,
where a plugin lives, how it is shaped and where its state goes are judged in review.

```typescript
// tooling/agents/src/plugins/review-coach/lib/ledger.mts
// Correct: a tooling layer below the workspace, a workspace dependency and a sibling file.
import { load } from 'js-yaml';

import { git } from '@tooling/github/git/runner';
import type { Ledger } from './types.mts';

// Disallowed: a reach into another plugin's folder.
import { readConfig } from '../../improve/lib/config/config.mts';
```

## Why a Plugin Is Shaped as It Is

A plugin sits in `tooling/agents/src/plugins/<name>/`, behind a marketplace named `larder` declared
in `tooling/agents/.claude-plugin/marketplace.json`. Each entry's `source` is a relative path such
as `./src/plugins/<name>`: Claude Code refuses `..` in a relative source, and a folder outside a
package never names that package's `src/`, so `.claude/settings.json` registers the workspace
directory `./tooling/agents` and the marketplace manifest sits at its root. A plugin is not a
workspace of its own: it has no manifest, and nothing depends on it.

The marketplace is a local directory, so Claude Code runs it from the main checkout. A session in a
worktree therefore runs the main checkout's copy. Passing the plugin's folder to
`claude --plugin-dir` tries a worktree's copy instead.

The folder splits along the one seam a second provider would cut, and its specs mirror it under the
workspace's `tests/`:

```text
tooling/agents/
├── .claude-plugin/    # the larder marketplace
├── src/plugins/<name>/
│   ├── .claude-plugin/    # provider-specific: the manifest and its userConfig
│   ├── agents/            # provider-specific
│   ├── hooks/             # provider-specific: hooks.json and its handlers
│   ├── skills/            # provider-specific
│   ├── bin/               # the core: the CLI
│   └── lib/               # the core
└── tests/plugins/<name>/  # the plugin's specs, mirroring src/
```

The Claude Code parts are the manifest, the hooks, the skills and the agents, and the core is `lib/`
and `bin/`, the part a split would keep. The adapter boundary is not built until a second provider
exists to design it against, because a boundary drawn against one provider guesses at what the
second needs. Keeping new Claude Code specifics out of the core in the meantime is what keeps that
split a move rather than a rewrite.

A plugin's hooks register in its own `hooks/hooks.json`. Registered in `.claude/settings.json`
instead, a hook keeps running after the developer turns the plugin off, which breaks the one switch
that justifies a plugin at all.

The remaining pieces follow the repository's conventions for any package:

- **The specs** run in the workspace's own suite, typecheck and lint, with no scripts of their own,
  so a plugin is held to the same coverage as the code beside it.
- **The reference module** at `docs/wiki/reference/ai/plugins/<name>/` describes the plugin, and its
  `README.md` carries only the name, a sentence and the link, as a workspace's does.
- **A nested `CLAUDE.md`** carries the plugin's local invariants, merged with the root file as every
  nested one is.

## Why a Plugin's State Stays Per Developer

A plugin's state records what one developer's sessions did: what was observed, decided and resolved.
Written to a tracked file, it would land in every contributor's diff and conflict on every branch.
Written under `.store/.data.local/<plugin>/`, which git ignores, it stays the developer's own. A
plugin may still write a tracked file such as `.claude/settings.json` when a developer asks it to,
since what it writes then is configuration for them to review and commit, not a record of their
sessions.

What the team does share is configuration, and configuration is committed and opt-in. A committed
file under `.claude/<name>/` or a key in `.claude/settings.json` offers the team's settings, and
each developer takes them up from their own `.claude/settings.local.json` or the plugin's
`userConfig`. The same file turns the plugin itself off: `"<name>@larder": false` under
`enabledPlugins` in `.claude/settings.local.json` outranks the committed `true`.

```text
Correct: the ledger is the developer's, and a committed preset waits for them to opt in.
  .store/.data.local/review-coach/       written by the plugin, ignored by git
  .claude/review-coach/presets/*.yaml    committed, off until listed in .claude/settings.local.json

Disallowed: the plugin records each developer's decisions in a tracked file, so every session's
state lands in every contributor's diff.
  .claude/review-coach/ledger.yaml
```
