# @larder/demo

`@larder/demo` holds everything that exists only for the demo. Its main part is the `scenario`
command, which creates, inspects and removes the demo's GitHub content in the `fool-demo` repository
its checkout's origin names: its labels, issues, branches, pull requests and review comments. It
holds the content itself as well: the table of issues and pull requests, and one patch file per
seeded branch.

## Sections

This module has no child pages. The workspace is documented in this index.

## Content

`@larder/demo` lives at `demo/`, the one root-level workspace, of the `demo` sub-type. It ships its
`.mts` modules rather than a build, and nothing imports it. Besides the scenario it holds the run
recorder that feeds Mission Control, the demo-only GitHub and git clients, and the patch fixtures.
`demo/README.md` lists every file and every demo footprint outside the folder.

### What Belongs Here

This module describes the command, the lines it prints, the lock file it keeps, how it acts as the
teammate, and what a reset leaves alone.

### What Does Not

The neighboring subjects the workspace reads have pages of their own:

| Not this                                  | It goes here instead                                  |
| ----------------------------------------- | ----------------------------------------------------- |
| The repository's own `git` and `gh` calls | [@tooling/github](../tooling/github/index.md)         |
| The command-line parser it declares with  | [@larder/node-lib](../packages/node-library/index.md) |

## Commands

The manifest declares one script, `scenario`, which takes the command as its first argument:

```bash
yarn workspace @larder/demo scenario status
yarn workspace @larder/demo scenario mark-base
yarn workspace @larder/demo scenario seed
yarn workspace @larder/demo scenario reset          # prints the plan and stops
yarn workspace @larder/demo scenario reset --yes
yarn workspace @larder/demo scenario peer-respond
```

Each command does one thing:

- **`status`**: reads the repository and prints one `status` line. It changes nothing.
- **`mark-base`**: moves the `seed-base` tag on GitHub to the head of `main`.
- **`seed`**: creates the labels, the milestone, the issues, the branches, the pull requests and the
  teammate's review comments, and writes the lock file. It refuses while a lock file exists, and
  where no `seed-base` tag exists.
- **`reset`**: prints its `plan` and stops. With `--yes` it closes the pull requests and issues the
  plan names, deletes the branches it names, moves `main` back to `seed-base`, and clears the local
  run state.
- **`peer-respond`**: waits for a review that requests changes on the teammate's "Expiry window"
  pull request, then pushes the prepared fix as the teammate and replies to each review comment.
  `--timeout-minutes` and `--interval-seconds` set how long it waits and how often it reads.

The workspace also declares the shared surface every workspace declares, plus `test`, `test:cov` and
`typecheck`.

### The Output

Without `--json` a command prints text for a person. With `--json` it prints JSON Lines and nothing
else on standard output, and the last line is always a `done` or a `failed` line. The exit status is
0 where the command succeeded, 1 where it failed and 2 where its arguments were invalid.

A line is one of five kinds, declared as `Line` in `scenario/types.mts`:

- **`step`**: one thing the command does, with an `id`, a `label` a viewer can read, a `state` of
  `started`, `done`, `skipped` or `failed`, and an optional `detail`. A step that runs prints a
  `started` line and then a `done` or a `failed` one, and a step that is skipped prints one
  `skipped` line whose `detail` is the reason.
- **`status`**: what the repository holds, printed by `status`. Its `branches` member counts the
  branches other than `main`.
- **`plan`**: what a reset would close, delete and discard, printed by `reset`.
- **`done`**: the summary a successful command ends on.
- **`failed`**: the error a failed command ends on.

### The Lock File

`seed` writes `demo/scenario.lock.json` in the main checkout, whichever worktree the command runs
in, and git ignores it. The scenario is seeded while the file exists, and `reset --yes` deletes it.
Its `items` member maps each scenario item's key (`issue:<key>` or `pullRequest:<key>`) to the
number GitHub assigned, its `skipped` member lists the steps the seed skipped, and its `preserved`
member lists the issues, pull requests and branches that were already open before the seed ran.

### The Teammate

The teammate's items are created with the token in `~/.config/fool-demo/peer-token`, which the
command reads when it starts. It hands the token to `gh` and to `git push` through their
environment, never through an argument, and strikes it from every line it prints. Where the file is
missing, where the token belongs to another account, or where the teammate is not yet a collaborator
on the repository, each of the teammate's steps is reported as `skipped` with the reason and the
presenter's items are still created. The command never authors a teammate item as the presenter.

### What a Reset Leaves Alone

A reset closes and deletes everything open apart from three groups:

- **Anything labelled `keep`**: an issue, a pull request, and the head branch of such a pull
  request.
- **Anything the lock file lists as preserved**: what was already open before the seed ran.
- **The labels and the milestone**: a later seed reuses them.

On the local side it removes only a worktree whose branch it deleted, and never the worktree the
command runs in or the main checkout. It then empties the run-state folders under the main
checkout's `.store/.data.local/` that `scenario/local-state.mts` lists.

## Boundary

The workspace owns the scenario's content and the order it is created in. Every `git` command and
every `gh` call it makes is a method of `DemoGitClient` or `DemoGitHubClient` in `clients/`, which
it reaches through the two interfaces `scenario/types.mts` declares, so its suite runs against an
invented repository and reaches neither the network nor git.

The `Scenario` class sits in this workspace and not in the model layer under
`tooling/monorepo/src/model/`. It reads nothing about this repository's own data: its subject is the
content of one demo, which no other tooling workspace asks about.

## Source Layout

```text
demo/
├── scenario/          # the five commands and the content the seed creates
│   └── command/       # the command's entry point, arguments and exit status
├── recorder/          # the run recorder: activity-log hook, record command, model, config
├── clients/           # the demo-only GitHub and git clients
├── hooks/             # the entry script the activity-log registrations call
├── fixtures/patches/  # one patch per seeded branch, and the teammate's prepared fix
└── tests/
```

A reader starts from `scenario/scenario.mts`, which holds the five commands, and from
`scenario/content.mts`, which holds everything the seed creates. Each patch file applies to the head
of `main`, apart from `api-stock-level.patch`, which applies on top of `extract-stock-level.patch`,
and `expiry-window-fix.patch`, which applies on top of `expiry-window.patch`.

Three of the patches carry defects on purpose, and a change to one of them keeps each defect real:

- **`expiry-window.patch`**: the window leaves out its last day, the date is taken apart through a
  cast from `unknown`, and the spec for the last day is skipped.
- **`extract-stock-level.patch`**: one spec fails, because the zero-stock check runs second, and one
  ESLint error is reported, a loose equality.
- **`money-format-parts.patch`**: no defect in the code. It changes the return type of a public
  function where an added function would do.

## Consumers

No workspace imports this one. The demo's control application runs the `scenario` script and reads
its JSON Lines.
