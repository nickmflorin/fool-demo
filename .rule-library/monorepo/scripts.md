---
description:
  'What a new Claude Code hook is written as: a registry entry, a loader line and a hook.mts that
  exports a function the runner calls, and that a hook fails open'
paths:
  - 'tooling/*/src/**/hooks/**/hook.mts'
  - 'tooling/agents/src/hooks/*.mts'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ai.agents', 'correctness.errors']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/scripts.md -->

# Scripts

A hook's `hook.mts` is an `.mts` module that Node runs directly. Node 24, which `.nvmrc` pins,
strips types at load and transpiles nothing, so the module uses erasable syntax only: annotations,
`interface`, `type`, `import type`, `satisfies` and `as const` are fine; `enum`, `namespace`,
parameter properties and any other construct that emits code are not.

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

## A New Hook Is Four Edits

Every Claude Code hook the repository registers runs through one runner,
`tooling/agents/src/hooks/exec.mts <hook-id>`. A plugin's hook is the exception: it registers in the
plugin's own `hooks/hooks.json` and runs the plugin's own handler. A new repository hook takes these
four edits:

1. **Add a `ClaudeHooks` registry entry in `tooling/monorepo/src/config/hooks.mts`, with a
   `ClaudeHookId` member for its identifier, its `registeredIn`, its `descriptions` or `events`, its
   `guarded` flag and, where it has a mode, its `mode` variable and fallback.**
2. **Add a loader line in `tooling/agents/src/hooks/loaders.mts`, keyed by the identifier.**
3. **Add a `hooks/<name>/hook.mts` in the module whose subject the hook acts on, in whichever of
   `tooling/agents`, `tooling/docs`, `tooling/github` and `tooling/monorepo` owns that subject.** It
   exports `hook`, and the files only that hook uses sit beside it.
4. **Add a registration that runs the runner with the identifier: a command in
   `.claude/settings.json` where `registeredIn` is `settings`, or the hooks frontmatter of the agent
   where it is `agents`.**

- **A hook's spec is `tooling/<workspace>/tests/<module>/hooks/<name>/hook.test.mts`, and it calls
  `hook` directly.**

## A Hook Is a Function, and the Runner Owns the Protocol

- **`hook` has the type `Hook` from `tooling/lib/src/claude-hooks.mts`: it takes the parsed payload
  and a `HookContext`, and returns an answer or `null` for a silent pass.**
- **The runner owns stdin**, so a hook never reads the process's input.
- **The runner owns stdout**, so a hook returns its answer and never writes it.
- **The runner owns the exit code**, so a hook never calls `process.exit` or sets
  `process.exitCode`.
- **The runner owns the mode**: `context.mode` carries the value of the entry's `mode` variable or
  its fallback, and a hook never reads a `*_MODE` variable from `process.env`.
- **The runner owns the checkout**: `context.checkoutRoot` is the checkout the runner was launched
  from, and a hook that acts on a checkout acts on that one, so a worktree's hook never acts on
  another checkout. `context.cwd` is the directory the payload's relative paths resolve against.
- **The runner owns the `try`**: a hook writes none, because the runner's own `try` catches every
  throw.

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

- **The loader line imports `hook` with a literal dynamic `import()` and returns it.**
- **The runner reads `loaders.mts` before the worktree guard (its check that holds a guarded hook
  closed in a worktree, under "A Hook Fails Open" below) decides whether the hook may run, so
  `loaders.mts` imports nothing at load but the hook identifiers, by a relative path.**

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

- **A hook never throws to the harness.** A malformed payload, a missing binary, a checker that
  cannot load or a failure thrown inside a hook exits 0, silently or with a note on stderr, because
  a hook that throws exits 1, which the harness reports as a hook error on every turn while the
  check never runs.
- **Where the runner itself cannot run the hook, as when one of its modules does not load, or a
  crash escapes the runner's catch, the process exits 1.**
- **Where a run from the last commit answers a failure, the exit status is that run's.**
- **A failure that no such run answers, of a hook whose `registeredIn` is `agents`, where the
  payload's `hook_event_name` is `PreToolUse`, does not fail open: the process exits 2 and refuses
  the call.** A runner failure of such a hook ends the same way. The runner does not refuse where
  the hook has already written its answer, where the payload is missing or cannot be parsed, or
  where it cannot load the hook registry, and each of those failures fails open.
- **What a hook wants to say goes through the JSON contract on stdout, which the runner renders from
  the returned answer, and the guard against a `Stop` hook re-blocking the turn it just reopened is
  the payload's `stop_hook_active` flag.**
- **Where a hook fails with an error that half-edited code produces, the runner runs the same hook
  from the last commit's source in a child process (the fallback), and fails open only where that
  run does not answer.** Such an error is a `SyntaxError`, a `ReferenceError`, a `TypeError`, or a
  missing or unparsable module. A runner module that does not load counts too, and where the module
  is one the fallback itself needs, the hook fails open.
- **The runner fails any other error open, and to fail a hook open it writes
  `<hook> failed open: <error>` to stderr rather than throwing.** An identifier the registry does
  not hold runs nothing.
- **The runner appends every failure that it answers from the last commit, fails open on or refuses
  the call for to `.store/.data.local/hooks/failures.jsonl`, in the local store.**
- **A hook is neither failed open nor answered from the last commit in a worktree under
  `.claude/worktrees/` that cannot resolve the hook's packages from its own tree, where it is held
  closed.**
- **A guarded hook is held closed where the worktree has no `node_modules` of its own, or where the
  hook's import resolves into the fence under `.claude/worktrees/node_modules`.** A `PreToolUse`
  hook exits 2 and blocks the call, apart from the seed command
  (`node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts`) and `yarn install`, which it
  lets through; a hook at any other event exits 1, a hook error that blocks nothing. What a session
  meets in such a worktree is `docs/wiki/practices/workflow/worktree-isolation.md`.
- **A registry entry is `guarded: true` unless its hook cannot reach the fence.** A main checkout
  with no install is never held.
- **`missing-install` is the one hook the runner loads unguarded, with `guarded: false`.** Its
  module and every module it imports reach only Node's built-ins and relative paths, so its import
  can never reach the fence. The exception lapses once any module in that graph imports a package by
  name.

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

## Imports Name the File

- **An `.mts` module imports a module of its own package by a relative path carrying the full file
  name (`../../checks/hooks/check-runner/hook.mts`, never `../../checks/hooks/check-runner/hook`),
  because Node's ESM resolver adds no extension and resolves no directory index.**
- **A module another `tooling/` workspace publishes is reached by that package's name, and its
  export map supplies the extension.**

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

- **The files that run before the worktree guard (`loaders.mts`, `run-hook.mts`, the registry in
  `tooling/monorepo/src/config/hooks.mts` and the `tooling/monorepo/src/config/change-scope.mts` it
  imports, the guard itself, `tooling/agents/src/hooks/entry.mts`,
  `tooling/agents/src/hooks/run-in-process.mts`, and the fallback's
  `tooling/agents/src/hooks/fallback.mts`, `tooling/agents/src/hooks/failure-record.mts`,
  `tooling/agents/src/hooks/last-commit-source.mts`, `tooling/agents/src/hooks/last-commit-run.mts`,
  `tooling/agents/src/hooks/dispatcher.mts`, `tooling/agents/src/hooks/dispatched-hook.mts`,
  `tooling/monorepo/src/model/claude/hook-answer.mts`,
  `tooling/monorepo/src/model/claude/hook-answers.mts`,
  `tooling/monorepo/src/model/claude/hook-invocation.mts`,
  `tooling/monorepo/src/config/hook-dispatch.mts`, `tooling/github/src/worktrees/head-source.mts`,
  `tooling/monorepo/src/model/claude/hook-source-snapshot.mts` and
  `tooling/monorepo/src/config/hook-fallback.mts`) are the one exception: where one reaches another
  workspace's file, it does so by a relative path, only along an edge
  `docs/wiki/practices/monorepo/dependencies/tooling-layers.md` names, because no package resolves
  by its name in a worktree with no `node_modules`.**
- **The runner's entry point, `tooling/agents/src/hooks/exec.mts`, imports only Node's built-ins at
  load and every repository module through a dynamic `import()`.**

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

- **Each of `tooling/agents`, `tooling/docs`, `tooling/github` and `tooling/monorepo` carries a
  `tsconfig.json` extending `@tooling/tsconfig/tsconfig.tooling.json` that includes every `.mts`
  file** (`**/*.mts`), so the workspace's own `typecheck` covers its hooks and its specs, and
  nothing under `.claude/` carries TypeScript to check.
