# Argument Parser

The argument parser of `@larder/node-lib` parses the argument array of a command-line script against
a `Command` the caller declares, and never exits the process. It lives in `src/cli/` and is reached
as `@larder/node-lib/cli` through the `./cli` key of the manifest's `exports` map. It exports these
names:

- **`Command`, `ParsedArguments` and `ParsedArgumentsOf`**: the class a caller declares its
  arguments with, whose `parseArguments` method returns the parse as a `Result`, and the types of a
  successful parse
- **`Option` and `InvalidArgumentError`**: the commander classes it re-exports
- **`ArgumentsError`, `ArgumentsErrorKind` and `ArgumentsErrorConfig`**: the error a failed parse
  returns, the kind that error carries (either a request for help or invalid input), and what the
  error is built from
- **`exitStatusOf` and `ArgumentsWriter`**: writes a returned `ArgumentsError` to the matching sink
  and returns the exit status, 0 for a help request and 2 for invalid input
- **`commaList`, `collectedList` and `collectedValues`**: option parsers for a comma separated list,
  for a flag repeated across occurrences whose values are split on commas, and for a repeated flag
  whose values stay whole
- **`invocationDir`, `Output` and `CommandLineEnv`**: the directory a command's relative paths are
  read against, the writer a command reports to, and the environment it reads

## Why Commander

Commander infers the type of each option through `@commander-js/extra-typings`, and once an exit
override and an output configuration are set, it throws a parse error instead of exiting, which
`parseArguments` returns. Node's `util.parseArgs` function prints no help and has no subcommands.

Only `@larder/node-lib` declares the `commander` and `@commander-js/extra-typings` packages, which
is why it re-exports `Option` and `InvalidArgumentError`. A dependency shared by two or more
workspaces would be a `catalog:` entry instead.

## The Error Base

`ArgumentsError` extends `Error` rather than the `ToolingError` of `@tooling/lib`, because
`@tooling/lib` imports this package and the import cannot run the other way. Its message is the
`detail` it was built with, and its `cause` is the commander error.

## Using the Parser in a Script

A script declares its `Command` once at module scope and calls `parseArguments` on it. That is safe
across calls because commander's `restoreStateBeforeParse` resets the parse state on every parse.
The script validates what commander cannot, such as numbers, after the parse, so its own messages
stay exact, and it branches on the `ArgumentsErrorKind` of a returned `ArgumentsError`.

```typescript
// Declared once at module scope, in a script's own file.
const command = Command.named('export-orders').requiredOption('--realm <name>');

const { data, error } = command.parseArguments(process.argv.slice(2));
if (error !== undefined) {
  process.exitCode = exitStatusOf(error, { error: console.error, out: console.log });
}
```

A tsconfig that includes a script importing this module must set `allowImportingTsExtensions`,
because the module's sources import each other by `.mts` specifier and nothing compiles them.
