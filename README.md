# Larder Monorepo

Larder tracks what a household keeps in its pantry: each item's stock, the threshold at which it
needs reordering, and when it expires. This repository holds Larder's workspaces and the AI
development workflow they are built with.

## What the Repository Holds

The repository is a Yarn workspaces monorepo. Every workspace is TypeScript that Node runs from
source, with no build step, and every suite runs on vitest. The Larder workspaces are:

| Workspace          | Path                    | What it is                                                                  |
| ------------------ | ----------------------- | --------------------------------------------------------------------------- |
| `@larder/units`    | `packages/units`        | The quantity and money value types                                          |
| `@larder/pantry`   | `packages/pantry`       | Pantry items, stock changes, and the reorder and expiry logic               |
| `@larder/node-lib` | `packages/node-library` | The Node-only library the command-line tool and the tooling share           |
| `api`              | `services/api`          | An HTTP service on `node:http` that serves the pantry                       |
| `larder`           | `clis/larder`           | A command-line tool that lists and restocks the items of a JSON pantry file |

The AI development workflow around them has five parts:

- **The rule library**: `.rule-library/`, linked into `.claude/rules/` and mirrored for Copilot into
  `.github/instructions/`
- **The hooks**: registered in `.claude/settings.json`
- **The agents**: `.claude/agents/`
- **The skills**: `.claude/skills/`
- **The tooling**: the ten `@tooling/*` workspaces under `tooling/`, which run the rules, the hooks,
  the checks and the documentation validators

## Getting Started

Install Node 24.15 or later, then run every command in this section from the repository root:

1. Install the dependencies:

   ```bash
   yarn install
   ```

2. Test, typecheck or lint one workspace:

   ```bash
   yarn workspace <name> test
   yarn workspace <name> typecheck
   yarn workspace <name> eslint
   ```

3. Start the API, which listens on port 4310 unless `PORT` names another:

   ```bash
   yarn workspace api start
   ```

4. Run the command-line tool, which reads `./larder.json` unless `--file` names another file:

   ```bash
   node clis/larder/src/cli/exec.mts list --low
   node clis/larder/src/cli/exec.mts restock <id> <amount> <unit>
   ```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Where the Documentation Is

The documentation sits under `docs/`, and three pages are the places to start:

| Looking for                               | Read                                                       |
| ----------------------------------------- | ---------------------------------------------------------- |
| The documentation map                     | [docs/wiki/index.md](docs/wiki/index.md)                   |
| Every workspace's name, build and purpose | [codebase-index.md](docs/wiki/reference/codebase-index.md) |
| The documentation of a specific workspace | [workspaces/](docs/wiki/reference/workspaces/index.md)     |
