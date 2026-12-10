<!-- Rule-sync: 254f681e9982 -->

# Scripts

This page sets what a new Claude Code hook is written as: a registry entry, a loader line and a
`hook.mts` that exports a function the runner calls, and that a hook fails open.

<!-- Parity: keep in sync with .rule-library/monorepo/scripts.md and
.github/instructions/monorepo/scripts.instructions.md -->

## Content

A hook's `hook.mts` is an `.mts` module that Node runs directly. The convention exists because the
alternative, `.mjs` with JSDoc types, checks nothing: `checkJs` over a legacy corpus reports defects
nobody is going to fix, so it stays off, and a `.mjs` file is a file the compiler never reads. An
`.mts` file is read by `tsc` in CI and by the editor as it is written, at no cost at runtime,
because Node 24 (which `.nvmrc` pins) strips types at load and transpiles nothing.

Node's type stripping is also the constraint. It handles erasable syntax only (annotations,
`interface`, `type`, `import type`, `satisfies`, `as const`) and refuses anything that emits code:
`enum`, `namespace`, parameter properties. A module that uses one fails at load with
`ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` rather than being transpiled around, which is the trade the
convention makes: no build step, no loader flag, and a smaller TypeScript.

```typescript
// Correct: the `as const` object is plain JavaScript once its types are stripped, so plain `node`
// runs the file with no build step and no loader flag.
export const Trigger = { AfterEdit: 'after-edit' } as const;

export type Trigger = (typeof Trigger)[keyof typeof Trigger];

// Disallowed: an enum emits a runtime object, so Node refuses the file with
// ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX rather than stripping it.
export enum Trigger {
  AfterEdit = 'after-edit',
}
```

### What Belongs Here

This page sets how a new hook is registered and written, how its module imports its neighbors, what
typechecks it, and why it fails open.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a tooling workspace's modules and entry points are laid out**:
  [Tooling Modules](./structure/packages/tooling/modules.md)
- **What each root script does**: [Root Script Glossary](../../reference/scripts/index.md)
- **What a hook checks and how it is registered**:
  [Hooks](../../reference/ai/settings/hooks/index.md)

## A New Hook Is Four Edits

Every Claude Code hook the repository registers runs through one runner,
`tooling/agents/src/hooks/exec.mts <hook-id>`. A plugin's hook is the exception: it registers in the
plugin's own `hooks/hooks.json` and runs the plugin's own handler, so turning the plugin off turns
the hook off with it, as [Plugins](../ai/plugins.md) argues. A new repository hook adds four things:

1. **A `ClaudeHooks` registry entry** in `tooling/monorepo/src/config/hooks.mts`, with a
   `ClaudeHookId` member for its identifier, its `registeredIn`, its `descriptions` or `events`, its
   `guarded` flag and, where it has a mode, its `mode` variable and fallback.
2. **A loader line** in `tooling/agents/src/hooks/loaders.mts`, keyed by the identifier.
3. **A `hooks/<name>/hook.mts`** in the module whose subject the hook acts on, in whichever of
   `tooling/agents`, `tooling/docs`, `tooling/github` and `tooling/monorepo` owns that subject. It
   exports `hook`, and the files only that hook uses sit beside it.
4. **A registration** that runs the runner with the identifier: a command in `.claude/settings.json`
   where `registeredIn` is `settings`, or the hooks frontmatter of the agent where it is `agents`.

The hook has no entry point of its own, because the runner loads it by identifier. Its spec is
`tooling/<workspace>/tests/<module>/hooks/<name>/hook.test.mts` and calls `hook` directly, so the
suite exercises the decision without a process, a stream or an exit code.

## A Hook Is a Function, and the Runner Owns the Protocol

`hook` has the type `Hook` from `tooling/lib/src/claude-hooks.mts`: it takes the parsed payload and
a `HookContext`, and returns an answer or `null` for a silent pass. Everything else runs in the
runner, which reads stdin once, builds the context from the registry entry, applies the worktree
guard, renders the answer to stdout and chooses the exit code. One implementation of the protocol
means a fix to it reaches every hook, and a hook's spec covers its decision alone.

The context carries what a hook would otherwise compute for itself. `context.mode` is the value of
the entry's `mode` variable, or its fallback where the variable is unset, so a hook never reads a
`*_MODE` variable from `process.env`. `context.checkoutRoot` is the checkout the runner was launched
from. A hook that acts on a checkout acts on that one, because a checkout without its own
`node_modules` resolves packages through another checkout's, and a hook that located its checkout
from a module it resolved would act on the wrong one. `context.cwd` is the directory the payload's
relative paths resolve against.

```typescript
// tooling/agents/src/guards/hooks/transcript-guard/hook.mts, invented for the example.
// Correct: a function from the payload and the context to an answer, with nothing else to own.
import type { Hook } from '@tooling/lib/claude-hooks';

import { stringField } from '@tooling/lib/claude-hooks';

export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const error = stringField(payload, 'error');
  return error === undefined
    ? null
    : { additionalContext: `transcript-guard: ${error}`, hookEventName: 'PostToolUseFailure' };
};

// Disallowed: the hook speaks the protocol itself, so it reads a stream the runner already
// consumed, reads a mode the runner resolved, catches for itself and decides the exit code.
export const hook = async (): Promise<void> => {
  try {
    const payload = JSON.parse(await readStdin(process.stdin));
    if (process.env.TRANSCRIPT_GUARD_MODE !== 'off') {
      process.stdout.write(`transcript-guard: ${payload.error}`);
    }
  } catch {
    process.exit(0);
  }
};
```

## The Loader Is a Literal Dynamic Import

The loader line imports `hook` with a literal dynamic `import()` and returns it. The runner reads
`loaders.mts` before the worktree guard has decided whether the hook may run, so the file imports
nothing at load but the hook identifiers, by a relative path. A static import would link when the
file loads, which is before the guard, and a hook module that needs a package the worktree lacks
would throw a `SyntaxError` the guard never gets to turn into a hold.

```typescript
// tooling/agents/src/hooks/loaders.mts
// Correct: the import resolves only once the guard has let the hook through.
[ClaudeHookId.TranscriptGuard]: () =>
  import('../guards/hooks/transcript-guard/hook.mts').then(({ hook }) => hook),

// Disallowed: a static import links when loaders.mts loads, before the guard runs, so a worktree
// missing a package the hook needs fails with a SyntaxError instead of being held closed.
import { hook as transcriptGuard } from '../guards/hooks/transcript-guard/hook.mts';
```

## A Hook Fails Open

A hook never throws to the harness. A malformed payload, a missing binary, a checker that cannot
load or a failure thrown inside a hook exits 0, silently or with a note on stderr, because a hook
that throws exits 1, which the harness reports as a hook error on every turn while the check the
hook exists for never runs. Where the runner itself cannot run the hook, as when one of its modules
does not load, or a crash escapes the runner's catch, the process exits 1 instead, and where a run
from [the last commit](#a-failed-hook-runs-from-the-last-commit) answers a failure, the exit status
is that run's. [An unanswered failure of an agent's hook](#a-failed-agent-hook-refuses-the-call) is
the exception to failing open, because it refuses the call.

What a hook wants to say goes through the JSON contract on stdout, which the runner renders from the
returned answer, and the guard against a `Stop` hook re-blocking the turn it just reopened is the
payload's `stop_hook_active` flag. The runner owns the `try` that keeps a failure from reaching the
harness, and an identifier the registry does not hold runs nothing. A hook is neither failed open
nor answered from the last commit in a worktree under `.claude/worktrees/` that cannot resolve the
hook's packages from its own tree, where it is held closed.

The case the hold exists for is ordinary: a fresh worktree before its install. A worktree with no
`node_modules` of its own resolves the hook's packages into the fence under
`.claude/worktrees/node_modules`, whose stand-ins fail, and a named import from a stand-in fails
while the module graph is linked, with a `SyntaxError` that does not name the fence. A hook that
caught that for itself would fail open, and every guard would be off for the session in the checkout
least likely to be in order. So the runner holds a `guarded` hook closed instead, wherever a
worktree under `.claude/worktrees/` has no `node_modules`, or the hook's import resolves into the
fence:

| The event    | Exit | Effect                                                                       |
| ------------ | ---- | ---------------------------------------------------------------------------- |
| `PreToolUse` | 2    | The call is blocked, and the reason names the seed command                   |
| `PreToolUse` | 0    | The call is the seed command or `yarn install`, which repairs the worktree   |
| Any other    | 1    | A hook error the harness shows; exit 2 would hold `Stop` or discard a prompt |

What a session meets in such a worktree is
[Stay in Your Own Checkout](../workflow/worktree-isolation.md). A main checkout with no install is
never held, because holding it would block the `yarn install` that repairs it.

A registry entry is `guarded: true` unless its hook cannot reach the fence, and the hook that cannot
is a rare one. An entry that opts out of the guard while its hook imports a package by name loses
the hold, and the failure is silent: the import fails in a worktree that reaches the fence, the
runner fails open, and the guard is off for the session.

```typescript
// tooling/monorepo/src/config/hooks.mts, an entry invented for the example.
// Correct: the hook imports packages by name, so the runner holds it closed in a worktree that
// cannot resolve them.
{
  descriptions: { PostToolUseFailure: 'A failed command whose error text names the transcript' },
  guarded: true,
  id: ClaudeHookId.TranscriptGuard,
  mode: { fallback: 'warn', variable: 'TRANSCRIPT_GUARD_MODE' },
  registeredIn: 'settings',
},

// Disallowed: the entry opts out of the guard although the hook imports a package by name, so in a
// worktree that reaches the fence the import fails with a SyntaxError, the runner fails open, and
// the guard is silently off for the session.
{
  descriptions: { PostToolUseFailure: 'A failed command whose error text names the transcript' },
  guarded: false,
  id: ClaudeHookId.TranscriptGuard,
  mode: { fallback: 'warn', variable: 'TRANSCRIPT_GUARD_MODE' },
  registeredIn: 'settings',
},
```

The asymmetry between a wrong checker and a crashing hook is deliberate. A checker that is wrong
costs one missed finding, which CI catches; a hook that crashes costs a hook error notice on every
turn for the rest of the session, and only exit code 2 is read as a decision to block, so the crash
buys the noise without the check. Every hook that `.claude/settings.json` registers makes the same
trade, and the worst case of each is written in its header so a reader knows what silence can mean.

### A Failed Hook Runs From the Last Commit

Some failed hooks are answered from the last commit before they are failed open. A hook's modules,
and the runner's own, are source in the checkout they guard, so an edit left half done can stop a
hook from loading or running. Failing open for as long as that lasts would leave the check off while
the tooling is being edited. Where a hook fails with an error that half-edited code produces, the
runner therefore runs the same hook from the last commit's source in a child process, which is the
fallback. Such an error is a `SyntaxError`, a `ReferenceError`, a `TypeError`, or a missing or
unparsable module.

What happens to a failed hook depends on the error and on whether the run from the last commit
answers. A hook that is not answered fails open, unless it is one that
[refuses the call](#a-failed-agent-hook-refuses-the-call). The exit status of a hook that fails open
depends on where the failure arose: 0 for a failure inside the hook, and 1 for a runner that cannot
run the hook or a crash that escapes the runner's catch. The table gives the outcomes of a hook that
does not refuse the call:

| The error             | The last commit's run | The outcome         | Exit, hook failure | Exit, runner failure or crash | What stderr says                                                                        |
| --------------------- | --------------------- | ------------------- | ------------------ | ----------------------------- | --------------------------------------------------------------------------------------- |
| From half-edited code | Answers               | Its answer stands   | That run's         | That run's                    | `<hook> ran from the last commit: <error>`                                              |
| From half-edited code | Does not answer       | The hook fails open | 0                  | 1                             | `<hook> failed open: <error>`, then `<hook> did not run from the last commit: <reason>` |
| Any other             | Is not started        | The hook fails open | 0                  | 1                             | `<hook> failed open: <error>`                                                           |

The runner treats a failure to load one of its own modules the same way, except that no run from the
last commit starts where the module is one the fallback itself needs. The runner appends every
failure that it answers from the last commit, fails open on or refuses the call for to
`.store/.data.local/hooks/failures.jsonl`, in the local store, so the failures can be counted after
the code is whole again. An answered failure still shows on stderr:

```text
check-runner ran from the last commit: SyntaxError: Unexpected end of input
```

### A Failed Agent Hook Refuses the Call

An agent definition registers a hook to confine what its agent may do, such as holding a review
agent to reads, so letting a call through unchecked would drop the confinement for that call. Where
the run from the last commit does not answer a failure of a hook whose registry entry has
`registeredIn` set to `agents`, and the payload's `hook_event_name` is `PreToolUse`, an event at
which exit 2 blocks the call, the runner therefore exits 2 and refuses the call. A runner failure of
such a hook ends the same way.

The runner does not refuse in any of these cases, and each failure fails open:

- **An answered hook**: the hook had already written its answer, which Claude Code would discard on
  exit 2
- **An unreadable payload**: the payload is missing or cannot be parsed, so the runner cannot tell
  which event the hook runs at
- **An unloadable registry**: the runner cannot load the hook registry, so it cannot tell whether an
  agent definition registers the hook

### The Install Notice Is the One Hook the Runner Loads Unguarded

`missing-install` is registered with `guarded: false`. A hold protects a session from a hook that
would run another checkout's packages or none at all, and this hook can do neither: its module and
every module it imports reach only Node's built-ins and relative paths, so no import of it reaches
the fence, and in a worktree with no `node_modules` it loads and runs from its own tree.

The one place a hold would change anything is that unseeded worktree, and there it would cost the
hook its purpose. The hook runs at `PostToolUseFailure`, where a hold exits 1, so the notice telling
the session that a failed command needs an install would become a one-line hook error in the
transcript rather than context handed to the session. The `PreToolUse` holds already block every
Bash call there but the seed command and `yarn install`, so the notice can reach only a repair
command that failed, which is the one failure it was written about. Guarding it would buy no
protection and lose that notice.

The exception holds only while the import graph does. Once the hook's module, or any module it
imports, takes a package by name, its import can reach the fence like any other, and its registry
entry becomes `guarded: true`. The seeding script and the settings validator are registered
unguarded too, but they run by their own path and never through the runner.

## Imports Name the File

An `.mts` module imports a module of its own package by a relative path carrying the full file name
(`../../checks/hooks/check-runner/hook.mts`, never `../../checks/hooks/check-runner/hook`), because
Node's ESM resolver adds no extension and resolves no directory index. A module another `tooling/`
workspace publishes is reached by that package's name, and its export map supplies the extension.

```typescript
// In a hook.mts, which runs after the guard.
// Correct: a module of the same package by its full file name, and another tooling package by its
// name.
import { checkoutRoots } from '../../checks/roots.mts';
import { gitOrNull } from '@tooling/github/git';

// Disallowed: nothing adds the extension, so Node reports ERR_MODULE_NOT_FOUND.
import { checkoutRoots } from '../../checks/roots';

// Disallowed: a path into another package names its src/, which
// docs/wiki/practices/monorepo/structure/layout.md rules out.
import { gitOrNull } from '../../../../github/src/git/runner.mts';
```

The export-map form works because Node resolves the workspace symlink under `node_modules/` to its
real path before deciding whether to strip types, and the real path is under `tooling/`, where
stripping is allowed. A dependency installed from the registry gets no such treatment, which is why
the convention reaches only the repository's own modules.

The files that run before the worktree guard are the one exception to reaching another package by
its name. No package resolves by its name in a worktree with no `node_modules`, so where one of
these files reaches another workspace's file, it does so by a relative path, only along an edge
[Tooling Layers](./dependencies/tooling-layers.md) names. They fall into three groups:

- **The guard's own path**: `loaders.mts`, `run-hook.mts`, the registry in
  `tooling/monorepo/src/config/hooks.mts`, the `tooling/monorepo/src/config/change-scope.mts` it
  imports, and the guard itself
- **The modules that run a hook for the entry point**: `tooling/agents/src/hooks/entry.mts` and
  `tooling/agents/src/hooks/run-in-process.mts`
- **The fallback**: `tooling/agents/src/hooks/fallback.mts`,
  `tooling/agents/src/hooks/failure-record.mts`, `tooling/agents/src/hooks/last-commit-source.mts`,
  `tooling/agents/src/hooks/last-commit-run.mts`, `tooling/agents/src/hooks/dispatcher.mts`,
  `tooling/agents/src/hooks/dispatched-hook.mts`,
  `tooling/monorepo/src/model/claude/hook-answer.mts`,
  `tooling/monorepo/src/model/claude/hook-answers.mts`,
  `tooling/monorepo/src/model/claude/hook-invocation.mts`,
  `tooling/monorepo/src/config/hook-dispatch.mts`, `tooling/github/src/worktrees/head-source.mts`,
  `tooling/monorepo/src/model/claude/hook-source-snapshot.mts` and
  `tooling/monorepo/src/config/hook-fallback.mts`

The runner's entry point, `tooling/agents/src/hooks/exec.mts`, imports only Node's built-ins at load
and every repository module through a dynamic `import()`. A static import links before the entry
point runs, so a half-edited module would end the process with nothing to catch it, where a dynamic
one throws inside the entry point's `try`, which is what lets the runner answer from the last
commit.

```typescript
// tooling/agents/src/hooks/exec.mts
// Correct: the module loads while the entry point runs, so its `try` catches a module that does not
// load.
const { runHookEntry } = await import('./entry.mts');

// Disallowed: a static import links before the entry point runs, so a half-edited module ends the
// process with nothing to catch it.
import { runHookEntry } from './entry.mts';
```

## Every `.mts` Surface Is Typechecked

A `.mts` file nothing typechecks is an `.mjs` file with annotations. Each of `tooling/agents`,
`tooling/docs`, `tooling/github` and `tooling/monorepo` carries a `tsconfig.json` extending
`@tooling/tsconfig/tsconfig.tooling.json` that includes `**/*.mts`, so the workspace's own
`typecheck` covers its hooks and its specs, and a new `hook.mts` is in a project the moment it
exists. Nothing under `.claude/` carries TypeScript to check, and a hook outside every workspace
would need a project of its own and a root script to run it, and a project and script nobody added
would report nothing about it.
