<!-- Generated from .rule-library/monorepo/scripts.md by `yarn rules:build` — edit the library file, never this one. Rule body: 254f681e9982 -->

# Scripts

A hook's `hook.mts` is an `.mts` module that Node runs directly. Node 24, which `.nvmrc` pins,
strips types at load and transpiles nothing, so the module uses erasable syntax only: annotations,
`interface`, `type`, `import type`, `satisfies` and `as const` are fine; `enum`, `namespace`,
parameter properties and any other construct that emits code are not.

## A New Hook Is Four Edits
- **Add a `ClaudeHooks` registry entry in `tooling/monorepo/src/config/hooks.mts`, with a `ClaudeHookId` member for its identifier, its `registeredIn`, its `descriptions` or `events`, its `guarded` flag and, where it has a mode, its `mode` variable and fallback.**
- **Add a loader line in `tooling/agents/src/hooks/loaders.mts`, keyed by the identifier.**
- **Add a `hooks/<name>/hook.mts` in the module whose subject the hook acts on, in whichever of `tooling/agents`, `tooling/docs`, `tooling/github` and `tooling/monorepo` owns that subject.**
- **Add a registration that runs the runner with the identifier: a command in `.claude/settings.json` where `registeredIn` is `settings`, or the hooks frontmatter of the agent where it is `agents`.**
- **A hook's spec is `tooling/<workspace>/tests/<module>/hooks/<name>/hook.test.mts`, and it calls `hook` directly.**

## A Hook Is a Function, and the Runner Owns the Protocol
- **`hook` has the type `Hook` from `tooling/lib/src/claude-hooks.mts`: it takes the parsed payload and a `HookContext`, and returns an answer or `null` for a silent pass.**
- **The runner owns stdin**, so a hook never reads the process's input.
- **The runner owns stdout**, so a hook returns its answer and never writes it.
- **The runner owns the exit code**, so a hook never calls `process.exit` or sets `process.exitCode`.
- **The runner owns the mode**: `context.mode` carries the value of the entry's `mode` variable or its fallback, and a hook never reads a `*_MODE` variable from `process.env`.
- **The runner owns the checkout**: `context.checkoutRoot` is the checkout the runner was launched from, and a hook that acts on a checkout acts on that one, so a worktree's hook never acts on another checkout.
- **The runner owns the `try`**: a hook writes none, because the runner's own `try` catches every throw.

## The Loader Is a Literal Dynamic Import
- **The loader line imports `hook` with a literal dynamic `import()` and returns it.**
- **The runner reads `loaders.mts` before the worktree guard (its check that holds a guarded hook closed in a worktree, under "A Hook Fails Open" below) decides whether the hook may run, so `loaders.mts` imports nothing at load but the hook identifiers, by a relative path.**

## A Hook Fails Open
- **A hook never throws to the harness.**
- **Where the runner itself cannot run the hook, as when one of its modules does not load, or a crash escapes the runner's catch, the process exits 1.**
- **Where a run from the last commit answers a failure, the exit status is that run's.**
- **A failure that no such run answers, of a hook whose `registeredIn` is `agents`, where the payload's `hook_event_name` is `PreToolUse`, does not fail open: the process exits 2 and refuses the call.**
- **What a hook wants to say goes through the JSON contract on stdout, which the runner renders from the returned answer, and the guard against a `Stop` hook re-blocking the turn it just reopened is the payload's `stop_hook_active` flag.**
- **Where a hook fails with an error that half-edited code produces, the runner runs the same hook from the last commit's source in a child process (the fallback), and fails open only where that run does not answer.**
- **The runner fails any other error open, and to fail a hook open it writes `<hook> failed open: <error>` to stderr rather than throwing.**
- **The runner appends every failure that it answers from the last commit, fails open on or refuses the call for to `.store/.data.local/hooks/failures.jsonl`, in the local store.**
- **A hook is neither failed open nor answered from the last commit in a worktree under `.claude/worktrees/` that cannot resolve the hook's packages from its own tree, where it is held closed.**
- **A guarded hook is held closed where the worktree has no `node_modules` of its own, or where the hook's import resolves into the fence under `.claude/worktrees/node_modules`.**
- **A registry entry is `guarded: true` unless its hook cannot reach the fence.**
- **`missing-install` is the one hook the runner loads unguarded, with `guarded: false`.**

## Imports Name the File
- **An `.mts` module imports a module of its own package by a relative path carrying the full file name (`../../checks/hooks/check-runner/hook.mts`, never `../../checks/hooks/check-runner/hook`), because Node's ESM resolver adds no extension and resolves no directory index.**
- **A module another `tooling/` workspace publishes is reached by that package's name, and its export map supplies the extension.**
- **The files that run before the worktree guard (`loaders.mts`, `run-hook.mts`, the registry in `tooling/monorepo/src/config/hooks.mts` and the `tooling/monorepo/src/config/change-scope.mts` it imports, the guard itself, `tooling/agents/src/hooks/entry.mts`, `tooling/agents/src/hooks/run-in-process.mts`, and the fallback's `tooling/agents/src/hooks/fallback.mts`, `tooling/agents/src/hooks/failure-record.mts`, `tooling/agents/src/hooks/last-commit-source.mts`, `tooling/agents/src/hooks/last-commit-run.mts`, `tooling/agents/src/hooks/dispatcher.mts`, `tooling/agents/src/hooks/dispatched-hook.mts`, `tooling/monorepo/src/model/claude/hook-answer.mts`, `tooling/monorepo/src/model/claude/hook-answers.mts`, `tooling/monorepo/src/model/claude/hook-invocation.mts`, `tooling/monorepo/src/config/hook-dispatch.mts`, `tooling/github/src/worktrees/head-source.mts`, `tooling/monorepo/src/model/claude/hook-source-snapshot.mts` and `tooling/monorepo/src/config/hook-fallback.mts`) are the one exception: where one reaches another workspace's file, it does so by a relative path, only along an edge `docs/wiki/practices/monorepo/dependencies/tooling-layers.md` names, because no package resolves by its name in a worktree with no `node_modules`.**
- **The runner's entry point, `tooling/agents/src/hooks/exec.mts`, imports only Node's built-ins at load and every repository module through a dynamic `import()`.**

## Every `.mts` Surface Is Typechecked
- **Each of `tooling/agents`, `tooling/docs`, `tooling/github` and `tooling/monorepo` carries a `tsconfig.json` extending `@tooling/tsconfig/tsconfig.tooling.json` that includes every `.mts` file** (`**/*.mts`), so the workspace's own `typecheck` covers its hooks and its specs, and nothing under `.claude/` carries TypeScript to check.

Full rule: .rule-library/monorepo/scripts.md
