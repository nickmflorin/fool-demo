# Environment Traps

This page collects failures that present as code defects and are not. Each one on this page has cost
a misdiagnosis: the symptom points at a file the change touched, the real cause is the checkout, the
runner's working directory, and the time goes into reading source that was never wrong.

## A Fresh Worktree Needs an Install

Seed a worktree from the primary and install over it, rather than leaving it with the tree
`git worktree add` produced:

```bash
# Correct: the seed clones the primary's node_modules, then installs over it.
node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --install
```

A worktree whose `node_modules` is a symlink, that has none at all, or whose `yarn.lock` differs
from the primary's its tree was cloned from, is diagnosed at session start by
`tooling/github/src/checkouts/hooks/checkout-health/hook.mts`, which names the repair. A worktree
with no `node_modules` is raised whatever the change it is for, because its hooks are held closed
until it is seeded, as _A Worktree Resolves Nothing From the Primary_ describes.

## A Vitest Suite Runs From Its Own Package

Run the vitest binary from a checkout root and it discovers spec files across the whole tree under
its own defaults, carrying none of a workspace's aliases, setup files or test environment, and
reports hundreds of failures that describe nothing. No root vitest configuration exists for it to
fall back to, because each workspace with a suite declares one of its own.

```bash
# Correct: yarn runs the script with the package whose suite is being run as its working directory.
yarn workspace api test

# Disallowed: the bare binary from the checkout root runs under vitest's defaults, with none of the
# workspace's configuration.
node_modules/.bin/vitest run
```

`yarn test` from the root is not this trap. It is a `yarn workspaces foreach` fan-out, so every
workspace runs under its own configuration; what bites is reaching for the bare binary instead.

Started from a checkout root, the suite of any of these workspaces produces the same unreadable
pile:

```bash
# The workspaces that declare a vitest configuration of their own.
git ls-files '*vitest.config*'
```

## A Worktree Resolves Nothing From the Primary

A typecheck or a suite in a worktree that fails on a file named `resolved-outside-this-worktree` is
a missing or stale install, not a defect in the code. Every worktree sits inside the primary
checkout under `.claude/worktrees/`, and Node, TypeScript and Vite, which Vitest resolves through,
find a package by walking every ancestor `node_modules`. `.claude/worktrees/node_modules` stops that
walk before it reaches the primary's tree, so an import the worktree cannot satisfy fails there
exactly as it fails in CI:

```text
error TS2306: File '…/node_modules/dep/resolved-outside-this-worktree.d.ts' is not a module.
Error: "dep" is not installed in this worktree: the lookup climbed out of the worktree and …
```

The compiler reaches the fence more often than the runtime. Node fails at the first package
directory whose `exports` map lacks a subpath, while TypeScript walks past that miss, so a branch
that upgrades a dependency past a dropped subpath export fails only its typecheck.

```bash
# Correct: install what the worktree's own branch declares.
yarn install

# Correct: a worktree with no node_modules at all is seeded from the primary.
node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts

# Disallowed: removing the fence lets the worktree compile against the primary's packages.
rm -rf .claude/worktrees/node_modules
```

Every checkout's install keeps the fence current: the primary's adds and removes stand-ins, and a
worktree's adds and rewrites them, so a stand-in an earlier version of the fence wrote is rewritten
by `yarn install` in the worktree that hit it. The fence does not exist until a checkout has
installed at a commit that carries it, and running the seeding script builds it at once. When a
command fails this way in an agent session,
`tooling/github/src/worktrees/hooks/missing-install/hook.mts` names the package and the install to
run.

The fence covers the primary's workspace links too, `@tooling/agents` among them, so a worktree with
no `node_modules` cannot load its Claude Code hooks, apart from the install notice, whose imports
never reach a package, and holds them closed rather than failing them open: every tool call is
blocked with `is held closed`, apart from the seed command, with or without `--install`, and
`yarn install`. A worktree Claude Code creates is seeded before its first tool call, so this appears
only where a session started from a branch whose settings predate the seeding hooks, or where a seed
failed and said so; the seeding script above clears it. At a new worktree's first `SessionStart` the
seeding hook runs beside the others, so those can report the hold once while the seed is still
copying.

## Recovering From an Accidental `yarn up`

`yarn up` rewrites manifests and the lockfile, which is why the dependency rules forbid it in favour
of editing the catalog and installing. Once `yarn up` has already run, the repair restores both
files:

```bash
# Correct: the rewritten manifest and lockfile are restored from HEAD.
git checkout -- <workspace>/package.json yarn.lock

# Disallowed: a second yarn up to the old version rewrites the manifest again, and leaves an
# explicit range where catalog: stood.
yarn up zod@3.25.76
```

## Content

This page collects environment failures whose symptom names the wrong cause. It is descriptive: what
the repository requires of a change is a practice, and lives under `practices/`.

### What Belongs Here

This page holds each trap that has actually misdirected a diagnosis, with the symptom it presents
as, the real cause, and the command that resolves it.

### What Does Not

Four neighboring subjects belong elsewhere:

| Not this                                    | It goes here instead                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------- |
| Which checker runs on whose initiative      | [Verification Commands](../../practices/workflow/verification-commands.md)              |
| How dependencies are declared and versioned | [Single Version Policy](../../practices/monorepo/dependencies/single-version-policy.md) |
| What each root script does                  | [Root Scripts](../scripts/index.md)                                                     |
| A trap on one contributor's machine alone   | Nowhere, since it is not a repository fact                                              |
