# Git Hooks: How the Checks Are Scoped

This page describes how the expensive checks `.husky/pre-commit` and `.husky/pre-push` run are
scoped to the change, and how that scope relates to the one CI gates its jobs on. What runs at each
git boundary, and the runner both hooks hand their trigger to, is [Git Hooks](index.md).

## Everything Expensive Is Scoped to the Change

The whole-tree checks are conditional on what changed, and the conditions are not hand-written path
matches where a derivation exists. `validators` and `api-structure` follow the scope
[Check Schedule](../checks/schedule/index.md#the-scope) declares for each, and `typecheck` and
`test` follow the local-verifying skill's plan. Every derivation comes from the local-verifying
skill's selection, never from `tooling/github/src/affected/scripts/affected/exec.mts`, the
derivation `ci.yml` gates its jobs on:

- **`validators`**, where a machine turns it on, runs whatever changed: its scope is `unfiltered`.
  Where its members take different postures, each posture's members run as one command naming them.
- **`api-structure`** takes the `paths` scope by default, so it runs only when the commit adds,
  deletes or turns into a symlink a file under the api's `src/`, or changes its
  `scripts/validate-structure.ts` or `package.json`. The validator reads which files and folders
  exist under `src/` and never what they hold, so a commit that only modifies files there skips it.
  A machine can choose the `unfiltered` scope instead, or the `affected` scope, which runs it where
  `api` is among the workspaces local-verifying's `reached` command lists.
- **`typecheck` and `test`** read no scope. Each hands its work to local-verifying's `families`
  command, which plans the typecheck of each workspace whose program the change enters and the
  suites of each workspace the change reaches, then skips every check the ledger already holds a
  pass for. A staged file outside every workspace that a suite reads reaches that suite's workspace
  too: a change under `.claude/` or to `CLAUDE.md` reaches `@tooling/agents`.

Local-verifying's `families` and `reached` commands read different changes and treat some kinds of
change differently, which
[Check Schedule](../checks/schedule/index.md#what-the-affected-scope-reaches) tables. At a commit
the `families` command runs with `--index --base HEAD`, so a commit's typecheck and suites plan the
staged change, the index against `HEAD`, rather than the branch's whole change. `--index` requires
the working tree to equal the index, which the stash guarantees by hiding unstaged and untracked
work first. A push reads the working tree against its merge base with `origin/main`.

The importers are the part a path match would get wrong. A change in `packages/units/` has to
typecheck and test units's consumers as well as units, because an edit to the types units exports
can break a consumer none of whose own files changed. A changed file reaches each workspace with a
file that imports it, directly or through other files, rather than every workspace the manifests
declare as depending on its owner.

```bash
# The typechecks and suites the branch's change plans, each with whether it has passed.
node tooling/agents/src/skills/local-verifying/scripts/local-verifying/exec.mts status
```

### Why the Hooks Read Fewer Root Files Than CI

The hooks read a **narrower** set of root files than CI does, and the difference is deliberate.

CI reads a change to `ci.yml` or `.github/actions/` job by job: it compares `ci.yml` at the merge
base with `ci.yml` at `HEAD` and selects only the outputs of the jobs whose blocks changed.

- **A changed gated job**: selects the outputs its `if:` names
- **A changed composite action**: selects the jobs that use it
- **A changed ungated job, or an edit to comments or whitespace**: selects nothing on a pull
  request; an ungated job is one such as `static` or `ci-success`, which runs on every pull request

CI still selects every job, with a warning line, in five cases:

- A top-level key, the `changes` job or the `merged-typecheck` job changed
- A changed job whose `if:` names no `changes` output
- A job was added or removed
- `ci.yml` cannot be read at the merge base
- The workflow's shape is not recognized

CI treats a change to `eslint.config.*`, `.prettier*` or the root `tsconfig.json` as selecting every
yarn workspace's job. None of those can change what `tsc` or a suite produces on this machine, so
the hooks skip them. Only `package.json`, `yarn.lock` and `.yarnrc.yml` still select every
workspace: the three that decide what an import resolves to.

A root manifest change is compared against the merge base in both places, and the two act on the
comparison differently:

- **The hooks' typecheck and suites**: a change to `package.json`, `yarn.lock` or `.yarnrc.yml` that
  moves nothing the file resolves selects no workspace, whatever script it changes. The `reached`
  command, which the `affected` scope reads, makes no comparison, and reads any change to the three
  as reaching every workspace.
- **CI**: a root `package.json` change that moves no resolution field and changes no script a file
  under `.github/` runs is dropped from the list, so it selects only the root lint. Where the
  changed script runs only from outside `.github/` (a Dockerfile, a shell script or a workspace's
  own manifest), that file takes the manifest's place, so CI selects that workspace's jobs and, for
  a Dockerfile, its image.

## The Subset Invariant

The hooks narrow the derivation CI gates on rather than reading a second one. The local-verifying
skill starts each changed file inside a workspace from `affectedWorkspaces` in
`tooling/github/src/affected/reach.mts`, the manifest graph CI's `exec.mts` reads, and keeps only
the dependents whose import graph reaches the file, so for such a file the hooks select a subset of
what CI selects. The hooks and CI also judge whether a change to a root `package.json` moves what
resolves by the same list of fields, so that case selects the same workspaces on both sides.

One difference falls outside that narrowing. At a push the hooks measure the working tree from its
merge base with `origin/main`, and CI measures from the base it is given, so on a branch stacked on
another the hooks read a wider change than CI does. A commit reads the staged files against `HEAD`
and does not meet this difference.

Within the narrowing, passing a hook and failing CI is the design working, and passing CI and
failing a hook is a defect. The subset relation is what makes it safe for a hook to miss something a
full run would catch, such as a dependency the import graph does not trace, or two changes whose
interaction only appears when everything runs. Pull-request CI is the gate; the hooks are fast
feedback before the push. Nothing on the mainline may come to depend on them, because bypassing a
hook is a supported action.
