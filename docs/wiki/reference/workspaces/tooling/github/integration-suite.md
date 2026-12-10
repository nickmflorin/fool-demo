# Integration Suite

This page describes what the package's `test:integration` script runs, what the machine that runs it
needs, and how CI schedules it.

## What the Script Runs

`test:integration` runs the portrait import's sync specs, which need `git filter-repo` at the
release `FilterRepoRelease` pins in `tooling/monorepo/src/config/portraits.mts`, and `git-lfs`, on
the machine that runs them, because they rewrite scratch repositories with the one and push their
objects with the other. CI runs it as a leg of the `integration` job, apart from the `static` job
that runs the unit suite. The unit suite starts no process, so it needs neither tool. A spec that
needs `git filter-repo` fails, where it is missing, with an error naming the `pip install` command
for that release.

## How CI Schedules It

The `integration` job runs every leg on one runner. A leg is a workspace that declares
`test:integration`, that the change reaches through its own files, a dependency's files or a root
input, and that `IntegrationRunsElsewhere` in `tooling/monorepo/src/config/affected.mts` does not
list: the api's suite runs in `e2e`, where its stack is.

The job starts after the `static` job passes. On a run that skips `static`, as a push to main does,
the job starts without it. A push to a pull request never defers the job, even where the job passed
on its last run.

The job handles its legs in the following steps:

1. **Plan**: drops every leg whose suite the change does not reach, read from the suite's import
   closure and the inputs its config declares
2. **Libraries**: builds the libraries the reached workspaces depend on
3. **Python tools**: installs each Python tool a reached leg declares
4. **Suites**: runs each reached workspace's `test:integration` in turn, where a failing suite fails
   the job without stopping the suites after it

What a leg installs beyond `yarn install` is declared as data in `IntegrationTools` in
`tooling/monorepo/src/config/affected.mts`, which for this workspace is `git-filter-repo` at the
release pinned in `config/portraits.mts`.
