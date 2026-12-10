<!-- Rule-sync: a3f0bf4f4088 -->

# Modularization

This page argues what a module is, how to recognize one where no index file marks it, what its
folder's name says at its position, what it holds, where its suite sits, and why its imports read
differently inside and outside it. [File Names](./file-names.md) settles what each file is called
and [Browser Bundle Imports](./browser-bundle-imports.md) whether a consumer imports through the
barrel; this page governs the folder those files sit in.

## Content

"Module" is used loosely enough in JavaScript to mean nothing: a file is a module, a package is a
module, an `import` names a module. The word is worth pinning down on this page because the
repository makes three real decisions with it: a module is the unit a `tests/` folder belongs to,
the unit an `index.ts` declares a surface for, and the unit an import is relative inside of.

Fixing those three decisions to one boundary is what keeps them from drifting apart into three
different answers about where the same file's spec goes. The difficulty is that the boundary cannot
always be read off the file system, and most of this page is about what to do when it cannot.

### What Belongs Here

This page decides where a module is, what its folder's name says at its position, what it holds,
when a file becomes one, where its suite sits, what it exposes, and how its imports are written.

### What Does Not

Seven neighboring subjects are settled on other pages:

| Not this                                    | It goes here instead                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------- |
| What each file is named                     | [File Names](./file-names.md)                                              |
| Whether a consumer imports through a barrel | [Browser Bundle Imports](./browser-bundle-imports.md)                      |
| Which folders of components carry an index  | [Component Files and Folders](./component-files.md)                        |
| Where a spec goes when there is no `tests/` | [Spec Placement](../testing/spec-placement.md)                             |
| Where a package's suite sits                | [Workspace Contents](../../monorepo/structure/layout.md)                   |
| Which folder a component sits in            | [Component Placement and Naming](../../ui/components/placement.md)         |
| Which runtime loads which folder            | [Frontend Source Layout](../../monorepo/structure/apps/frontend/layout.md) |

## An Index Marks a Module, and Its Absence Never Rules One Out

The clean definition of a module is a folder with an index file: the `index.ts` exposes what a
consumer needs, everything else stays internal, and the boundary is a file anybody can open. Where
an index is allowed, that is the definition, and it is the one to reach for first.

It cannot be the only one, because the repository forbids the index in exactly the places that are
most obviously modules. A frontend's `features/<domain>/` and its `components/<group>/` carry no
index file: a barrel there re-exports components, so a route importing one of them loads every
other, and the code splitting the framework does per route stops doing anything.
[Component Files and Folders](./component-files.md) argues that rule. Nobody would say a feature
domain is not a module because of it.

So the definition is looser than one would choose, and deliberately. A module is a hyphen-case
folder whose contents serve one subject and that the code around it treats as one unit, and the rest
of this page is the set of signs that say a folder is being treated that way.

## Where a Module Is

Three positions are always modules, in every workspace, with no sign needed:

| Position             | The module                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `features/<domain>`  | One feature domain                                                                                           |
| `lib/<subject>`      | One subject of framework-agnostic logic                                                                      |
| `components/<group>` | One group of components, a [reserved bucket](../../ui/components/placement.md#the-reserved-buckets) included |

The three positions are the folders whose whole purpose is to divide a workspace into subjects, so a
child of one is a subject by construction. The api's `src/` is divided the same way: each folder
directly under `services/api/src/` is one domain, `services/api/src/<domain>/`, and that domain is
the outermost module of everything inside it.

Anywhere else, a folder is a module where it is being treated as one, and any of these is the sign:

- it carries an `index.ts`, and its parent carries none;
- it carries a `tests/` folder and sits outside every module;
- it carries the member files _What a Module Holds_ names: a `types.ts`, a `constants.ts`, a
  `util.ts`.

The second clause of the first sign matters. An `index.ts` whose parent also carries one is a
submodule's, and the module is further up.

The second sign carries a clause for the same reason. A `tests/` folder marks a module only where it
sits outside every module, because a sign that a nested suite satisfies would let any sub-folder
legitimize its own suite: a domain's `constants/`, `errors/`, `utils/`, `controllers/`, `services/`
or `dto/` would grow a `tests/`, count as a module for having it, and so escape the rule that its
suite is never nested. Such a sub-folder is never a module because it holds a `tests/` folder; that
`tests/` is the nested suite _One `tests/` at the Outermost Module, Never Nested_ disallows.

## Siblings Are Modules Together

A loose definition would be unusable if every folder had to be argued on its own. What makes it
workable is that modules are assigned by a developer, and the assignment holds across a folder:
whether a folder's child folders are modules is decided once, for the folder, and every child folder
follows it.

Where `server/billing/` and `server/sessions/` are each treated as a module, a new `server/larder/`
is a module too, created with the same shape, whatever it holds on its first day:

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

`server/larder/` is the folder that costs something. A consumer imports `~/server/billing` and
`~/server/sessions` through their indexes and then has to reach into `~/server/larder/load-larder`
for the third, so the one folder that skipped the shape is the one every caller has to know about.

The sibling rule binds folders. A file at the parent's root beside them is governed by whatever
governs that parent: a component at the root of `components/`, where no group is earned, is correct,
and [Feature Anatomy](../../monorepo/structure/ui-workspaces/features.md) says so.

So read the siblings before creating a folder. A parent whose child folders disagree is migration
debt, and the new one follows the majority rather than adding a third shape.

## A Module Folder's Name Is Read From Its Parent Down

A module folder's name says what the folder holds at the position it sits, read from the module
around it rather than from the root alone. A reader takes a path one segment at a time, and each
segment narrows the one before it: `invoices/reminders/` holds the reminders of invoices, because
the parent has already named invoices. A general name directly under a broad root skips that
narrowing. Under a root that spans many subjects, `reminders/` could hold the reminders of any of
them, so its name tells a reader nothing until they open the folder.

The test reads the folder's path from its parent down. Where the name could fairly hold the same
thing for another subject of that parent, it is too general for its position, and the folder moves
under the subject module whose name gives it its meaning:

```text
Correct: read from its parent down, the folder holds invoice reminders.
  src/core/invoices/reminders/
  src/core/appointments/

Disallowed: directly under the broad root, `reminders/` could hold invoice or appointment reminders.
  src/core/reminders/
  src/core/invoices/
  src/core/appointments/
```

The fix is the move rather than a longer name. A root-level `invoice-reminders/` makes the name
carry the subject the path would carry, and leaves the root a flat list a reader sorts by prefix,
while under its subject the folder keeps its short name beside the subject's other parts. The move
runs through `yarn move:paths <from> <to>`, which repoints every importer in the same change, so the
folder's place is corrected without a hand edit per import. This section governs a folder by its
place, and [Name Specificity](./name-specificity.md) governs an exported declaration's name by its
exposure.

## What a Module Holds

A module holds a fixed set of member files, each named for the kind of thing it holds:

```text
lib/localization/
├── index.ts           # named re-exports, and no logic of its own — where an index is allowed
├── types.ts           # the types the module's declarations name
├── constants.ts       # the module's fixed values
├── util.ts            # the module's helpers
└── tests/             # the module's whole suite
```

The names are fixed for one reason: a reader knows where a kind of thing sits before opening the
folder, and an author adding a constant never has to decide where constants go. Each member has one
name as a file, one as a folder once it is plural, and a set of modules it is available to:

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

Every member is optional. A module declares the ones it has and never an empty file for the ones it
does not: a `constants.ts` exporting nothing is a file every reader opens once and then remembers to
skip, which is worse than its absence.

A member folder (`types/`, `util/`, `context/`) carries an `index.ts` of its own, in a frontend as
much as in a package. A member folder's index is not the barrel the component rules refuse, and the
difference is what it re-exports: it names functions, hooks and types, which a bundler drops when
unused, while a component group's index names components, each of which drags its markup, its styles
and its own imports along. The first is a convenience and the second is a bundle.

Hooks are always a folder. What one file in it exports is [Hook Files](./hooks/hook-files.md), and
whether the folder carries an `index.ts` is [Hook Barrels](./hooks/hook-barrels.md), because a hook
can import a heavy dependency. A `hooks.ts` holding several is the file that grows without a place
to split, because each hook is its own unit with its own spec, and
[one spec file per tested unit](../testing/spec-structure.md) wants one source file to name.

No other member is a directory until it holds more than one file. `util.ts` becomes `util/` once
there are several files of helpers, and `types.ts` becomes `types/` the same way. The shape to avoid
is the other direction: a `util/` folder holding a single file behind an index, where the folder and
the index both exist to organize something that is not yet plural, and a reader opens three files to
reach one function.

### A Module's Zod Schemas Share One `schemas.ts`

A module that declares zod schemas holds all of them in one `schemas.ts` at the module folder's
root, and never in a file named for a single schema. The building blocks a schema is composed from
sit in the same file, unexported unless a consumer outside the file reads them. The one exception is
a schema factory that more than one schema module composes, which may sit in a hyphen-case module of
its own beside `schemas.ts`, exported for those schemas.

```text
Correct: the module's schemas share one file at its root.
  packages/scoring/src/models/openai-compatible/schemas.ts

Disallowed: each schema has a file named for it.
  packages/scoring/src/models/openai-compatible/chat-completion-schema.ts
  packages/scoring/src/models/openai-compatible/embeddings-schema.ts
```

The fixed name is the same argument the other members make: a reader looking for what a module
accepts opens `schemas.ts` without first learning what its author called each schema, and an author
adding a schema never decides where it goes. A file per schema defeats both, and it scatters a
family of schemas that share their parts. A chat-completion schema and an embeddings schema both
compose the same message and usage shapes, and in separate files those shapes either get exported
only so the sibling can import them, or get declared twice and drift. In one file the shared shapes
stay private to it, so the module's public surface is the schemas a consumer reads and nothing else.

The schemas do not become a `schemas/` folder, because a schema is a declaration rather than a unit
with its own spec; the file is long when the module has many, and length is not the trigger for a
split. Two layouts already require the same file for their own modules:
[Frontend Source Layout](../../monorepo/structure/apps/frontend/layout.md) places a domain's schemas
at `domain/<module>/schemas.ts`, and
[API Contract Layout](../../workspaces/packages/api-contract/layout.md) places them at
`contracts/<domain>/schemas.ts`.

### A File and a Folder Never Share a Name

A file and a folder never share a name at the same level, whatever either holds. The pair names one
subject twice and leaves a reader to work out which half is the module, and it is the shape a single
file takes when it grows parts without becoming the folder
[A File Becomes a Module When Related Files Join It](#a-file-becomes-a-module-when-related-files-join-it)
asks for: the parts go into a folder, and the file stays beside it rather than moving in. Once a
file named for a subject needs parts beside it, the file moves into the folder.

The one exception is a name a framework fixes. React Router reads a frontend's route configuration
from `app/routes.ts`, and the route modules conventionally sit in `app/routes/` beside it, so the
pair is the framework's and not a module that failed to move.

### A Runnable Module Names the File That Runs: `exec.ts` or `hook.ts`

A runnable module that moves into its folder takes a fixed name for the file that runs, decided by
how it runs:

- **`exec.ts`** is a script: the file that runs something at module scope when it loads, such as
  `if (import.meta.main) { process.exitCode = await main(); }` at its foot. The name says what
  loading the file does, so nothing that only exports is ever called `exec.ts`.
- **`hook.ts`** is the function a hook runs. It runs nothing on load; the hook runner loads it by
  the hook's identifier and calls it, so a hook has no entry point of its own.

The folder's name already says what the module is, so the file that runs needs a name that says only
its role, and every runnable module then opens on the same file: a reader looking for what a hook
does opens `hook.ts` without first learning what its author called the function, and a reader
looking for what a script does on load opens `exec.ts`. The module's other parts, its schemas, types
and helpers, sit beside it. Where a workspace writes its modules as `.mts`, as the tooling
workspaces do, every member takes that extension:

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

A hook has no entry point of its own. One runner, registered in the tooling workspaces' hook
registry, loads `hook.ts` by the hook's identifier, as
[the tooling package contract](../../monorepo/structure/packages/tooling/contract.md) describes.

## A Module Exposes Only What Its Consumers Need

Where a module carries an `index.ts`, the index re-exports what a consumer outside the module is
meant to use, and nothing else. A helper only the module's own files call stays out of it.

```typescript
// Correct: lib/localization/index.ts names the module's public surface.
export { resolveLocale } from './resolve-locale';
export type { Locale } from './types';

// Disallowed: everything the folder holds, so the module has no inside.
export * from './resolve-locale';
export * from './util';
export * from './constants';
```

The index is the only place a module gets to say what it is for. One that re-exports everything
declares no boundary: every internal is a public API the moment it is written, none can be renamed
without checking the repository for callers, and the module can never be reorganized from the
inside. The narrow index is what makes the inside cheap to change.

The index holds re-exports and nothing else: no declaration, no import, no side effect. A
declaration written into the index is one a reader finds only by opening the module's surface, and a
module whose surface and implementation are one file cannot say which of its parts are internal. A
subject with nothing beside it to re-export has no surface to separate, so it is a file named for
itself (`localization.ts`) rather than a folder whose `index.ts` is the implementation.

```typescript
// Disallowed: lib/localization/index.ts declares what it should re-export.
export const resolveLocale = (request: Request): Locale => {
  /* ... */
};

// Correct: the declaration has a file of its own, and the index names it.
export { resolveLocale } from './resolve-locale';
```

`larder/barrel-exports-only` holds an index to re-exports, assigned at `error` in the shared ESLint
configuration every workspace extends, because an index with logic of its own is wrong in every
workspace alike. It reads the file name rather than a glob, so it reaches every TypeScript `index`
module the lint does. An augmentation a barrel has to bring into the program (a `declare module`
that widens a library's types) is re-exported with nothing named, `export {} from './augmentation'`.
That puts the file in every consumer's program as a side-effect import would, while the barrel stays
a list of re-exports.

Where no index is allowed, the same restraint is a habit rather than a file. A feature's
`util/format-duration.ts` is importable by path from anywhere in the application, and the question
to ask before importing it from another feature is the one the index would have answered: was this
meant to be used from outside?

## A Submodule Is a Module Inside a Module

A module may hold submodules. Under the index definition that is a folder with an `index.ts` inside
a folder with one: `integrations/auth0/index.ts` and `integrations/auth0/client/index.ts` are a
module and its submodule, and nothing is wrong with that. A submodule is held to everything on this
page (the member names, the narrow surface, the relative imports) with one exception: it never
carries a `tests/` folder of its own. How the parent's index re-exports it is
[Submodule Exports](./submodule-exports.md).

## One `tests/` at the Outermost Module, Never Nested

A module's suite is one `tests/` folder at the root of the outermost module. A `tests/` folder
inside a submodule, or inside any sub-folder of a module, is disallowed; the specs funnel up.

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

The api takes the same shape at its domain folder, the outermost module there, so a source folder
inside the domain holds no suite of its own:

```text
Correct: the domain folder holds the one suite, subdivided by source folder.
  services/api/src/room/tests/services/room.service.spec.ts
  services/api/src/room/tests/utils/room-name.util.spec.ts

Disallowed: a source folder inside the domain holds a second suite.
  services/api/src/room/services/tests/room.service.spec.ts
  services/api/src/room/utils/tests/room-name.util.spec.ts
```

A sub-folder under `tests/` mirrors the source folder it covers and takes its name. It is one suite
subdivided, never a second suite, and it is earned by the number of specs: a couple stay flat,
because a folder holding two files is a click that buys nothing.

Two things break under a nested suite, and both are about the question a reader actually asks.

"Is this module tested?" stops being a single listing. Under one `tests/` it is one directory to
open; under nested suites it is a search, and a sub-folder whose specs were never written looks
exactly like one whose specs are somewhere else.

And a spec starts moving for reasons unrelated to what it asserts. A component moved from the root
of `components/` into a sub-group has not changed behavior, but under a nested layout its spec
changes directory too, so the diff of a pure move includes test files, and a reviewer has to read
them to confirm nothing changed.

### A Package's Suite Is at the Package Root, Whatever Its Modules

A package is the exception to where the suite sits, and never to the nesting. Its suite is the one
package-root `tests/` that [Workspace Contents](../../monorepo/structure/layout.md) places beside
`src/`, and argues for from the emit, so a module under a package's `src/` carries no `tests/` at
all. A module-level `tests/` belongs to an app. The package-root `tests/` is still one suite
subdivided along the source tree: `tests/datetimes/` holds the suite of `src/datetimes/`, so "is
this tested?" is still answered by one directory.

An app is deployed rather than imported, so nothing consumes its output as a library and the
trade-off runs the other way. A frontend's bundler follows imports from an entry point, so a spec
nothing imports never reaches the output wherever it sits; a service that compiles with `tsc` keeps
its specs out through the excludes of its build config, which
[Workspace TypeScript Configuration](../../monorepo/structure/typescript.md) states. Either way the
suite can live beside the module it covers, where a reader working in that module finds it.

Where a spec goes when a module has no `tests/` folder at all, and when a module's existing specs
are colocated, is [Spec Placement](../testing/spec-placement.md).

## A File Becomes a Module When Related Files Join It

A single file stays a single file. It becomes a module when a second **non-supplementary** file has
to live beside its subject, one that relates to it more than it relates to the files around it. A
supplementary file is a `types`, `constants`, `schemas` or `util` file: it serves the files beside
it and holds no subject of its own, so it never earns a module.

A `types` file is flexible on purpose: it holds the types and whatever is bound to them, the enums
and frozen sets that declare them, the type guards that narrow to them and the literal constants
they describe, so that a reader finds a guard beside the type it narrows to. A `util` file is the
opposite end: it holds generic helpers that stand alone and carry no associated type or other logic,
and a type guard never goes there.

A supplementary file serves every file in its folder. One `types.ts` holds the types of all of them,
one `constants.ts` their constants, and a folder carries one of each rather than a set per file. A
folder created per single-file subject repeats the same supplementary files in every folder and
makes a reader open an `index.ts` and a `types.ts` to reach one declaration.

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

What earns a submodule is a group of non-supplementary files that relate to each other more than to
the files around them. Three class files, where a base class and two classes extending it each sit
in a file of their own, are one subject in three files, and the folder gives that subject a single
interface. Its supplementary files then serve those three alone.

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

Length is deliberately not the trigger, because length is what people reach for and it does not
correlate with the thing that matters. A long file holding one subject is a long file, and splitting
it produces two files a reader now has to hold open together.

## A Folder Is Created Only for More Than One Non-Supplementary File

A file is preferred to a folder. A folder earns its place when it holds more than one
non-supplementary file, or when related non-supplementary files are already planned for it in the
same change, and a supplementary file never counts toward that number. It is never created to hold
one such file, whether or not an `index.ts` re-exports it and supplementary files sit beside it. In
that shape the folder and the index both organize something that is not yet plural, and a reader
opens several files to reach one declaration. The index also fails the deletion test in
[Module Depth](./module-depth.md): deleting it makes nothing reappear for the folder's callers.

```text
Disallowed: a folder of one file, whose index only re-exports it.
  lib/localization/index.ts
  lib/localization/resolve-locale.ts

Correct: the file, named for the subject.
  lib/localization.ts
```

A folder found in that shape is flattened in the change that touches it. The folder's name becomes
the file's, so no file name repeats its folder's and no operation name has to be invented to avoid
the repeat, and the spec follows as `localization.test.ts` in the suite beside the others. A
consumer's import is unchanged, because `~/lib/localization` resolves to the file as it resolved to
the folder. A package's `exports` key targets the file's output instead of a folder's `index`, as
[Reusable Packages](../../monorepo/structure/packages/reusable/contract.md) shows.

Two neighbors can look like reasons to keep the folder, and neither is one. A sibling that is a
module does not require a folder of its own:
[Siblings Are Modules Together](#siblings-are-modules-together) binds folders that earned their
shape, so a one-file subject beside them stays a file. Files that might be added later do not count
as planned files either. The second file creates the folder, and the change that adds it moves the
first file in, which costs one move at the moment the structure becomes true rather than a folder
that is wrong until then.

## Imports Are Relative Inside a Module, and Absolute Between Modules

The boundary an import crosses is the module's, and a submodule sits inside its parent, so a file in
a submodule shares the parent's side of it. [Relative Imports](./relative-imports.md) states the
rule written in terms of that boundary (relative inside it, the alias across it) along with how the
specifier is written and where `import-x/order` places each form. What this page contributes is the
boundary.

The relative-import rule's value is entirely in the boundary being real. It works by making a
module's edge visible in its import block with no path to resolve (a relative specifier says "this
is mine", an aliased one says "this belongs to somebody else"), and a reader scanning the top of a
file learns which of its dependencies are internal. A folder that is not a module has no edge to
mark, so there is nothing for the distinction to carry, and applying it there produces a
`~/`-versus-`./` split that means nothing at all.

## The Server Half Is Not a Module of the UI

In a workspace with a server half, what makes two things one module is the runtime that loads them,
not the subject they share. A module the browser loads and a module only the server loads are two
modules even where they are about the same thing, and
[Frontend Source Layout](../../monorepo/structure/apps/frontend/layout.md) describes the folders
they sit in.

The index is what makes the split by runtime concrete rather than theoretical. An `index.ts`
re-exporting a server module beside a browser one means a consumer of either pulls both into its
graph, so a value read from the environment at module scope in the server half is evaluated in the
client bundle, and a secret reaches the browser through an import nobody wrote.
