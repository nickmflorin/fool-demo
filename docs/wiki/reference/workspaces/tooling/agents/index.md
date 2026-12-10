# @tooling/agents

`@tooling/agents` is the agent-facing surface the hooks and skills read: the machinery an agent
session runs, and the data it reads.

## Sections

1. [Scripts](./scripts.md): The scripts the package declares, what each one does, and which run in
   CI
2. [Ledgers](./ledgers.md): Where the three ledgers the hooks and the `local-verifying` skill keep
   are stored, and how a suite moves them
3. [Testing](./testing.md): How the suite is held to coverage, and which files the gate excludes
4. [Integration Reach Check](./integration-reach-check.md): How `integration:affected` decides
   whether a change reaches a workspace's integration suite
5. [Context Budget](./context-budget.md): Running the context budget checker and reading what a run
   reports
6. [Context Budget Files](./context-budget-files.md): The configuration file and the ledger file the
   context budget reads and writes, with every key and figure
7. [Context Ledger Workflow](./context-ledger-workflow.md): How the ledger reaches `main`, and the
   comment CI posts on a pull request
8. [Rule Bundle](./rule-bundle.md): Which rules attach to a changed-file list, and how to hand them
   to an agent that did not load them itself

## Content

`@tooling/agents` lives at `tooling/agents` and is a yarn workspace.

### What Belongs Here

This module describes what this package is, how it is structured, and how its pieces fit together.

### What Does Not

Two neighboring subjects are documented elsewhere:

| Not this                          | It goes here instead                         |
| --------------------------------- | -------------------------------------------- |
| A convention its code must follow | [practices/](../../../../practices/index.md) |

## Commands

The commands a developer runs day to day are these, each through the workspace:

```bash
yarn workspace @tooling/agents test                  # vitest; also: test:cov, test:integration
yarn workspace @tooling/agents lint
yarn workspace @tooling/agents typecheck
yarn workspace @tooling/agents rules:build           # the same run as `yarn rules:build` from the root
```

Every other script, including the commands the root manifest delegates to by name, is in
[Scripts](./scripts.md).

## Boundary

The package holds the machinery an agent session runs, and the data it reads. A model, and logic
characteristic of a model, belongs to `@tooling/monorepo`'s `src/model/` instead, and a module
belongs here for the flow of a hook, a command or a validator that asks those models, as
[Tooling Models](../../../../practices/architecture/tooling-models.md) sets out. Several kinds of
module sit here, among them the ones listed below, and what makes them a package is that each is
consumed by the hooks, by the `local-verifying` skill or by the commands under each module's
`scripts/` and `validation/` folders, rather than by a linter:

- **The check schedule**: which checker runs at which trigger and what its findings do to the turn.
  It spans ESLint, Prettier and CSpell together, so it belongs to none of them.
- **The override registry**: every environment variable a hook reads, with its default, its admitted
  values and the meaning of each. The reference page
  `docs/wiki/reference/ai/settings/hooks/overrides.md` is generated from it.
- **The change classifier**: what a file's change reached, in terms of what a checker can see of it,
  which is comment text alone or the program.
- **The root-manifest classifier**: how far a change to the root `package.json`, `yarn.lock` or
  `.yarnrc.yml` reaches, by fingerprinting only the part of each a workspace's checks can observe.
- **The ledgers the hooks keep**: which checkout and branch each live session is working in, and the
  trees a checkout carried when its checks last passed, beside the record of which checkouts and
  files each session touched, which `@tooling/github` keeps in `src/checkouts/touched.mts`. Each
  asks git what it needs through `@tooling/github` rather than running git itself, and
  [Ledgers](./ledgers.md) says where they are stored.
- **The hooks' logic**: a `hooks/<name>/hook.mts` in the module whose subject each hook acts on,
  which the one runner, `src/hooks/exec.mts`, loads by the hook's identifier through
  `src/hooks/loaders.mts` and calls. The runner reads the payload, applies the worktree guard, which
  holds a guarded hook closed in a worktree that is unseeded or whose install reaches the fence,
  hands the hook the launch checkout in its `HookContext`, and answers any other throw as
  [Failing Open](../../../ai/settings/hooks/contract.md#failing-open) describes.
  `src/checks/families/` holds the check runner's adapter for each checker.
- **The integration-suite reach check**: whether the files a branch changed reach a workspace's
  integration suite, which CI's `integration` job reads so that a suite nothing reaches never runs.
  [Integration Reach Check](./integration-reach-check.md) describes it.
- **The local-verifying skill's logic**: the planner, runner and ledger, the fork-point lint
  classifier and the coverage delta, under `src/skills/local-verifying/`, whose entry folders under
  `scripts/` hold each command's `exec.mts` beside the files only it uses.

Neither the schedule nor the registry imports ESLint, which is why they sit here rather than in the
ESLint package. What that package keeps, under `tooling/eslint/src/agents/`, is the rule-scope
catalog, which is genuinely about ESLint rules and depends on neither of them.

## Source Layout

```text
tooling/agents/
├── src/
│   ├── branch-splitting/       # cuts a branch into several through git's object store, with no checkout
│   ├── checks/                 # the check schedule, its runners and families
│   ├── context-budget/         # measures what the rule corpus costs a session, and keeps its ledger
│   ├── doc-debt/               # the ledger of declarations a code agent left owing prose, and its hooks
│   ├── guards/                 # the hooks that deny or advise on a tool call
│   ├── hooks/                  # the one runner every hook goes through, its loaders and failure handling
│   ├── imports/                # the closure a file's imports form, and the files a workspace reaches
│   ├── integration-suites/     # deciding whether a change reaches a workspace's integration suite
│   ├── jsdoc/                  # the JSDoc blocks a change touched, and the ones it carried
│   ├── path-moving/            # moving files and folders and repointing every reference the move breaks
│   ├── plugins/                # the Claude Code plugins the repository ships, one folder each
│   ├── rules/                  # building, matching and validating the rule corpus and its mirror
│   ├── sessions/               # the session ledger, its hooks and its commands
│   ├── settings/               # the hook-override registry, the settings roots a session loads, and the check of the committed settings
│   ├── skills/                 # the code behind a skill: its hooks, commands and validators
│   ├── subagents/              # the hooks that scope what a review, test-writing or triage agent may do
│   └── sweeps/                 # the engine the rewriting skills share: scopes, shards, proofs and the ledger
├── .claude-plugin/             # marketplace.json, the `larder` marketplace that lists the plugins
└── tests/                      # the suite, mirroring src/
```

A plugin's folder is `src/plugins/<name>/` and its specs are `tests/plugins/<name>/`. What the
plugins are, and what a plugin may import, is [Plugins](../../../ai/plugins/index.md).

`src/rules/` nests its subjects in folders of their own:

- **`reads/`**: records which rules a context has read
- **`design-documents/`**: holds the hook that gates the edits to a plan or a spec
- **`parity/`**: holds the enforcers that keep a rule, its wiki page and its mirror level

The rules model these read sits in `@tooling/monorepo`'s `src/model/rules/`: the library, the
selection that decides which rules govern a file (its `gates/` hold what a write is held on), the
text before a write and the edits to a plan or a spec. `@tooling/monorepo`'s `src/source/` is the
one reading of a source file's text, as tokens, statements and the kind of change an edit made, that
the write gate and the `local-verifying` change classifier share. `src/doc-debt/` is the ledger the
gate writes when a code agent leaves a declaration owing prose, with the hooks that report and gate
on it.

`src/` gives each subject a module, and a module holds its logic with the entry points that act on
it: a command is an entry folder under its `scripts/` or `validation/`, and a hook is a
`hooks/<name>/hook.mts` that the runner in `src/hooks/` loads. The check runner,
`checks/hooks/check-runner/hook.mts`, is the one to read first.

Every module is `.mts` that Node runs directly, on the terms
`docs/wiki/practices/monorepo/scripts.md` sets: erasable syntax only, and each module validates its
own data with `zod` and exports the parsed value rather than the literal, so a malformed entry fails
at import rather than being read as a setting that silently landed somewhere wrong. The suite's
coverage bar and its exclusions are [Testing](./testing.md).

## Consumers

Every `local-verifying` entry point under `src/skills/local-verifying/scripts/` is thin: it imports
the modules beside it, a sibling of its `exec.mts`, and calls them, and so does the one hook runner,
`src/hooks/exec.mts`. Those modules reach the rest of the package, the rule bundler, the rule-parity
reader, the root-scope check, the JSDoc block parser and the write gates among them. The
`local-verifying` skill runs its planner through the workspace's `local-verifying` script. The hooks
and the settings check are run by path, because each runs where a yarn script cannot:
`.claude/settings.json` runs `src/hooks/exec.mts` with a hook's identifier, and
`src/settings/validation/validate-settings/exec.mts`, under plain `node`, so a hook stays in its own
checkout and starts in milliseconds. The seeding of a worktree is `@tooling/github`'s, in
`tooling/github/src/worktrees/scripts/setup-worktree/exec.mts`, which `.husky/post-checkout` runs to
seed a new worktree, `.claude/settings.json` runs with `--hook` to seed a worktree Claude Code
created and refresh a seeded worktree's local corpus at every session start, and a worktree runs
with `--sync-local` to refresh its copies of the local rules mid-session. The root `postinstall`
reaches the same seeding through that workspace's `worktree:seed` script.

The classifier's consumer is the `local-verifying` skill's planner, which asks it of every changed
file before deciding which workspaces owe a typecheck and a suite. Without it a doc-block edit in a
shared library selects that library and every workspace downstream of it. How the classifier
compares text is in the JSDoc of
`src/skills/local-verifying/scripts/local-verifying/change-content.mts`.
