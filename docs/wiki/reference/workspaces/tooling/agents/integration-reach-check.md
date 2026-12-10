# Integration Reach Check

This page describes how `integration:affected` decides whether a change reaches a workspace's
integration suite, its single-workspace mode and its legs mode, and what CI does with each answer.

## What Reaches a Suite

`integration:affected` decides whether the files changed since the merge base with `--base` reach a
workspace's integration suite, and `--base` defaults to `$BASE_REF`, else the repository's default
base:

```bash
yarn workspace @tooling/agents integration:affected \
  --workspace api --base origin/main --github
```

A file reaches the suite when it is one of these:

- **In the import closure of the suite's specs**: the files its `vitest.integration.config.mts`
  includes, followed through their imports
- **An input the config declares**: through `integrationInputs` in `@tooling/testing`, which also
  adds the config's setup files, since Vitest loads those by path and no import closure sees them
- **A manifest the suite depends on**: the root `package.json`, `.yarnrc.yml` and `yarn.lock`, and
  the `package.json` of every workspace the closure enters
- **Inside the workspace of a closure file git does not track**: such a file, as a compiled `dist/`
  file is, widens the reach to its whole workspace directory, because that output never appears in a
  diff

The command fails rather than answering when `--workspace` and `--legs` are both passed or neither
is, when `--github` is passed with `GITHUB_OUTPUT` unset, and when the `--legs` value is not a JSON
array of objects each naming a workspace.

## The Single-Workspace Mode

Under `--github` the single-workspace mode appends `reached=true` or `reached=false` to
`$GITHUB_OUTPUT`. It answers `true` whenever it cannot decide, and reports the reason on the run's
output. The cases it cannot decide are:

- a blank `--base` ref, as CI passes on a forced run
- no merge base with the `--base` ref
- a workspace that does not exist
- an import that does not resolve
- any other error

## The Legs Mode

The `--legs` mode takes the place of `--workspace` and decides every leg of CI's `integration` job
in one pass. Its value is the JSON array of legs, each an object with a `workspace` name, and the
two flags cannot be passed together. The pass measures the change once and shares one import graph
across the legs.

Under `--github` the mode appends two outputs to `$GITHUB_OUTPUT`:

- **`legs`**: the JSON array of only the reached legs, with their objects unchanged
- **`any`**: whether at least one leg is reached

CI's `integration` job runs this mode once, as a step ahead of the suites, and its later steps read
`legs`, so a suite the change does not reach never runs. Where `any` is false, the job builds no
library, installs no Python tool and runs no suite. A crashed plan fails the `integration` job,
which `ci-success` lists among its needs, so the crash cannot read as success.

A change to `.github/workflows/ci.yml` or to a composite action under `.github/actions/` reaches the
suites only when the workflow model (`CiWorkflow` in `@tooling/monorepo`) says the change affects
every job or the `integration` job. When the command cannot read or split `ci.yml`, or cannot
measure the change, every leg runs.
