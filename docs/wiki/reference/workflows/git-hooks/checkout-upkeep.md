# Git Hooks: Keeping a Checkout Current

This page describes what the git hooks keep current in a checkout beside the checks they run: the
compiled libraries' `dist/`, the dependency tree after a pull or a branch switch, and the gitignored
artifacts a new worktree is seeded with. What runs at each git boundary is [Git Hooks](index.md).

## The Compiled Libraries' `dist/`

No workspace is compiled today, so the checks below find no library to refuse; they apply to a
package whose manifest declares the compiled delivery model. Neither hook compiles a library. The
compiled packages resolve through their `exports` into `dist/`, which is gitignored, and the
type-aware lint, the typecheck and the suites all read their types from there. The runner therefore
runs `yarn libs:check` before each of them: before `eslint-typed` when a staged file is TypeScript,
through `libs:check --files` over those files, and before `typecheck` and `test` over the workspaces
they fan out to, so an unbuilt library nothing in the change reads cannot refuse it.

The check refuses the commit or the push when a compiled library one of those workspaces depends on
has a `dist/` that holds no file, was compiled from sources other than the ones its `src/` holds
now, or still holds a compiled module, declaration or source map of a source that no longer exists,
and names `yarn libs:compile:fast` as the fix. A refused `eslint-typed` is not run, since against a
stale `dist/` it reports the libraries' types as `any`. The developer or agent that ran the commit
builds the libraries and runs it again.

```bash
# The refusal a hook prints when a library's dist is out of step with its sources.
yarn libs:check
# ❌ These packages have a dist that is out of step with their sources:
#   <library>
# Run `yarn libs:compile:fast`, which compiles them in dependency order, then run `yarn libs:check`
# again.
```

### The Source Stamp

The comparison is by content. After each compile that succeeds, `yarn libs:compile` and
`yarn libs:compile:fast` write a source stamp, `dist/.sources.json`, which holds the time of the
stamp, a SHA-256 for each TypeScript and JSON file under `src/` as those files stood when the
compile started, and a SHA-256 for each live build-info file as the compile left it. A live
build-info file is one in `dist/` named for an emit config the library still declares. A `dist/`
restored from CI's cache or seeded into a new worktree carries its stamp, so the check reports
nothing while the stamp matches the sources and the build-info files.

The check also reads a library as stale in any of these cases:

- **No stamp**: `dist/.sources.json` is missing, is not JSON or does not match the stamp's shape,
  while any other failure to read it is raised as an error
- **No live build info**: `dist/` holds no live build-info file
- **A changed build info**: the live build-info files or their contents differ from the stamped ones

A library's own compile script, such as `yarn workspace <library> compile`, writes no stamp. A
library built only that way, or rebuilt that way over a stamped `dist/`, therefore reads as stale
until `yarn libs:compile:fast` runs. The typecheck and the suites run with uncommitted work hidden,
so a `dist/` built from uncommitted library edits reads as stale there: commit or stash them, build,
and run it again.

The command `tsc -b` never removes the output of a source that was deleted or moved, and a leftover
`types.js` wins module resolution over a new `types/` folder. A compiled module, declaration or
source map under `dist/cjs/` or `dist/esm/` that no source in `src/` emits therefore makes its
library read as stale, even where the build-info files match the sources. The next
`yarn libs:compile` or `yarn libs:compile:fast` run that covers the library removes those files and
its build-info, so the library is rebuilt in full. A library's own `compile` or `compile:fast`
script removes neither. A file under those directories that is byte for byte the file at the same
path in `src/`, such as a hand-listed declaration the compile script copies, is kept and never reads
as stale.

### The Post-Checkout Compile

`.husky/post-checkout` is the one hook that compiles. It gates nothing, and a branch switch is what
leaves a `dist/` built from another branch's sources, which a suite or a typecheck run outside the
hooks reads with no `libs:check` in front of it. On a branch checkout that moves `HEAD` to another
commit, it runs `yarn libs:compile:fast`, which compiles only the libraries the same comparison
finds stale. It skips the checkout `git worktree add` performs, and a failed compile is reported
without failing the checkout.

The compile follows an install where `yarn.lock` differs from the previous HEAD's, because the
branch switched to can add a workspace or a dependency that the compile cannot resolve from the old
`node_modules`. A failed install skips the compile, so that no compile error buries the install's
report, and the hook names `yarn libs:compile:fast` to run after a successful install. A checkout
that [installs nothing](#a-pull-or-branch-switch-that-moves-yarnlock-installs) still compiles.

### A Suite Run Outside the Hooks

A suite run outside the hooks, in any checkout, reaches a current `dist/` through `test:with-libs`,
which every workspace that consumes a compiled library declares. It runs `libs:compile:fast` scoped
to that workspace, then the workspace's `test`. The bare `test` and `test:cov` stay free of setup,
because the root `test` and `test:cov` fan-outs run `libs:check` first.

## A Pull or Branch Switch That Moves `yarn.lock` Installs

Every Claude Code hook resolves the tooling packages by name through `node_modules`, and a hook
fails open. A pull or a branch switch that renames, adds or removes a workspace therefore leaves
each hook whose package moved unable to load, with nothing reporting it, until someone runs
`yarn install`.

The git hooks in the table below close that window. Each sources `.husky/lockfile-install.sh`, which
compares `yarn.lock` at the commit the operation started from with `HEAD` and runs `yarn install`
where the two differ:

| Hook                   | Installs after                                               | Compares `yarn.lock` from |
| ---------------------- | ------------------------------------------------------------ | ------------------------- |
| `.husky/post-merge`    | A merge or a pull                                            | `ORIG_HEAD`               |
| `.husky/post-rewrite`  | A rebase, which `git pull --rebase` fires                    | `ORIG_HEAD`               |
| `.husky/post-commit`   | A merge commit, concluded with `git commit`                  | `HEAD^1`                  |
| `.husky/post-checkout` | A checkout that moves `HEAD` onto a branch or to a successor | The previous HEAD         |

A successor is a commit that lacks no change of the previous HEAD's, as `git cherry` compares them,
such as a descendant of it. A rebase that replays commits also runs `post-checkout`, for its first
checkout of the new base, which leaves `HEAD` detached on a commit that is no successor, so
`post-rewrite` installs once the rebase ends. A rebase with nothing to replay, such as a
fast-forward or one whose commits the base already holds, runs no `post-rewrite`, and its checkout
moves to a successor, so `post-checkout` installs it. A detached checkout onto a commit that is no
successor, such as one between diverged commits, installs nothing, and `post-checkout` reports a
`yarn.lock` that differs across it and names `yarn install`.

`post-rewrite` acts only on a rebase; an amend moves nothing the developer pulled. `post-commit`
covers a merge concluded after a conflict or `git merge --no-commit`, which runs no `post-merge`.
The operation has already happened by the time any of them runs, so a missing `yarn` or a failed
install is reported and never fails it.

## A New Worktree Is Seeded From the Primary

A new git worktree is seeded from the primary by
`tooling/github/src/worktrees/scripts/setup-worktree/exec.mts`, which three callers run:

1. **`.husky/post-checkout`**: runs it on the checkout `git worktree add` performs
2. **The Claude Code hooks**: run it with `--hook` for a worktree Claude Code creates
3. **The root `postinstall`**: runs it again, for a worktree created some other way

### The Post-Checkout Hook

The `.husky/post-checkout` hook recognizes the checkout `git worktree add` performs by the all-zero
previous HEAD git passes only then. `core.hooksPath` is the relative `.husky/_`, so the hook that
runs is the copy in the checkout that ran `git worktree add`, which can sit behind a move of the
script. The hook therefore finds the script by name among the new worktree's tracked files. Where it
finds none, or no `node`, it prints that the worktree was neither seeded nor installed and names
`yarn install`, rather than skipping in silence.

### Worktrees Claude Code Creates

A worktree Claude Code creates never reaches the post-checkout hook, because Claude Code populates
it with a `reset` rather than a checkout. The Claude Code hooks therefore run the script with
`--hook` at `SessionStart`, after `EnterWorktree` and at `SubagentStart`, seeding the worktree the
payload's `cwd` names before it is used; [Hooks](../../ai/settings/hooks/index.md) lists the three
registrations.

Claude Code does not document which checkout a `SubagentStart` payload's `cwd` names for a subagent
isolated in a worktree, so where the `cwd` needs no seed the script also seeds
`.claude/worktrees/agent-<agent_id>`, the name the installed build gives that worktree, wherever
`git worktree list` carries it.

### The Postinstall Run

The root `postinstall` seeds the build output and environment files of a worktree created some other
way. It cannot seed that worktree's `node_modules`: yarn writes a full tree of its own before
`postinstall` runs, and the script never replaces a path that already exists. A worktree with no
`node_modules` is therefore seeded by running the script with `--install` in place of
`yarn install`, which is what the session-start hook tells a session in one.

The `postinstall` run is also how a pull, a rebase or a branch switch reaches the script in a linked
worktree: the `yarn install` that a git hook starts after `yarn.lock` moved runs the seed from
`@tooling/github`, as that workspace's `worktree:seed` script.

### Decisions Beyond the Seed Script

What the seed copies and links, and how `--sync-local` refreshes the local corpus, is the header of
`setup-worktree/exec.mts`. Two decisions reach beyond that script:

- **`node_modules` and the install state travel together**: the seed clones the primary's
  `node_modules` together with `.yarn/install-state.gz`, and `.husky/post-checkout` then passes
  `--install`, because the copied tree holds what the primary last installed, which a matching
  `yarn.lock` does not vouch for
- **The `*.tsbuildinfo` caches stay behind**: the seed leaves those outside `dist/` in the primary,
  because the compiler's incremental mode re-checks a file whose text changed and never one whose
  imports resolve somewhere new, so a cache written in the primary would replay the primary's
  verdict over the worktree's unchanged sources
