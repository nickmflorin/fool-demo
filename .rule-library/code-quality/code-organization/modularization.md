---
description:
  'A module is a hyphen-case folder treated as one unit: recognized by position or by what its
  siblings are, named for what it holds as read from the module around it, holding a fixed set of
  member files and one tests/ folder at the outermost module, exposing only what its consumers need,
  with relative imports inside it and the alias between modules'
paths:
  - '**/*.<typescript>'
select:
  acts: ['plan', 'design-document']
  design-units: ['code-block', 'tree']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/barrel-exports-only']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.modules']
  - type: 'hold'
    severity: 'warn'
    when:
      'adding, renaming, moving, deleting, splitting or reorganizing a file or folder, or the code
      in one'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/code-organization/modularization.md -->

# Modularization

A **module** is a hyphen-case folder whose contents serve one subject and that the code around it
treats as one unit. It is the unit a file graduates into once it has grown parts, the unit a
`tests/` folder belongs to, and the unit an import is relative inside of.

What each file is called is set by
`docs/wiki/practices/code-quality/code-organization/file-names.md`, and whether a consumer imports
through a barrel by `docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`.
This rule governs where a module is, what its folder's name says at its position, what it holds and
when a file becomes one.

## An Index Marks a Module, and Its Absence Never Rules One Out

Where an index file is allowed, a module is the folder whose `index.ts` exposes what its consumers
need and keeps everything else internal. That is the definition to reach for first, and never the
only one: a frontend's `features/<domain>/` and `components/<group>/` carry no index file
(`docs/wiki/practices/code-quality/code-organization/component-files.md`) and are modules all the
same, so a module is recognized by the signs below and never by the index alone.

## Where a Module Is

- **Three positions are always modules, in every workspace, and the table below lists them.**

| Position             | The module                                          |
| -------------------- | --------------------------------------------------- |
| `features/<domain>`  | One feature domain                                  |
| `lib/<subject>`      | One subject of framework-agnostic logic             |
| `components/<group>` | One group of components, a reserved bucket included |

- **In the api, each folder directly under `services/api/src/` is a module too: one domain,
  `services/api/src/<domain>/`, is the outermost module of everything inside it.**
- **Anywhere else, a folder is a module where it is being treated as one.** Any of these is the
  sign:
  - it carries an `index.ts`, and its parent carries none;
  - it carries a `tests/` folder and sits outside every module;
  - it carries the member files below: a `types.ts`, a `constants.ts`, a `util.ts`.
- **A sub-folder of a module, such as its `constants/`, `errors/`, `utils/`, `controllers/`,
  `services/` or `dto/`, is never a module because it holds a `tests/` folder.** That `tests/` is
  the nested suite the section on one `tests/` below disallows.

## Siblings Are Modules Together

- **Whether a folder's child folders are modules is decided once, for the folder, and every child
  folder follows it.** Where `server/billing/` and `server/sessions/` are each treated as a module,
  a new `server/larder/` is a module too, created with the same shape, whatever it holds on its
  first day.

```text
Correct: the new sibling folder takes the shape its siblings have.
  server/billing/index.ts
  server/sessions/index.ts
  server/larder/index.ts

Disallowed: a sibling folder without the sign its siblings carry.
  server/billing/index.ts
  server/sessions/index.ts
  server/larder/load-larder.ts
```

This binds folders. A file at the parent's root beside them is governed by whatever governs that
parent: a component at the root of `components/`, where no group is earned, is correct.

- **Read the siblings before creating a folder.**
- **A parent whose child folders disagree is migration debt, and the new one follows the majority
  rather than adding a third shape.**

## A Module Folder's Name Is Read From Its Parent Down

- **A module folder's name says what the folder holds at the position it sits, read from the module
  around it, never from the root alone.**
- **A general name directly under a broad root is too general for its position, and the folder moves
  under the subject module whose name gives it its meaning.** Under a root that spans many subjects,
  `reminders/` could hold the reminders of any of them, so it tells a reader nothing.
- **The test: read the folder's path from its parent down, and where the name could fairly hold the
  same thing for another subject of that parent, it is too general for its position.**

```text
Correct: read from its parent down, the folder holds invoice reminders.
  src/core/invoices/reminders/
  src/core/appointments/

Disallowed: directly under the broad root, `reminders/` could hold invoice or appointment reminders.
  src/core/reminders/
  src/core/invoices/
  src/core/appointments/
```

- **The move repoints every importer in the same change, through `yarn move:paths <from> <to>`.**
- **This section governs a folder by its place, and
  `docs/wiki/practices/code-quality/code-organization/name-specificity.md` governs an exported
  declaration's name by its exposure.**

## What a Module Holds

```text
lib/localization/
├── index.ts           # named re-exports, and no logic of its own — where an index is allowed
├── types.ts           # the types the module's declarations name
├── constants.ts       # the module's fixed values
├── util.ts            # the module's helpers
└── tests/             # the module's whole suite
```

- **The names are fixed, so a reader knows where a kind of thing sits before opening the folder.**

| Holds                | As one file      | As a folder, once plural | Available to                          |
| -------------------- | ---------------- | ------------------------ | ------------------------------------- |
| The module's surface | `index.ts`       | -                        | Every module an index is allowed in   |
| A script run on load | `exec.ts`        | -                        | A module that is a script             |
| A hook's function    | `hook.ts`        | -                        | A module a hook runs                  |
| Types                | `types.ts`       | `types/`                 | Every module                          |
| Fixed values         | `constants.ts`   | -                        | Every module                          |
| Error classes        | `errors.ts`      | `errors/`                | Every module declaring an error class |
| Schemas              | `schemas.ts`     | -                        | Every module declaring zod schemas    |
| Helpers              | `util.ts`        | `util/`                  | Every module                          |
| Hooks                | Never `hooks.ts` | `hooks/`                 | `features/` and `components/` modules |
| Context              | `context.ts`     | `context/`               | `features/` and `components/` modules |
| The suite            | -                | `tests/`                 | An app's outermost modules            |

- **Every member is optional.** A module declares the ones it has and never an empty file for the
  ones it does not.
- **A member folder (`types/`, `util/`, `context/`) carries an `index.ts` of its own, in a frontend
  as much as in a package.**
  - **It re-exports functions, hooks and types, never components, so it is not the barrel the
    component rules refuse.**
- **Hooks are always a folder.** What one file in it exports is
  `docs/wiki/practices/code-quality/code-organization/hooks/hook-files.md`, and whether the folder
  carries an `index.ts` is
  `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.
- **Nothing else is a directory until it holds more than one file: `util.ts` becomes `util/` once
  several files of helpers exist, and `types.ts` becomes `types/` the same way.** A `util/` folder
  holding one file is the shape to avoid.

A module that declares zod schemas holds them in one `schemas.ts`, which never becomes a folder:

- **Every zod schema the module declares lives in `schemas.ts`, at the module folder's root.**
- **A schema never gets a file named for it, such as `chat-completion-schema.ts`.**
- **The building blocks a schema is composed from sit in the same file, unexported unless a consumer
  outside the file reads them.**
- **One exception: a schema factory that more than one schema module composes may sit in a
  hyphen-case module of its own beside `schemas.ts`, exported for those schemas.**

```text
Correct: the module's schemas share one file at its root.
  packages/scoring/src/models/openai-compatible/schemas.ts

Disallowed: each schema has a file named for it.
  packages/scoring/src/models/openai-compatible/chat-completion-schema.ts
  packages/scoring/src/models/openai-compatible/embeddings-schema.ts
```

- **A file and a folder never share a name at the same level, whatever either holds: once a file
  named for a subject needs parts beside it, the file moves into the folder.** The one exception is
  a name a framework fixes, such as React Router's `app/routes.ts` beside `app/routes/`.

A runnable module that moves into its folder takes a fixed name for the file that runs:

- **`exec.ts` is a script: the file that runs something at module scope when it loads, such as
  `if (import.meta.main) { process.exitCode = await main(); }` at its foot.** Nothing else is
  `exec.ts`.
- **`hook.ts` is the function a hook runs, which the hook runner loads by the hook's identifier and
  calls.** A hook has no entry point of its own, and it runs nothing on load.

- **Where a workspace writes its modules as `.mts`, every member takes that extension.**

```text
Correct: the folder is named for the hook, and hook.mts holds the function the hook runs.
  src/hooks/session-audit/hook.mts
  src/hooks/session-audit/schemas.mts

Disallowed: the module's file sits beside the folder that holds its parts.
  src/hooks/session-audit.mts
  src/hooks/session-audit/schemas.mts
```

```text
Correct: the folder is named for the script, and exec.mts runs it on load.
  src/scripts/export-sessions/exec.mts
  src/scripts/export-sessions/schemas.mts

Disallowed: the script's file sits beside the folder that holds its parts.
  src/scripts/export-sessions.mts
  src/scripts/export-sessions/schemas.mts
```

## A Module Exposes Only What Its Consumers Need

- **Where a module carries an `index.ts`, the index re-exports what a consumer outside the module is
  meant to use, and nothing else.** A helper only the module's own files call stays out of it.

```typescript
// Correct: lib/localization/index.ts names the module's public surface.
export { resolveLocale } from './resolve-locale';
export type { Locale } from './types';

// Disallowed: everything the folder holds, so the module has no inside.
export * from './resolve-locale';
export * from './util';
export * from './constants';
```

- **An index holds re-exports of the files beside it and nothing else: no declaration, no import, no
  side effect.**
- **A subject with nothing beside it to re-export is a file named for itself, `localization.ts`,
  never `localization/index.ts` holding the implementation.**

```typescript
// Disallowed: lib/localization/index.ts declares what it should re-export.
export const resolveLocale = (request: Request): Locale => {
  /* ... */
};

// Correct: the declaration has a file of its own, and the index names it.
export { resolveLocale } from './resolve-locale';
```

`larder/barrel-exports-only`, assigned at `error` in the shared base, reports any other statement in
a TypeScript `index` module.

- **An augmentation a barrel has to bring into the program is re-exported with nothing named,
  `export {} from './augmentation'`, rather than imported for its side effect.**

## A Submodule Is a Module Inside a Module

A module may hold submodules. Under the index definition that is a folder with an `index.ts` inside
a folder with one: `integrations/auth0/index.ts` and `integrations/auth0/client/index.ts` are a
module and its submodule.

- **A submodule is held to everything on this page except that it never carries a `tests/` folder of
  its own.** How the parent's index re-exports it is
  `docs/wiki/practices/code-quality/code-organization/submodule-exports.md`.

## One `tests/` at the Outermost Module, Never Nested

- **A module's suite is one `tests/` folder at the root of the outermost module.**
- **A `tests/` folder inside a submodule, or inside any sub-folder of a module, is disallowed: the
  specs funnel up.**

```text
Disallowed: a second suite inside the submodule.
  integrations/auth0/
  ├── tests/
  ├── constants.ts
  └── adapters/
      ├── index.ts
      └── tests/

Correct: one suite, subdivided where the submodule has many specs.
  integrations/auth0/
  ├── tests/
  │   ├── client.test.ts
  │   └── adapters/
  │       ├── saml.test.ts
  │       └── oidc.test.ts
  ├── constants.ts
  └── adapters/
      └── index.ts

Correct: one suite, flat where the submodule has a couple.
  integrations/auth0/
  ├── tests/
  │   ├── client.test.ts
  │   └── saml.test.ts
  ├── constants.ts
  └── adapters/
      └── index.ts
```

```text
Correct: in the api, the domain folder holds the one suite, subdivided by source folder.
  services/api/src/room/tests/services/room.service.spec.ts
  services/api/src/room/tests/utils/room-name.util.spec.ts

Disallowed: a source folder inside the domain holds a suite of its own.
  services/api/src/room/services/tests/room.service.spec.ts
  services/api/src/room/utils/tests/room-name.util.spec.ts
```

- **A sub-folder under `tests/` mirrors the source folder it covers and takes its name.**
  - **It is one suite subdivided, never a second suite, and it is earned by the number of specs: a
    couple stay flat.**
- **A package is the exception to where the suite sits, and never to the nesting.** Its suite is the
  one package-root `tests/` that `docs/wiki/practices/monorepo/structure/layout.md` places beside
  `src/`, so a module under a package's `src/` carries no `tests/` at all. A module-level `tests/`
  belongs to an app.

Where a spec goes when a module has no `tests/` folder yet is
`docs/wiki/practices/code-quality/testing/spec-placement.md`.

## A File Becomes a Module When Related Files Join It

- **A single file stays a single file.**
- **It becomes a module when a second non-supplementary file has to live beside its subject, one
  that relates to it more than it relates to the files around it.**
- **A supplementary file is a `types`, `constants`, `schemas` or `util` file, and it never earns a
  module.**
- **A supplementary file serves the files beside it in the folder, so one file holds the types, one
  the constants, one the schemas and one the helpers of every file in that folder, rather than one
  set per file.**
- **A `types` file holds the types and what is bound to them: the enums and frozen sets that declare
  them, the type guards that narrow to them and the literal constants they describe.**
- **A `util` file holds generic helpers that stand alone and carry no associated type or other
  logic, and a type guard never goes there.**
- **A folder holding one non-supplementary file is flattened: the file moves up beside its siblings,
  and its types, constants, schemas and helpers join the folder's own supplementary files.**

```text
Correct: each subject is one file, and the supplementary files serve all of them.
  lib/localization/
  ├── resolve-locale.ts
  ├── format-date.ts
  ├── types.ts
  └── constants.ts

Disallowed: a folder per single-file subject, each carrying supplementary files of its own.
  lib/localization/
  ├── resolve-locale/
  │   ├── index.ts
  │   ├── resolve-locale.ts
  │   └── types.ts
  └── format-date/
      ├── index.ts
      ├── format-date.ts
      └── types.ts
```

- **A subject with several non-supplementary files that relate to each other more than to the others
  is a submodule.**
- **Each of those files holds one class or one subject, and the submodule's own supplementary files
  serve them alone.**

```text
Correct: three class files that extend one another relate to each other, so they are a module.
  lib/composed-review/
  ├── index.ts
  ├── base-composed-review.ts
  ├── draft-composed-review.ts
  ├── live-composed-review.ts
  └── types.ts

Disallowed: one class in a folder only so that its types file has somewhere to live.
  lib/composed-review/
  ├── index.ts
  ├── composed-review.ts
  └── types.ts
```

- **Length is not the trigger.**

## A Folder Is Created Only for More Than One Non-Supplementary File

- **Prefer a file to a folder.**
- **A folder is created when it holds more than one non-supplementary file, or when related
  non-supplementary files are already planned for it in the same change.**
- **A supplementary file never counts toward that number.**
- **A folder is never created to hold one non-supplementary file, with or without an `index.ts` that
  re-exports it and supplementary files of its own.**
- **A folder holding one non-supplementary file is flattened into the file, named for the subject,
  in the change that touches it, and its supplementary files join the parent's.**
- **The folder's name becomes the file's, and the spec follows as `localization.test.ts` in the
  suite, in no folder of its own.**
- **A consumer's import is unchanged: `~/lib/localization` resolves to the file as it did to the
  folder, and a package's `exports` key targets the file's output.**
- **A sibling module is not a reason for a folder: the sibling rule above binds folders that earned
  their shape.**
- **Files that might come later are not planned files.** The second file creates the folder, and the
  change that adds it moves the first file in.

```text
Disallowed: a folder of one file, whose index only re-exports it.
  lib/localization/index.ts
  lib/localization/resolve-locale.ts

Correct: the file, named for the subject.
  lib/localization.ts
```

## Imports Are Relative Inside a Module, and Absolute Between Modules

The boundary an import crosses is the module's, and a file in a submodule shares its parent's side
of it. `docs/wiki/practices/code-quality/code-organization/relative-imports.md` states the rule
written in terms of that boundary (relative inside it, the alias across it), how the specifier is
written and where `import-x/order` places each form.

## The Server Half Is Not a Module of the UI

In a workspace with a server half, a module is decided by which runtime loads it rather than by what
it is about.

- **A module the browser loads and a module only the server loads are two modules even where they
  name one subject, and an `index.ts` never re-exports one beside the other.**

The frontend layout they sit in is `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
