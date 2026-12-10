# Commands Run by Path

This page describes the commands that run by file path instead of through a workspace script, what
runs each one, and why none of them can resolve a script.

## Which Commands

The tooling contract reaches a command through its workspace script, never by path. The commands in
the table below are the exception, because what runs them has no install to resolve a script
against:

| Command                                        | Run by                                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `affected/scripts/affected`                    | `ci.yml`'s `changes` job                                                                            |
| `portraits/scripts/portrait-layout`            | a training-VM deploy of the item pipeline, by hand                                                  |
| `pull-requests/scripts/require-issue-link`     | `pr-issue-link.yml`'s `issue-link` job                                                              |
| `pull-requests/scripts/reviewer-label-verdict` | `pr-reviewer-labels.yml` and `pr-review-labels.yml`, from a sparse checkout                         |
| `worktrees/scripts/setup-worktree`             | `.husky/post-checkout`, and the `SessionStart`, `PostToolUse` and `SubagentStart` Claude Code hooks |

## Why They Run Without an Install

Each CI job that runs one of these commands checks out the repository and sets up Node, the
reviewer-label jobs through `.github/actions/sync-reviewer-labels`, and never runs `yarn install`:
`changes` gates every other job, so an install there would sit on the critical path of the whole
workflow. The seed runs before the new worktree has a `node_modules` at all. So each command loads
nothing but `node:*` builtins and modules it imports by relative path, and runs as
`node tooling/github/src/<module>/scripts/<command>/exec.mts`.

`affected` reaches the git modules, the suite-file classifier in
`tooling/testing/src/suite-files/roles.mts` and, under `tooling/monorepo/src/`, the job tables in
`config/affected.mts` and the CI workflow model in `model/workflow/ci-workflow.mts`, and
`portrait-layout` the git runner and the portrait path map in
`tooling/monorepo/src/config/portraits.mts`, each by relative path, which resolves with no install
because every module they reach holds the same line. The check runner in `@tooling/agents` does not
run `affected`: it asks the local-verifying script which workspaces a change reaches, and that
script imports the selection from `@tooling/github/affected/reach` by package name, behind an
install. An import by package name in a command run by path, of another workspace or of a
dependency, breaks the job that runs the module rather than this package's suite, which is why
`tests/by-path-scripts.test.mts` follows every relative import from each command in the table but
the seed, and fails on anything it reaches that is not `node:*`.
