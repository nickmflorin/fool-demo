<!-- Rule-sync: f4e48c3df169 -->

# Command-Line Tools

<!-- illustrative-names: @larder/scheduling -->

This page argues why a command-line tool is a sub-type of its own rather than a harness, and why it
roots at `src/`, builds nothing and imports no app.

A **cli** is a command-line tool someone runs on demand (an evaluation run, a data export, an
operator's command) that is neither deployed nor a test suite. What it shares with every app is
[The App Contract](../contract.md).

## What a Cli Declares

A cli settles six surfaces of its shape, each in one form:

| Surface      | A cli declares                                                           |
| ------------ | ------------------------------------------------------------------------ |
| tsconfig     | `@tooling/tsconfig/tsconfig.node.json`: Node runs its modules            |
| Sources root | `src/`, with `tests/` beside it                                          |
| Producing    | None. Node runs its `.mts` modules directly, so nothing is built         |
| `exports`    | None. Nothing imports an app, so it publishes no subpath                 |
| Command      | A `bin` entry pointing into `src/`, named the same as the workspace      |
| Deployment   | None. It runs on a developer's machine or in a CI job, and ships nowhere |

## A Cli Is an App Because Nothing Imports It

The [workspace taxonomy](../../taxonomy.md) turns on being consumed rather than on being deployed,
so a cli is an app on the same grounds as a harness: it stands alone, it is run on its own, and no
workspace has any reason to import it. It is not a tooling package either. A tooling package is
consumed while developing (a config file, a hook or a script imports it as a devDependency), and
nothing depends on a cli at all.

## A Cli Is Not a Harness

The [harness contract](../harness/contract.md) describes a suite, and its shape follows from that:
every module in a harness is a spec, a fixture or a page object, so it roots at `tests/` and has no
`src/`, and what it produces is a verdict on the deployed apps. A command-line tool breaks every
part of that shape. It has modules of its own (clients, a configuration loader, the stages it runs),
which are production code rather than specs, and its tests exercise those modules. Holding them
under `tests/` would misname them, and admitting `src/` into the harness contract would leave the
contract describing two different kinds of workspace behind one word.

What decides between a cli and a harness is what the workspace's commands do. A workspace whose
commands act on the world (scaling a deployment, writing to a bucket, training a model) is a cli
even where one of those commands calls a deployed app, because calling an app is something the tool
does rather than what the tool is.

```text
Correct: a command-line tool at its target, in its own group and unscoped.
  clis/roster-export          name: roster-export, subtype: cli, with its modules under src/

Disallowed: a tool stretched into the harness contract, or nested under a product directory.
  apps/roster-export          name: roster-export, subtype: harness, with its modules under src/
  clis/roster/export          name: @roster/export, subtype: cli, with its modules under src/
```

## The Command Is the Bin

A cli declares its command as a `bin` entry pointing into `src/`, and the command, the workspace's
name and its directory all read the same. A developer meets the tool by the command they type, so
the command is the name worth keeping, and a workspace named anything else makes the reader look up
which workspace owns the command they just ran. `yarn constraints` fails a cli declaring any other
`bin`, or sitting in a directory named otherwise, so the three cannot drift apart.

A lone `bin` written as a string names the package's own command. Yarn rewrites the object form
`{ "roster-export": "./src/cli.mts" }` to that string on every install, so the manifest carries the
string, and the constraint reads the two forms as the same command.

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
// Disallowed: the command reads differently from the workspace, so a developer who ran
// `export-roster` has to look up which workspace owns it.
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

## A Cli Builds Nothing

A cli builds nothing because Node runs its `.mts` modules directly, as it runs a tooling package's
scripts, so a `build` step would produce a copy of what is already runnable.

```json
// Correct: the command runs the module under src/, and no script produces a second copy of it.
{
  "name": "roster-export",
  "bin": "./src/cli.mts"
}
```

```json
// Disallowed: a build step emits a copy of the modules Node already runs from src/.
{
  "name": "roster-export",
  "bin": "./src/cli.mts",
  "scripts": { "build": "tsc" }
}
```

## A Python Stage Is a Project of Its Own

A stage of a cli's pipeline written in Python, such as training or scoring a model, is a Python
project of its own in `clis/`. The Python ecosystem is the right tool for those stages, and a Python
module inside a yarn workspace has no manifest of its own to declare what it needs, no toolchain to
build or test it, and no way for the workspace's TypeScript to import it.

The Python project is not a yarn workspace, so nothing in the cli imports it either. A command that
runs the stage invokes it as a process, which keeps the boundary between the two languages at the
command line rather than inside a module.

```text
Correct: the stage is its own project, and the cli runs it as a process.
  clis/roster-export          a yarn workspace
  clis/roster-model           a Python project with its own manifest, not a yarn workspace

Disallowed: the stage sits inside the yarn workspace, which has no way to import or build it.
  clis/roster-export/src/train.py
```

## A Cli Depends on No App

The apps a cli calls are apps, so it cannot import them. It reaches a running application over the
network, at a URL its configuration names, and reaches shared code through a package both it and the
application depend on.

```typescript
import { type Roster, RosterSchema } from '@larder/scheduling';

// Correct: the cli asks the deployed application over the network, at the URL its configuration
// names, as any client would.
const fetchRoster = async (apiUrl: string, itemId: string): Promise<Roster> => {
  const response = await fetch(`${apiUrl}/larder/${itemId}/roster`);
  return RosterSchema.parse(await response.json());
};

// Disallowed: the cli imports the application it calls, which publishes nothing and would not run
// here.
import { RosterService } from 'scheduling-api/src/roster/roster.service';

const fetchRoster = async (apiUrl: string, itemId: string): Promise<Roster> =>
  new RosterService().findForItem(itemId);
```

Where a cli and an app both need the same logic, that logic is a reusable package both depend on. A
tool that imported the application's internals would be testing and operating on code it copied
rather than on the application that is deployed.
