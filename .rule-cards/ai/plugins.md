<!-- Generated from .rule-library/ai/plugins.md by `yarn rules:build` — edit the library file, never this one. Rule body: 93721ab43e7e -->

# Plugins

Write a capability as a Claude Code plugin only where it bundles several Claude Code components
behind one switch a developer can turn off and keeps state of its own. Write it under
`tooling/agents/src/plugins/<name>/`, inside the `@tooling/agents` workspace, with its state kept
per developer.

## When a Plugin Is the Right Tool
- **A capability is a plugin only where several components turn on or off together with state of its own.**
- **Every component of a plugin serves the one capability.**
- **A repository rule is never enforced from a plugin.**

## A Plugin Shares the Workspace and Keeps Two Boundaries
- **The runtime may import** any workspace `@tooling/agents` may import (the tooling layers below it, such as `@tooling/lib`, `@tooling/github` and `@tooling/monorepo`) and the workspace's npm dependencies, such as `zod` and `js-yaml`.
- **The plugin needs the repository's `yarn install`** in the main checkout, and its hooks fail with a module-not-found error until that install has run.
- **No rule has a library exception for a plugin.**
- **Boundary one: code specific to the plugin stays inside its folder.**
- **Code general to a domain goes to that domain's workspace or module**, such as a git helper or a date function, per `docs/wiki/practices/architecture/domain-placement.md`.
- **Boundary two: nothing outside a plugin's folder imports from it, except the plugin's own specs, and one plugin never imports another's folder.**

## Where a Plugin Lives and How It Is Shaped
- **A plugin lives in `tooling/agents/src/plugins/<name>/`**, and `tooling/agents/.claude-plugin/marketplace.json` lists it in the `larder` marketplace, each entry's `source` a relative path such as `./src/plugins/<name>`.
- **A plugin is not a yarn workspace**: it is a folder of `@tooling/agents`, has no `package.json` of its own, and no workspace depends on it.
- **The Claude Code parts are provider-specific**: the manifest at `.claude-plugin/plugin.json` with its `userConfig`, `hooks/hooks.json` and the handlers it names, `skills/` and `agents/`.
- **The core is `lib/` and `bin/`**, the part a provider split keeps.
- **New Claude Code specifics go in the provider-specific parts rather than the core**, and the split into a core and an adapter waits for a second provider.
- **A plugin's hooks register in its own `hooks/hooks.json`** and run its own handlers, never through `.claude/settings.json` or the `tooling/agents` hook runner.
- **The specs mirror the plugin** under `tooling/agents/tests/plugins/<name>/` like any other module, and run in the workspace's own suite, typecheck and lint, with no scripts of their own.
- **The plugin's reference module** is `docs/wiki/reference/ai/plugins/<name>/`, and the plugin's `README.md` carries its name, one sentence and a link there, and nothing the module holds.
- **A nested `CLAUDE.md`** in the plugin's folder carries the plugin's local invariants, under the root `CLAUDE.md`'s rules for a nested file.

## A Plugin's State Stays Per Developer
- **A plugin writes its state under `.store/.data.local/<plugin>/`**, which git ignores, so each developer's ledger, cache or record is their own.
- **A plugin never writes its state to a tracked file.**
- **What the team shares is committed configuration** the plugin reads, such as a YAML file under `.claude/<name>/` or a key in `.claude/settings.json`, and a developer opts into it from their own `.claude/settings.local.json` or the plugin's `userConfig`.

Full rule: .rule-library/ai/plugins.md
