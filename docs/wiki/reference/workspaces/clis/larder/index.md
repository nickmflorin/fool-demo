# larder

`larder` is the Larder command-line tool: it lists the items of a JSON pantry file and restocks
them, writing the change back to the file.

## Sections

This module has no pages beside its index, because each of its subjects fits in a paragraph. The
workspace's primary information follows `## Content`.

## Content

The tool lives at `clis/larder` and is a yarn workspace of the `cli` sub-type, an app that is run on
demand and that nothing imports. Its manifest's `bin` points at `src/cli/exec.mts`, which Node runs
directly, with no build step.

### What Belongs Here

This module describes what the tool's commands do, how its sources are arranged and how it is run.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                        | It goes here instead                                  |
| ----------------------------------------------- | ----------------------------------------------------- |
| The pantry model a command reads and changes    | [@larder/pantry](../../packages/pantry/index.md)      |
| How a command declares and parses its arguments | [Argument Parser](../../packages/node-library/cli.md) |
| A convention the tool's code must follow        | [practices/](../../../../practices/index.md)          |

## Stack

The tool is TypeScript in `.mts` files, tested with Vitest and measured with the Istanbul coverage
provider. Its runtime dependencies are `@larder/node-lib`, whose `Command` declares each
subcommand's arguments and whose `stdout` writer prints the report, and `@larder/pantry` and
`@larder/units`.

## Commands

The tool runs through its `bin`, or with Node on the file the `bin` names, and the workspace
declares the scripts every workspace declares:

```bash
yarn workspace larder exec node src/cli/exec.mts list --low
yarn workspace larder test        # vitest; also: test:cov
yarn workspace larder typecheck
yarn workspace larder eslint
yarn workspace larder lint        # eslint, then the Prettier check
```

What each script a workspace declares costs is
[Workspace Scripts](../../../monorepo/structure/scripts.md).

## Subcommands

The tool takes a subcommand as its first argument. With any other first argument it prints its usage
line and exits with status 2:

| Subcommand                     | What it does                                                       |
| ------------------------------ | ------------------------------------------------------------------ |
| `list [--low]`                 | Prints a table of every item, or with `--low` the items to reorder |
| `restock <id> <amount> <unit>` | Adds the quantity to the item's stock and writes the file back     |

Both subcommands take `--file <path>`, the pantry file to read. Without it they read `larder.json`
in the directory the command was launched from, which `invocationDir` resolves. The file holds a
JSON array of items, and a file that is not an array, or an item whose fields are missing or of the
wrong type, throws a `StoreFormatError`. An argument error exits with the status `exitStatusOf`
returns, and any other error is printed and exits with status 1.

## Boundary

A module belongs here when it parses the command line, reads or writes the pantry file, or formats
what a command prints. What a pantry item is and how its stock changes belong to `@larder/pantry`,
and the command-line seams the tool shares with the tooling workspaces belong to `@larder/node-lib`.

## Source Layout

`src/cli/` holds the entry the `bin` names and the dispatcher it calls, and `src/commands/` holds
one module per subcommand. The file store, the table formatter and the context every command
receives sit at the root of `src/`. `tests/` mirrors `src/`.

## Consumers

Nothing depends on the tool, since it is an app. A person runs it from a shell.
