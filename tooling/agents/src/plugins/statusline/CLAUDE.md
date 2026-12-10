# statusline Plugin

A folder of the `@tooling/agents` workspace, not a workspace of its own. Node runs the `.mts`
sources directly by stripping their types, so there is no build step, and the plugin needs the
repository installed: its parts fail with a module-not-found error until `yarn install` has run.

What the plugin does and how each part works is the reference module,
`docs/wiki/reference/ai/plugins/statusline/index.md`.

## Two Copies Run in a Worktree

The plugin's parts resolve against different checkouts, so an edit made in a worktree reaches one
part at once and the others only once the main checkout carries it:

| Part                  | Registered by                    | Runs the copy in           |
| --------------------- | -------------------------------- | -------------------------- |
| The renderer          | The committed `statusLine` entry | The session's own checkout |
| The activity hooks    | The plugin's `hooks/hooks.json`  | The main checkout          |
| The VS Code panel mod | The plugin's `hooks/hooks.json`  | The main checkout          |

The `statusLine` command resolves `git rev-parse --show-toplevel` before it runs `bin/statusline`,
while the `larder` marketplace, registered as `./tooling/agents`, resolves against the main
checkout. A worktree's copy of the hooks and the mod runs only under a session started with the
plugin directory:

```bash
claude --plugin-dir tooling/agents/src/plugins/statusline
```

## The Two Boundaries

Code specific to this plugin stays in this folder, and code general to a domain goes to that
domain's workspace. Nothing outside this folder imports from it except its specs under
`tooling/agents/tests/plugins/statusline/`, and it never imports another plugin.
`docs/wiki/practices/ai/plugins.md` argues both, and `larder/no-external-plugin-folder-imports`
enforces the second.

## The Mod Module Imports No Node API

`hooks/register.mts` is a mod module, which runs without Node's APIs and reaches the session only
through the engine it is handed. It imports `lib/toggles.mts` and `lib/indicators/readings.mts`, so
those two files import nothing from Node or npm, and nothing they import may either. A reading that
needs the file system or a child process sits in another file under `lib/` and calls them:

```text
Correct: the reading parses text it is handed, and the file that opens the file imports it.
  lib/indicators/readings.mts            parseDecisionCounts(text), no imports
  lib/indicators/pending-decisions.mts   imports node:fs and readings.mts

Disallowed: the reading opens the file itself, so loading it in the mod module fails.
  lib/indicators/readings.mts            imports node:fs to read the decisions file
```

## The Mod's Engine Types Are Declared by Hand

`hooks/register.mts` imports its types from `claude-code`, a module Claude Code writes beside a mod
only after it has loaded it, so the module does not exist on a fresh checkout or in CI.
`../claude-code.d.ts`, shared by the mod modules of the plugins beside this one, stands in for it as
a hand-written ambient declaration of only the slice of the engine's API those mods call, so it is a
copy that can drift from the real engine. The workspace's `tsconfig.json` includes the declaration,
so the workspace typecheck and the type-aware linter check the module, and
`tests/plugins/statusline/hooks/register.test.mts` imports and runs it. `hooks/tsconfig.json` is the
mod's own non-emitting config, which includes the module and the declaration and is the nearest
config the type-aware linter finds for the module.

`claude plugin validate` checks the mod against the real engine. A change to the engine calls the
mod makes adds to the declaration in the same commit.

## The Entry Points Resolve the Process

`bin/statusline` and `hooks/exec.mts` are the plugin's two entry points under Node, and they alone
read the process environment, the clock, standard input and the state directory. The hook's logic
sits in `lib/activity-hook.mts`, which `hooks/exec.mts` calls with what it read. Every file under
`lib/` takes these as parameters, so a spec hands it a fixture directory and a fixed clock:

```text
Correct: the entry point resolves the state directory and passes it to the row.
  bin/statusline              new Statusline({ clock: Date.now, temporaryDirectory })
  lib/rows/activity-row.mts   new ActivityRecord({ sessionId, temporaryDirectory })

Disallowed: the row resolves the state directory itself, so no spec can redirect it.
  lib/rows/activity-row.mts   path.join(dataDirectory, 'statusline', `claude-activity-${sessionId}`)
```

## The Decisions File's Path Is Declared Once in Code and Written Under One Rule

The decisions file sits at `.store/.data.local/statusline/decisions/<session id>.json`. The code
declares its relative location once, as `StoreDataDirectory`, `DecisionsDirectory` and
`decisionsFileOf` in `lib/indicators/readings.mts`, and two readers build the path from them:

- **`lib/indicators/pending-decisions.mts`**: reads it for the renderer, from the data directory
  `bin/statusline` passes in and the session id in the status line's input
- **`hooks/register.mts`**: reads it for the panel, from the checkout's root and the engine's
  session id

Any session writes the file under the `workflow/pending-decisions` rule, and the `ask-me` flow keeps
it current by following that rule. A rule is markdown and cannot import code, so the rule carries
the path as text. The session writes the file from the shell, named for the `CLAUDE_CODE_SESSION_ID`
environment variable, which the Claude Code documentation does not document. A change to the path or
to the file's shape changes the two declarations in code and the rule in the same commit. Where the
undocumented variable stops matching the session id the readers use, the decisions indicator reads
zero and reports no error.

## Running the Suite

The specs mirror this folder under `tooling/agents/tests/plugins/statusline/` and run in the
workspace's suite, at its coverage thresholds. Narrow a run to the plugin with a path filter:

```bash
yarn workspace @tooling/agents test -- tests/plugins/statusline
```

`tests/plugins/statusline/docs.test.mts` holds the row-name table on the reference page to
`StatuslineRows` in `lib/toggles.mts`, so a row added there is added to the page in the same change.

<!-- illustrative-paths: .store/.data.local/statusline/decisions -->
