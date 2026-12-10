# improve Plugin

A folder of the `@tooling/agents` workspace, not a workspace of its own. Claude Code runs it in
place from the `larder` marketplace, registered as `./tooling/agents`, and Node runs the `.mts`
sources directly by stripping their types, so there is no build step. The marketplace resolves
against the main checkout, so a session in a worktree runs the main checkout's copy: an edit made
here reaches a session only through `claude --plugin-dir tooling/agents/src/plugins/improve` until
the main checkout carries it. The plugin needs the repository installed there, and its hooks fail
with a module-not-found error until `yarn install` has run.

What the plugin does and how each part works is the reference module,
`docs/wiki/reference/ai/plugins/improve/index.md`.

## The Two Boundaries

Code specific to this plugin stays in this folder, and code general to a domain goes to that
domain's workspace. Nothing outside this folder imports from it except its specs under
`tooling/agents/tests/plugins/improve/`, and it never imports another plugin.
`docs/wiki/practices/ai/plugins.md` argues both, and `larder/no-external-plugin-folder-imports`
enforces the second.

## Running the Suite

The specs mirror this folder under `tooling/agents/tests/plugins/improve/` and run in the
workspace's suite, at its coverage thresholds. Narrow a run to the plugin with a path filter, and
run the CLI through the workspace script:

```bash
yarn workspace @tooling/agents test -- tests/plugins/improve
yarn workspace @tooling/agents improve <args>
```

Each spec builds a temporary git repository with a bare `origin`, so no run touches a real ledger,
and each run of the CLI or a hook is handed `IMPROVE_NOW`, which fixes the clock it reads.

## A Command Is Listed to Be Documented

The CLI dispatches a command by its module's file name under `lib/commands/`, but `improve help`
lists only the modules `lib/commands/help.mts` imports, and
`docs/wiki/reference/ai/plugins/improve/cli.md` is generated from `improve help --markdown`. A new
command module is added to that table, and the page is regenerated in the same change:

```bash
yarn docs:plugins-cli
```

## Existing Ledgers Are a Frozen Contract

A developer's ledger outlives the code that wrote it, and the hooks run in every session that has
the plugin enabled, so the ledger's files and the CLI's surface are a contract. A change here keeps
these exactly as they are:

- the CLI's commands, flags, output and exit codes, which the skills and the researcher agent parse
- the hooks' stdin fields and their stdout, stderr and exit code
- the YAML files' shapes, keys, key order and enum values
- the finding codes `check` and `doctor` report

Where one of them has to change, the change also ships a `doctor` repair that brings an existing
ledger in line, as the `drop` offered for a `config.yaml` that carries an `actions.vault` key does.
