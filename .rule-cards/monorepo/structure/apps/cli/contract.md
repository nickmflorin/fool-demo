<!-- Generated from .rule-library/monorepo/structure/apps/cli/contract.md by `yarn rules:build` — edit the library file, never this one. Rule body: f4e48c3df169 -->

# Command-Line Tools

A **cli** is a command-line tool someone runs on demand (an evaluation run, a data export, an
operator's command) that is neither deployed nor a test suite. It is an app because it stands alone
rather than being consumed, and `docs/wiki/practices/monorepo/structure/apps/contract.md` carries
what being an app settles.

The table lists what a cli changes about the shape every workspace carries:

- **A cli declares `@tooling/tsconfig/tsconfig.node.json` as its tsconfig, because Node runs its modules.**
- **A cli roots its sources at `src/`, with `tests/` beside it.**
- **A cli has no producing task: Node runs its `.mts` modules directly, so nothing is built.**
- **A cli has no `exports`: nothing imports an app, so it publishes no subpath.**
- **A cli declares a `bin` entry pointing into `src/`, named the same as the workspace.**
- **A cli has no deployment: it runs on a developer's machine or in a CI job, and ships nowhere.**

## A Cli Is Not a Harness
- **A cli has modules of its own (clients, a configuration loader, the stages it runs), roots at `src/`, and keeps its suite in `tests/` beside it.**
- **A workspace whose commands act on the world, such as scaling a deployment, writing to a bucket or training a model, is a cli even where one command calls a deployed app.**

## The Command Is the Bin
- **A cli declares its command as a `bin` entry pointing into `src/`, and the command, the workspace's name and its directory all read the same.**
- **A lone `bin` written as a string names the package's own command.**

## A Python Stage Is a Project of Its Own
- **A stage of a cli's pipeline written in Python, such as training or scoring a model, is a Python project of its own in `clis/`, never a module inside the cli's workspace.**
- **That project is not a yarn workspace, so nothing in the cli imports it.**
- **A command that runs the stage invokes it as a process.**

## A Cli Depends on No App
- **The apps a cli calls are apps, so it cannot import them.**
- **A cli reaches a running application over the network, at a URL its configuration names, and reaches shared code through a package both it and the application depend on.**

Full rule: .rule-library/monorepo/structure/apps/cli/contract.md
