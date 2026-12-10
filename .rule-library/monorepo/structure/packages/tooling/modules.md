---
description:
  "In the four tooling workspaces a file sits in the module of its subject, at the lowest folder
  holding every file that imports it; each command and validator is a <name>/exec.mts folder under
  its module's scripts/ or validation/ whose files hold the entry's flow alone, a hook's handler
  sits in hooks/<name>/hook.mts, and a file run before an install imports only Node's built-ins and
  relative paths"
paths:
  - 'tooling/agents/src/**'
  - 'tooling/docs/src/**'
  - 'tooling/github/src/**'
  - 'tooling/monorepo/src/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['workspaces:check', 'eslint:larder/no-external-module-entry-imports']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement', 'build.config']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/packages/tooling/modules.md -->

# Tooling Modules

In `@tooling/agents`, `@tooling/docs`, `@tooling/github` and `@tooling/monorepo`, place every file
under `src/` in the module of its subject, at the lowest folder holding every file that imports it,
and give every entry point a folder of its own. A module's member files, its index and its suite are
`docs/wiki/practices/code-quality/code-organization/modularization.md`'s; this rule adds what a
tooling workspace needs beyond them.

- This rule places a file. What logic a file may hold is
  `docs/wiki/practices/architecture/tooling-models.md`: every model and all logic characteristic of
  a model sit in `tooling/monorepo/src/model/`, and a file anywhere else holds the flow of its own
  process.

| Term          | Means                                                                                                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module        | A folder owning one subject: its models where it sits in `tooling/monorepo/src/model/`, and elsewhere the entry points that act on the subject with the flow they share. A module may hold modules of its own, shaped the same way |
| Entry point   | A folder holding `exec.mts`, the file a command or a validator runs, with the flow files only that entry uses beside it                                                                                                            |
| Config        | Declarative data someone edits to change what a tool does or what a page says, as opposed to a constant that is part of how code computes                                                                                          |
| Bootstrap set | The files read before an install, and every file their static runtime imports reach                                                                                                                                                |

## The Subject Picks the Workspace and the Module

- **Place a file by what it is about, never by who calls it.**

  | The subject                                                                                           | The workspace                     |
  | ----------------------------------------------------------------------------------------------------- | --------------------------------- |
  | Every model, and the logic of every check, generator and hook: what it reads, derives or decides      | `@tooling/monorepo`, in its model |
  | A manifest, the workspace taxonomy, the Node version floor, the CI files                              | `@tooling/monorepo`               |
  | The rules model, and the source and markdown text a write gate reads                                  | `@tooling/monorepo`               |
  | A `git` or `gh` call, a worktree, a checkout                                                          | `@tooling/github`                 |
  | The entry point and the flow of a generator or a check of the docs                                    | `@tooling/docs`                   |
  | The entry points, the hooks and the flow of the harness's own corpus: rules, skills, checks, sessions | `@tooling/agents`                 |
  | A reader of a format, or a helper, that knows no workspace's subject and two or more workspaces need  | `@tooling/lib`                    |

- **A row that names an entry point places the entry and its flow alone.** A check of the docs is an
  entry folder in `@tooling/docs`, and its scan, its comparison and its findings are members of a
  model in `@tooling/monorepo`, per `docs/wiki/practices/architecture/tooling-models.md`.
- **The dependency direction can veto the workspace: a file never imports a workspace that does not
  list its own in `workspace.dependents`.**
- **Where only a predicate or a value needs data from a workspace the file cannot import, the file
  takes it as a parameter and the entry point in the importing workspace passes it in.** Where most
  of the file needs that data, the file stays beside the data and calls the other workspaces' public
  interfaces.
- **A file mixing subjects is split, and each part is placed on its own.**

```typescript
// Correct: the pass is a method of the model that owns the recordings, and the one fact the model
// cannot reach is passed in by the entry point that can.
// @tooling/monorepo, src/model/recordings/recordings.mts
export class Recordings {
  public prunable({ heldBy }: PrunableOptions): readonly Recording[] {
    /* ... */
  }
}

// Disallowed: the whole pass stays in agents because one check reads agents' session records.
// @tooling/agents, src/sessions/prune-recordings.mts
export const prunableRecordings = (): readonly Recording[] => {
  /* ... */
};
```

## A File Sits at the Lowest Folder Holding Every Importer

- **Inside its module, a file sits at the lowest folder holding every file that imports it, specs
  excluded.**
- **An entry-private file sits inside the entry that imports it, in its `scripts/<name>/`,
  `validation/<name>/` or `hooks/<name>/` folder.**
- **A module-shared file sits at the module's root and stays out of the module's `index.mts`.**
- **A module-public file sits at the module's root and is re-exported in the module's `index.mts`,
  the one file another module imports.**
- **A workspace-public file sits at the module's root, and its module's key is in the `exports`
  map.**

Where a file sits is its reach, and each reach has one visible marker:

| Reach            | Imported by                     | Sits at           | Marked by                                                                                               |
| ---------------- | ------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------- |
| Entry-private    | One entry point                 | Inside that entry | Its folder: `scripts/<name>/`, `validation/<name>/` or `hooks/<name>/`                                  |
| Module-shared    | Two or more files in one module | The module's root | Its absence from the module's `index.mts`                                                               |
| Module-public    | Another module in the workspace | The module's root | A re-export in the module's `index.mts`, the one file another module imports                            |
| Workspace-public | Another workspace               | The module's root | Its module's key in the `exports` map, per `docs/wiki/practices/monorepo/structure/explicit-exports.md` |

- **A file two modules need stays with its subject and is re-exported through its module's
  `index.mts`.** It never moves to a neutral folder between the two.
- **A helper with no subject that two modules need goes to `@tooling/lib` where it imports nothing
  workspace-specific and knows no workspace's subject, and otherwise to the model whose data it
  formats.** What `@tooling/lib` may know is `docs/wiki/practices/architecture/tooling-models.md`.

```text
Correct: the corpus reader stays in its module, and the other module imports it through the index.
  src/corpus/library.mts
  src/corpus/index.mts                 # re-exports readLibrary
  src/budget/measure.mts               # imports readLibrary from ../corpus/index.mts

Disallowed: the corpus reader is filed under its most visible caller, a validator.
  src/corpus/validation/validate-corpus/library.mts
```

## A Module's Shape

A module holds the member files
`docs/wiki/practices/code-quality/code-organization/modularization.md` names, each optional, and
four kinds of entry the tooling adds:

| File or folder                      | Holds                                                       |
| ----------------------------------- | ----------------------------------------------------------- |
| `<concern>.mts`                     | One concern of the subject, named for it                    |
| `<concern>/`                        | A concern of three or more files, shaped the same way       |
| `<module>/`                         | A nested module: a sub-subject with entry points of its own |
| `scripts/`, `validation/`, `hooks/` | Its commands, validators and hooks, one folder each         |

- **A concern file outside `tooling/monorepo/src/model/` holds flow its module's entries share,
  never logic characteristic of a model.**
- **A module is a subject broad enough to hold several entry points, never one module per entry.**
- **A subject with one concern and no entry point stays a single file, `src/<subject>.mts`, until a
  second non-supplementary file has to live beside it.**
- **A supplementary file (`types.mts`, `constants.mts`, `schemas.mts`, `util.mts`) never earns a
  folder, and one serves every file beside it, per
  `docs/wiki/practices/code-quality/code-organization/modularization.md`.**
- **A module that mixes concerns becomes a folder whatever its length.**
- **A module's suite is the workspace's package-root `tests/`, mirroring `src/`, never a `tests/`
  folder inside the module.**

```text
tooling/github/src/
└── recordings/                        # a module: the entries that act on the recordings store
    ├── index.mts                      # what other modules import
    ├── arguments.mts                  # flow that two of its entries share
    ├── scripts/
    │   └── prune-recordings/          # an entry point with a flow file of its own
    │       ├── exec.mts
    │       └── report.mts             # the report printer, private to prune-recordings
    └── validation/
        └── check-recordings/          # an entry point that is wiring alone
            └── exec.mts
```

## Entry Points Are Folders Whose `exec.mts` Only Runs

- **Sort an entry point by what runs it: `validation/` holds a validator, which checks the
  repository and reports a verdict, and `scripts/` holds every other command.** A Claude Code hook
  has a folder of its own, placed by "A Hook's Logic Sits in the Module of Its Subject".
- **Every entry point is a folder, the one-line ones included, so an entry gaining its first
  declaration grows a sibling file rather than moving.**
- **`exec.mts` holds the run and nothing else: it exports nothing, declares nothing a spec needs,
  and carries no `import.meta.main` guard.** The flow a spec needs sits in sibling files, which the
  spec imports.
- **A sibling of `exec.mts` holds a part of that entry's flow alone**: the argument parser, the
  report printer, or a `main` that takes the arguments and returns the exit status.
- **A sibling never declares a function that reads the repository, scans files, compares against a
  base or formats one finding.** Each is a member of a model in `tooling/monorepo/src/model/`, per
  `docs/wiki/practices/architecture/tooling-models.md`, whatever the sibling is named.
- **Nothing outside the entry folder imports a file in it.** A flow file a second entry needs moves
  to the module root, and logic a second entry, a hook or a spec of the logic needs is a model's.

```typescript
// Correct: the entry is the run alone, it asks a model, and the spec imports report.mts beside it.
// src/recordings/scripts/prune-recordings/exec.mts
import { Repository } from '@tooling/monorepo/model';

import { printReport } from './report.mts';

printReport(Repository.current().recordings.stale);

// Disallowed: the declarations a spec imports and the run share one file, so the run hides behind a
// guard.
// src/recordings/scripts/prune-recordings/exec.mts
export const printReport = (stale: readonly Recording[]): void => {
  /* ... */
};

if (import.meta.main) {
  printReport(Repository.current().recordings.stale);
}

// Disallowed: the sibling holds the pass itself, which is a model's logic and never an entry's
// flow.
// src/recordings/scripts/prune-recordings/main.mts
export const staleRecordings = (root: string): readonly Recording[] => {
  /* ... */
};
```

## A Hook's Logic Sits in the Module of Its Subject

- **A hook's logic sits in a `hook.mts` in the `hooks/<name>/` folder of the module whose subject it
  acts on, in any of the four workspaces, and exports `hook`.**
- A hook has no entry point of its own: the runner `tooling/agents/src/hooks/exec.mts` loads `hook`
  by the hook's identifier through `tooling/agents/src/hooks/loaders.mts`, as
  `docs/wiki/practices/monorepo/scripts.md` requires.
- **`hook.mts` holds the handler alone**: it reads the payload, asks the models and returns the
  hook's decision. A decision over the repository's data is a model's method, per
  `docs/wiki/practices/architecture/tooling-models.md`.
- **Its spec calls `hook`, and the flow files only that hook uses sit beside it.**

## Config Is Declared Apart From the Code That Reads It

- **A value is config where someone would change it to change what a tool does or what a page says,
  without touching any logic.** Every other fixed value is a constant of the code that reads it.
- **A fixed value declared by a file in a module folder goes in the folder's one `constants.mts`,
  closed sets included, even where one file reads it.**
- **A table of config sits in a file named for the subject it configures, never inside a file named
  for something else.**

```typescript
// Correct: the descriptions configure a reference table, so they are declared in their own file.
// src/checks/descriptions.mts
export const CheckDescriptions = {
  eslint: 'Lints the changed files',
  prettier: 'Formats the changed files',
} as const satisfies Record<CheckTool, string>;

// Disallowed: the same table, 250 lines into the module that resolves the schedule.
// src/checks/schedule.mts
export const CheckDescriptions = {
  eslint: 'Lints the changed files',
  prettier: 'Formats the changed files',
} as const satisfies Record<CheckTool, string>;
```

## The Bootstrap Set Imports Only Built-Ins

- The bootstrap set is every file a git hook, a CI step before `yarn install`, or the guard ahead of
  a Claude Code hook runs, and every file those files reach by a static runtime import. An
  `import type` is erased at load, so it reaches nothing.
- **A file in the set imports only `node:*` and its own package's files by a relative path to the
  concern file, never through an `index.mts` and never another workspace by name.**

```typescript
// Correct, in a file the post-checkout git hook runs: a built-in and a concern file by path.
import { existsSync } from 'node:fs';

import { seedLedgerPath } from '../seeding/seed-ledger.mts';

// Disallowed, in the same file: the import resolves before the worktree has a node_modules.
import { RepoRoot } from '@tooling/lib/constants';
```

<!-- forward-ref: #3092: a lint override refusing every runtime import but node:* and a relative path in the bootstrap set -->

> **Forward reference.** Nothing lints the bootstrap set today, and a review is its only check.

## Two Checks Hold the Entry Folders

- `yarn workspaces:check` reports a `scripts/` or `validation/` folder inside a module that holds a
  loose file or an entry folder without an `exec.mts`, and an `exec.mts` outside an entry folder or
  the `hooks/` folder.
- `larder/no-external-module-entry-imports` reports a relative import of an entry folder's
  `exec.mts`, and a relative import of any other file in an entry folder from outside that folder. A
  spec is exempt, since it sits in the package-root `tests/` and imports the files beside `exec.mts`
  by design.
- Both read only a folder inside a module, so the top-level `src/scripts/` that holds the existing
  commands is not reported.

<!-- forward-ref: #3095: the hook folder shape and the module reach checks in yarn workspaces:check and larder/no-external-module-entry-imports -->

> **Forward reference.** Nothing checks what a `hooks/` folder holds, that another module is
> imported only through its `index.mts`, or that a table of config sits in `@tooling/monorepo`. The
> issue in the marker adds the hook folder shape to `yarn workspaces:check` and the module reach to
> `larder/no-external-module-entry-imports`.
