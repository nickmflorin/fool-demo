<!-- Rule-sync: df9a32abc69e -->

# Tooling Modules

This page argues why `@tooling/agents`, `@tooling/docs`, `@tooling/github` and `@tooling/monorepo`
place each file by its subject and its importers rather than by its kind, why every entry point is a
folder whose `exec.mts` only runs, and why a file run before an install imports nothing but Node's
built-ins.

The four workspaces are where the repository's own machinery lives: the Claude Code hooks, the check
schedule, the docs generators and validators, the git and GitHub plumbing, the workspace model. A
module's member files, its index and its suite are
[Modularization](../../../../code-quality/code-organization/modularization.md), and what every
tooling package carries is [Tooling Packages](./contract.md). This page adds the layout inside the
four workspaces' `src/`.

## Content

The page defines four terms, then places a file in four steps: the workspace and module its subject
picks, the folder its importers pick, the module shape it joins, and, for a file that runs, the
entry folder it gets.

### What Belongs Here

This page sets where a file sits inside the four workspaces' `src/` and what it may import by virtue
of sitting there.

### What Does Not

Three neighboring subjects have pages of their own:

- **A module's member files, its index and its suite**:
  [Modularization](../../../../code-quality/code-organization/modularization.md)
- **Whether a module should exist at all, and how deep its interface is**:
  [Module Depth](../../../../code-quality/code-organization/module-depth.md)
- **Which workspace may import which**: [Tooling Layers](../../../dependencies/tooling-layers.md)

## The Vocabulary

Four terms carry the rule, each with one meaning:

| Term          | Means                                                                                                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module        | A folder owning one subject: its models where it sits in `tooling/monorepo/src/model/`, and elsewhere the entry points that act on the subject with the flow they share. A module may hold modules of its own, shaped the same way |
| Entry point   | A folder holding `exec.mts`, the file a command or a validator runs, with the flow files only that entry uses beside it                                                                                                            |
| Config        | Declarative data someone edits to change what a tool does or what a page says, as opposed to a constant that is part of how code computes                                                                                          |
| Bootstrap set | The files read before an install, and every file their static runtime imports reach                                                                                                                                                |

## The Subject Picks the Workspace and the Module

A file is placed by what it is about, never by who calls it. A placement by caller files a module
under its most visible user. Every later caller then reaches into a file named for someone else,
which is how a corpus reader ends up inside a validator and every other module that needs it imports
a file named for one check. A placement by subject names the dependency honestly: an importer's
specifier says which subject it needs.

| The subject                                                                                           | The workspace                     |
| ----------------------------------------------------------------------------------------------------- | --------------------------------- |
| Every model, and the logic of every check, generator and hook: what it reads, derives or decides      | `@tooling/monorepo`, in its model |
| A manifest, the workspace taxonomy, the Node version floor, the CI files                              | `@tooling/monorepo`               |
| The rules model, and the source and markdown text a write gate reads                                  | `@tooling/monorepo`               |
| A `git` or `gh` call, a worktree, a checkout                                                          | `@tooling/github`                 |
| The entry point and the flow of a generator or a check of the docs                                    | `@tooling/docs`                   |
| The entry points, the hooks and the flow of the harness's own corpus: rules, skills, checks, sessions | `@tooling/agents`                 |
| A reader of a format, or a helper, that knows no workspace's subject and two or more workspaces need  | `@tooling/lib`                    |

A row that names an entry point places the entry and its flow alone. "A check of the docs" reads, at
first sight, as the whole check: its scan, its comparison and its findings beside the command that
prints them. Read that way, the table files a subject's logic in the workspace of whichever command
first ran it, which is the placement by caller the table exists to prevent. The check's entry folder
sits in `@tooling/docs`, and what the check reads, derives and decides is a member of a model in
`@tooling/monorepo`, as [Tooling Models](../../../../architecture/tooling-models.md) requires.

The dependency direction can veto the workspace, because a workspace imports only the workspaces
that list it in `workspace.dependents`. The veto rarely needs the whole file, though. A prune pass
over recordings that refuses one a live session holds needs agents' session records for one
predicate, and nothing else in it is about sessions. Keeping the pass in agents for that predicate
files recording logic under the harness and tests it against a session ledger; passing the predicate
in keeps the pass on the model that owns the recordings and lets its spec hand it a stub.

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

Where most of a file needs the other workspace's data, the file stays beside the data and calls the
other workspaces' public interfaces, since a parameter carrying half the file's input is the file in
the wrong place. A file mixing subjects is split, and each part is placed on its own.

## A File Sits at the Lowest Folder Holding Every Importer

Inside its module, a file sits at the lowest folder holding every file that imports it. The rule is
mechanical enough for a script to compute from the import graph, by design: where a file sits then
says how far it reaches, so a reader learns who may use it from the tree.

| Reach            | Imported by                     | Sits at           | Marked by                                                                                |
| ---------------- | ------------------------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| Entry-private    | One entry point                 | Inside that entry | Its folder: `scripts/<name>/`, `validation/<name>/` or `hooks/<name>/`                   |
| Module-shared    | Two or more files in one module | The module's root | Its absence from the module's `index.mts`                                                |
| Module-public    | Another module in the workspace | The module's root | A re-export in the module's `index.mts`, the one file another module imports             |
| Workspace-public | Another workspace               | The module's root | Its module's key in the `exports` map, per [Explicit Exports](../../explicit-exports.md) |

A file two modules need never moves to a neutral folder between them. A shared folder named for no
subject collects whatever two modules happened to need, and its importers' specifiers stop saying
what they depend on. The file stays with its subject and is re-exported, so a reader finds the
module's whole surface in one `index.mts`:

```text
Correct: the corpus reader stays in its module, and the other module imports it through the index.
  src/corpus/library.mts
  src/corpus/index.mts                 # re-exports readLibrary
  src/budget/measure.mts               # imports readLibrary from ../corpus/index.mts

Disallowed: the corpus reader is filed under its most visible caller, a validator.
  src/corpus/validation/validate-corpus/library.mts
```

A helper with no subject that two modules need is generic: it goes to `@tooling/lib` where it
imports nothing workspace-specific and knows no workspace's subject, and otherwise to the model
whose data it formats. What `@tooling/lib` may know is
[Tooling Models](../../../../architecture/tooling-models.md).

## A Module's Shape

A module holds the member files
[Modularization](../../../../code-quality/code-organization/modularization.md) names, each optional,
and four kinds of entry the tooling adds:

| File or folder                      | Holds                                                       |
| ----------------------------------- | ----------------------------------------------------------- |
| `<concern>.mts`                     | One concern of the subject, named for it                    |
| `<concern>/`                        | A concern of three or more files, shaped the same way       |
| `<module>/`                         | A nested module: a sub-subject with entry points of its own |
| `scripts/`, `validation/`, `hooks/` | Its commands, validators and hooks, one folder each         |

A module is a subject broad enough to hold several entry points. Filing each command in a module of
its own would give a path that names its subject twice, a
`prune-recordings/scripts/prune-recordings/` for one command, and a reader would learn nothing from
the module that the entry's folder does not already say. A subject with one concern and no entry
point stays a single file, `src/<subject>.mts`, until a second non-supplementary file has to live
beside it. A supplementary file (`types.mts`, `constants.mts`, `schemas.mts` or `util.mts`) never
earns a folder, and one serves every file beside it, as
[Modularization](../../../../code-quality/code-organization/modularization.md) argues. A concern
file outside `tooling/monorepo/src/model/` holds flow its module's entries share, never logic
characteristic of a model.

A module that mixes concerns becomes a folder whatever its length. Length is where mixing shows
first, in the files past 500 lines, but a short file holding a parser, a table and a renderer is as
hard to change one concern of as a long one. A module's suite is the workspace's package-root
`tests/`, mirroring `src/`, as every package's is.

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

An entry point is sorted by what runs it, so a reader knows from the folder whether a file reports a
verdict or does anything else: `validation/` holds a validator, and `scripts/` every other command.
A Claude Code hook has a folder of its own, `hooks/`, covered under "A Hook's Logic Sits in the
Module of Its Subject". Each module keeps its own three folders, so an entry sits beside the code it
uses rather than in a workspace-wide `src/scripts/` that groups files by kind and separates each
from its subject.

"Nothing imports an entry point" is the line the layout turns on, and a script that keeps its logic
in the same file breaks it: the spec has to import the script, so the run hides behind an
`import.meta.main` guard and a coverage pragma. An `exec.mts` that holds the run alone needs
neither, and the flow its spec reaches sits in a sibling file the spec imports. Every entry point is
a folder, the one-line ones included, so a script gaining its first declaration grows a sibling
rather than moving, and every path that names it stays true.

A sibling of `exec.mts` is where a model's logic lands by default, because the layout gives the run
a neighboring file and the writer fills it with whatever the run needs. The sibling is therefore
held to the entry's flow, as [Tooling Models](../../../../architecture/tooling-models.md) argues:

- **What a sibling holds**: a part of that entry's flow alone, which is the argument parser, the
  report printer, or a `main` that takes the arguments and returns the exit status.
- **What a sibling never holds**: a function that reads the repository, scans files, compares
  against a base or formats one finding, whatever the sibling is named. Each is a member of a model
  in `tooling/monorepo/src/model/`.
- **Where shared flow goes**: a flow file a second entry needs moves to the module root.
- **Where shared logic goes**: logic a second entry, a hook or a spec of the logic needs is a
  model's, and it never moves to the module root as a file of functions.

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

<!-- forward-ref: #3094: each workspace's coverage config excluding **/exec.mts -->

> **Forward reference.** No workspace's coverage config excludes `exec.mts` yet, and the suites hold
> 100% coverage of `src/`. Until the issue in the marker adds the exclusion, an `exec.mts` opens
> with `/* istanbul ignore file -- an entry point's run, which no spec imports. */`.

## A Hook's Logic Sits in the Module of Its Subject

A hook is code about something: a closed page, a worktree, a rule's reminder. Its logic sits in the
`hooks/<name>/` folder of the module whose subject it acts on, in whichever of the four workspaces
owns that subject, in a `hook.mts` that exports `hook`. A hook has no entry point of its own: the
runner `tooling/agents/src/hooks/exec.mts` loads `hook` by the hook's identifier through
`tooling/agents/src/hooks/loaders.mts`, as [Scripts](../../../scripts.md) describes. Its spec calls
`hook` directly, and the flow files only that hook uses sit beside it.

`hook.mts` holds the handler alone: it reads the payload, asks the models and returns the hook's
decision. A decision over the repository's data is a model's method, as
[Tooling Models](../../../../architecture/tooling-models.md) requires, so a second hook or a
validator can ask the same question.

## Config Is Declared Apart From the Code That Reads It

A value is config where someone would change it to change what a tool does or what a page says,
without touching any logic, and every other fixed value is a constant of the code that reads it. The
distinction decides where a developer looks: a table of hook descriptions, check postures or
reminder texts is edited by someone who wants to change an output, and they should not have to find
it 250 lines into a module named for something else. A fixed value declared by a file in a module
folder goes in the folder's one `constants.mts`, closed sets included, even where one file reads it,
so a reader finds the folder's fixed values in one place and a class file holds its class alone.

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

Some code runs before a checkout's packages can be trusted: the git hooks, the CI steps ahead of
`yarn install`, and the guard that decides whether a Claude Code hook may run in a worktree. A
package import there fails in a worktree with no `node_modules`, and the failure is a crash rather
than the held hook or the clear message the code exists to give. So every file those entries run,
and every file their static runtime imports reach, imports only `node:*` and its own package's files
by a relative path to the concern file. An `import type` is erased at load and reaches nothing, and
an `index.mts` is avoided because it loads every file it re-exports.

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

Two kinds of fact need a check, and they suit different checkers. The shape of an entry folder is a
property of the tree, which `yarn workspaces:check` already walks: it reports a `scripts/` or
`validation/` folder inside a module that holds a loose file or an entry folder without an
`exec.mts`, and an `exec.mts` outside an entry folder or the `hooks/` folder. The reach of an entry
is a property of an import, which `larder/no-external-module-entry-imports` reports as the import is
written: a relative import of an entry folder's `exec.mts`, and a relative import of any other file
in an entry folder from outside that folder. A spec is exempt, since it sits in the package-root
`tests/` and imports the files beside `exec.mts` by design.

Both read only a folder inside a module, so the top-level `src/scripts/` that holds the existing
commands is not reported, and neither check can fail on the current tree.

<!-- forward-ref: #3095: the hook folder shape and the module reach checks in yarn workspaces:check and larder/no-external-module-entry-imports -->

> **Forward reference.** Nothing checks what a `hooks/` folder holds, that another module is
> imported only through its `index.mts`, or that a table of config sits in `@tooling/monorepo`. The
> issue in the marker adds the hook folder shape to `yarn workspaces:check` and the module reach to
> `larder/no-external-module-entry-imports`.
