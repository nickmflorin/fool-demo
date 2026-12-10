---
description:
  'A cli is a command-line tool run on demand, never deployed and never a test suite: it roots at
  src/, runs its .mts modules under Node with no producing task, and depends on no app'
paths:
  - 'clis/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['constraints']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace', 'architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/apps/cli/contract.md -->

# Command-Line Tools

A **cli** is a command-line tool someone runs on demand (an evaluation run, a data export, an
operator's command) that is neither deployed nor a test suite. It is an app because it stands alone
rather than being consumed, and `docs/wiki/practices/monorepo/structure/apps/contract.md` carries
what being an app settles.

The table lists what a cli changes about the shape every workspace carries:

| Surface      | A cli declares                                                           |
| ------------ | ------------------------------------------------------------------------ |
| tsconfig     | `@tooling/tsconfig/tsconfig.node.json`: Node runs its modules            |
| Sources root | `src/`, with `tests/` beside it                                          |
| Producing    | None. Node runs its `.mts` modules directly, so nothing is built         |
| `exports`    | None. Nothing imports an app, so it publishes no subpath                 |
| Command      | A `bin` entry pointing into `src/`, named the same as the workspace      |
| Deployment   | None. It runs on a developer's machine or in a CI job, and ships nowhere |

- **A cli declares `@tooling/tsconfig/tsconfig.node.json` as its tsconfig, because Node runs its
  modules.**
- **A cli roots its sources at `src/`, with `tests/` beside it.**
- **A cli has no producing task: Node runs its `.mts` modules directly, so nothing is built.**
- **A cli has no `exports`: nothing imports an app, so it publishes no subpath.**
- **A cli declares a `bin` entry pointing into `src/`, named the same as the workspace.**
- **A cli has no deployment: it runs on a developer's machine or in a CI job, and ships nowhere.**

## A Cli Is Not a Harness

- A harness is a suite whose modules are all specs, fixtures or page objects.
- **A cli has modules of its own (clients, a configuration loader, the stages it runs), roots at
  `src/`, and keeps its suite in `tests/` beside it.**
- **A workspace whose commands act on the world, such as scaling a deployment, writing to a bucket
  or training a model, is a cli even where one command calls a deployed app.**

```text
Correct: a command-line tool at its target, in its own group and unscoped.
  clis/roster-export          name: roster-export, subtype: cli, with its modules under src/

Disallowed: a tool stretched into the harness contract, or nested under a product directory.
  apps/roster-export          name: roster-export, subtype: harness, with its modules under src/
  clis/roster/export          name: @roster/export, subtype: cli, with its modules under src/
```

## The Command Is the Bin

- **A cli declares its command as a `bin` entry pointing into `src/`, and the command, the
  workspace's name and its directory all read the same.** `yarn constraints` fails a cli declaring
  any other `bin`, or sitting in a directory named otherwise.
- **A lone `bin` written as a string names the package's own command.**
- Yarn rewrites the object form `{ "roster-export": "./src/cli.mts" }` to that string on every
  install, so the manifest carries the string, and the constraint reads the two forms as the same
  command.

```json
// Correct: one name for the command, the workspace and the directory, in the form Yarn keeps.
{
  "name": "roster-export",
  "bin": "./src/cli.mts",
  "workspace": {
    "docs": "docs/wiki/reference/workspaces/roster-export",
    "subtype": "cli",
    "target": { "name": "roster-export", "path": "clis/roster-export" },
    "type": "app"
  }
}
```

```json
// Disallowed: the command reads differently from the workspace and the directory.
{
  "name": "roster-export",
  "bin": { "export-roster": "./src/cli.mts" },
  "workspace": {
    "docs": "docs/wiki/reference/workspaces/roster-export",
    "subtype": "cli",
    "target": { "name": "roster-export", "path": "clis/roster-export" },
    "type": "app"
  }
}
```

## A Python Stage Is a Project of Its Own

- **A stage of a cli's pipeline written in Python, such as training or scoring a model, is a Python
  project of its own in `clis/`, never a module inside the cli's workspace.**
- **That project is not a yarn workspace, so nothing in the cli imports it.**
- **A command that runs the stage invokes it as a process.**

```text
Correct: the stage is its own project, and the cli runs it as a process.
  clis/roster-export          a yarn workspace
  clis/roster-model           a Python project with its own manifest, not a yarn workspace

Disallowed: the stage sits inside the yarn workspace, which has no way to import or build it.
  clis/roster-export/src/train.py
```

## A Cli Depends on No App

- **The apps a cli calls are apps, so it cannot import them.**
- **A cli reaches a running application over the network, at a URL its configuration names, and
  reaches shared code through a package both it and the application depend on.**

```typescript
// Correct: the cli calls the deployed application over the network, as any client would.
const roster = await client.fetchRoster({ itemId });

// Disallowed: importing the application it calls, which publishes nothing and would not run here.
import { RosterService } from 'scheduling-api/src/roster/roster.service';
```
