<!-- Generated from .rule-library/code-quality/code-organization/modularization.md by `yarn rules:build` — edit the library file, never this one. Rule body: a3f0bf4f4088 -->

# Modularization

A **module** is a hyphen-case folder whose contents serve one subject and that the code around it
treats as one unit. It is the unit a file graduates into once it has grown parts, the unit a
`tests/` folder belongs to, and the unit an import is relative inside of.

What each file is called is set by
`docs/wiki/practices/code-quality/code-organization/file-names.md`, and whether a consumer imports
through a barrel by `docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`.
This rule governs where a module is, what its folder's name says at its position, what it holds and
when a file becomes one.

## Where a Module Is
- **Three positions are always modules, in every workspace, and the table below lists them.**
- **In the api, each folder directly under `services/api/src/` is a module too: one domain, `services/api/src/<domain>/`, is the outermost module of everything inside it.**
- **Anywhere else, a folder is a module where it is being treated as one.**
- **A sub-folder of a module, such as its `constants/`, `errors/`, `utils/`, `controllers/`, `services/` or `dto/`, is never a module because it holds a `tests/` folder.**

## Siblings Are Modules Together
- **Whether a folder's child folders are modules is decided once, for the folder, and every child folder follows it.**
- **Read the siblings before creating a folder.**
- **A parent whose child folders disagree is migration debt, and the new one follows the majority rather than adding a third shape.**

## A Module Folder's Name Is Read From Its Parent Down
- **A module folder's name says what the folder holds at the position it sits, read from the module around it, never from the root alone.**
- **A general name directly under a broad root is too general for its position, and the folder moves under the subject module whose name gives it its meaning.**
- **The test: read the folder's path from its parent down, and where the name could fairly hold the same thing for another subject of that parent, it is too general for its position.**
- **The move repoints every importer in the same change, through `yarn move:paths <from> <to>`.**
- **This section governs a folder by its place, and `docs/wiki/practices/code-quality/code-organization/name-specificity.md` governs an exported declaration's name by its exposure.**

## What a Module Holds
- **The names are fixed, so a reader knows where a kind of thing sits before opening the folder.**
- **Every member is optional.**
- **A member folder (`types/`, `util/`, `context/`) carries an `index.ts` of its own, in a frontend as much as in a package.**
- **It re-exports functions, hooks and types, never components, so it is not the barrel the component rules refuse.**
- **Hooks are always a folder.**
- **Nothing else is a directory until it holds more than one file: `util.ts` becomes `util/` once several files of helpers exist, and `types.ts` becomes `types/` the same way.**
- **Every zod schema the module declares lives in `schemas.ts`, at the module folder's root.**
- **A schema never gets a file named for it, such as `chat-completion-schema.ts`.**
- **The building blocks a schema is composed from sit in the same file, unexported unless a consumer outside the file reads them.**
- **One exception: a schema factory that more than one schema module composes may sit in a hyphen-case module of its own beside `schemas.ts`, exported for those schemas.**
- **A file and a folder never share a name at the same level, whatever either holds: once a file named for a subject needs parts beside it, the file moves into the folder.**
- **`exec.ts` is a script: the file that runs something at module scope when it loads, such as `if (import.meta.main) { process.exitCode = await main(); }` at its foot.**
- **`hook.ts` is the function a hook runs, which the hook runner loads by the hook's identifier and calls.**
- **Where a workspace writes its modules as `.mts`, every member takes that extension.**

## A Module Exposes Only What Its Consumers Need
- **Where a module carries an `index.ts`, the index re-exports what a consumer outside the module is meant to use, and nothing else.**
- **An index holds re-exports of the files beside it and nothing else: no declaration, no import, no side effect.**
- **A subject with nothing beside it to re-export is a file named for itself, `localization.ts`, never `localization/index.ts` holding the implementation.**
- **An augmentation a barrel has to bring into the program is re-exported with nothing named, `export {} from './augmentation'`, rather than imported for its side effect.**

## A Submodule Is a Module Inside a Module
- **A submodule is held to everything on this page except that it never carries a `tests/` folder of its own.**

## One `tests/` at the Outermost Module, Never Nested
- **A module's suite is one `tests/` folder at the root of the outermost module.**
- **A `tests/` folder inside a submodule, or inside any sub-folder of a module, is disallowed: the specs funnel up.**
- **A sub-folder under `tests/` mirrors the source folder it covers and takes its name.**
- **It is one suite subdivided, never a second suite, and it is earned by the number of specs: a couple stay flat.**
- **A package is the exception to where the suite sits, and never to the nesting.**

## A File Becomes a Module When Related Files Join It
- **A single file stays a single file.**
- **It becomes a module when a second non-supplementary file has to live beside its subject, one that relates to it more than it relates to the files around it.**
- **A supplementary file is a `types`, `constants`, `schemas` or `util` file, and it never earns a module.**
- **A supplementary file serves the files beside it in the folder, so one file holds the types, one the constants, one the schemas and one the helpers of every file in that folder, rather than one set per file.**
- **A `types` file holds the types and what is bound to them: the enums and frozen sets that declare them, the type guards that narrow to them and the literal constants they describe.**
- **A `util` file holds generic helpers that stand alone and carry no associated type or other logic, and a type guard never goes there.**
- **A folder holding one non-supplementary file is flattened: the file moves up beside its siblings, and its types, constants, schemas and helpers join the folder's own supplementary files.**
- **A subject with several non-supplementary files that relate to each other more than to the others is a submodule.**
- **Each of those files holds one class or one subject, and the submodule's own supplementary files serve them alone.**
- **Length is not the trigger.**

## A Folder Is Created Only for More Than One Non-Supplementary File
- **Prefer a file to a folder.**
- **A folder is created when it holds more than one non-supplementary file, or when related non-supplementary files are already planned for it in the same change.**
- **A supplementary file never counts toward that number.**
- **A folder is never created to hold one non-supplementary file, with or without an `index.ts` that re-exports it and supplementary files of its own.**
- **A folder holding one non-supplementary file is flattened into the file, named for the subject, in the change that touches it, and its supplementary files join the parent's.**
- **The folder's name becomes the file's, and the spec follows as `localization.test.ts` in the suite, in no folder of its own.**
- **A consumer's import is unchanged: `~/lib/localization` resolves to the file as it did to the folder, and a package's `exports` key targets the file's output.**
- **A sibling module is not a reason for a folder: the sibling rule above binds folders that earned their shape.**
- **Files that might come later are not planned files.**

## The Server Half Is Not a Module of the UI
- **A module the browser loads and a module only the server loads are two modules even where they name one subject, and an `index.ts` never re-exports one beside the other.**

Full rule: .rule-library/code-quality/code-organization/modularization.md
