# @larder/demo

`@larder/demo` holds everything that exists only for the demo. Its main part is the `scenario`
command, which creates, inspects and removes the demo's GitHub content in the `fool-demo` repository
its checkout's origin names. A seed creates labels, a milestone and issues, and agents produce every
branch, commit and pull request during a run. It holds the table of issues as well, and no code for
any of them.

## Sections

This module has no child pages. The workspace is documented in this index.

## Content

`@larder/demo` lives at `demo/`, the one root-level workspace, of the `demo` sub-type. It ships its
`.mts` modules rather than a build, and nothing imports it. Besides the scenario it holds the run
recorder that feeds Mission Control and the demo-only GitHub client. `demo/README.md` lists every
file and every demo footprint outside the folder.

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
yarn workspace @larder/demo scenario issues
yarn workspace @larder/demo scenario mark-base
yarn workspace @larder/demo scenario seed
yarn workspace @larder/demo scenario reset          # prints the plan and stops
yarn workspace @larder/demo scenario reset --yes
```

Each command does one thing:

- **`status`**: reads the repository and prints one `status` line. It changes nothing.
- **`issues`**: prints each issue's stable key with the number the last seed filed it under. It
  reads the lock file alone.
- **`mark-base`**: moves the `seed-base` tag on GitHub to the head of `main`. It refuses while
  `main` holds work a run merged, which every later reset would otherwise keep.
- **`seed`**: creates the labels, the milestone and the issues, and writes the lock file. An issue
  that builds on another names it by number. It refuses while a lock file exists, and where no
  `seed-base` tag exists.
- **`restart`**: resets and seeds in one command, for a caller with nobody reading the plan. It
  changes nothing without `--yes`, while a run is being recorded, where either account cannot file
  its issues, or where `main` holds a commit past `seed-base` that no run merged.
- **`reset`**: prints its `plan` and stops. With `--yes` it closes the pull requests and issues the
  plan names, deletes the branches it names, moves `main` back to `seed-base`, and clears the local
  run state. It refuses `--yes` while a run is being recorded.

The seed assigns each issue to the presenter or to the teammate, apart from the one that needs a
design, which it assigns to nobody.

The workspace also declares the shared surface every workspace declares, plus `test`, `test:cov` and
`typecheck`.

### Preparing the Board From Another Program

`prepareBoard` in `scenario/prepare-board.mts` runs `restart --yes` in a process of its own, hands
each output line to its caller and returns what was closed, deleted and filed. Where it does not
finish it throws a `BoardError`, which says how to fix it and whether the board had changed. Its
signal stops it before the next step, and running it again finishes the rest.

On the simulated GitHub, `--fail-at <step id>` fails one step in place of running it.

### The Output

Without `--json` a command prints text for a person. With `--json` it prints JSON Lines and nothing
else on standard output, and the last line is always a `done` or a `failed` line. The exit status is
0 where the command succeeded, 1 where it failed and 2 where its arguments were invalid.

A line is one of six kinds, declared as `Line` in `scenario/types.mts`:

- **`step`**: one thing the command does, with an `id`, a `label` a viewer can read, a `state` of
  `started`, `done`, `skipped` or `failed`, and an optional `detail`. A step that runs prints a
  `started` line and then a `done` or a `failed` one, and a step that is skipped prints one
  `skipped` line whose `detail` is the reason.
- **`status`**: what the repository holds, printed by `status`. Its `branches` member counts the
  branches other than `main`.
- **`issues`**: every issue of the scenario, printed by `issues`, each with its `key`, `number`,
  `title`, `assignee` and `dependsOn`. A number is null where no seed has filed the issue.
- **`plan`**: what a reset would close, delete, discard and leave alone, printed by `reset` and
  `restart`.
- **`done`**: the summary a successful command ends on.
- **`failed`**: the error a failed command ends on.

### The Lock File

`seed` writes `demo/scenario.lock.json` in the main checkout, whichever worktree the command runs
in, and git ignores it. The scenario is seeded while the file exists, and `reset --yes` deletes it.
Its `items` member maps each scenario issue's key (`issue:<key>`) to the number GitHub assigned, its
`skipped` member lists the steps the seed skipped, and its `preserved` member lists the issues, pull
requests and branches that were already open before the seed ran.

### The Teammate

The teammate's issues are created with the token in `~/.config/fool-demo/peer-token`, which the
command reads when it starts. It hands the token to `gh` through its environment, never through an
argument, and strikes it from every line it prints. Where the file is missing, where the token
belongs to another account, or where the teammate is not yet a collaborator on the repository, each
of the teammate's steps is reported as `skipped` with the reason and the presenter's issues are
still created. The command never authors a teammate issue as the presenter.

### What a Reset Removes

Other sessions push branches and open pull requests for the demo's own code after a seed, so a reset
never takes a branch or a pull request for a run's because it is new:

- **Pull requests**: the open ones that close a seeded issue, whose branch is named for one
  (`feat/<number>-<first words of its title>`), or that are stacked on one of those.
- **Branches**: the heads of those pull requests, and any branch named for a seeded issue.
- **Issues**: every open one filed since the seed.

With no lock file it knows the seeded issues by their titles, closes no other issue and deletes the
heads of the pull requests it closes alone.

### What a Reset Leaves Alone

The plan names each branch and pull request it leaves alone. A reset never removes these groups:

- **Anything labelled `keep`**: an issue, a pull request, and the head branch of such a pull
  request.
- **Anything the lock file lists as preserved**: what was already open before the seed ran.
- **The labels and the milestone**: a later seed reuses them.

On the local side it removes only a worktree whose branch it deleted, and never the worktree the
command runs in or the main checkout. It then empties the run-state folders under the main
checkout's `.store/.data.local/` that `scenario/local-state.mts` lists, and keeps Mission Control's
recorded runs.

## Boundary

The workspace owns the scenario's content and the order it is created in. Every `git` command and
every `gh` call it makes is a method of `GitClient` in `@tooling/github` or of `DemoGitHubClient` in
`clients/`, which it reaches through the two interfaces `scenario/types.mts` declares, so its suite
runs against an invented repository and reaches neither the network nor git.

The `Scenario` class sits in this workspace and not in the model layer under
`tooling/monorepo/src/model/`. It reads nothing about this repository's own data: its subject is the
content of one demo, which no other tooling workspace asks about.

## Source Layout

```text
demo/
├── scenario/          # the four commands and the content the seed creates
│   └── command/       # the command's entry point, arguments and exit status
├── recorder/          # the run recorder: activity-log hook, record command, model, config
├── clients/           # the demo-only GitHub client
├── hooks/             # the entry script the activity-log registrations call
└── tests/
```

A reader starts from `scenario/scenario.mts`, which holds the four commands, and from
`scenario/content.mts`, which holds everything the seed creates.

## Consumers

No workspace imports this one. The demo's control application runs the `scenario` script and reads
its JSON Lines.
