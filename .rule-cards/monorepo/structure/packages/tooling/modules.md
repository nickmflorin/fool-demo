<!-- Generated from .rule-library/monorepo/structure/packages/tooling/modules.md by `yarn rules:build` — edit the library file, never this one. Rule body: df9a32abc69e -->

# Tooling Modules

In `@tooling/agents`, `@tooling/docs`, `@tooling/github` and `@tooling/monorepo`, place every file
under `src/` in the module of its subject, at the lowest folder holding every file that imports it,
and give every entry point a folder of its own. A module's member files, its index and its suite are
`docs/wiki/practices/code-quality/code-organization/modularization.md`'s; this rule adds what a
tooling workspace needs beyond them.

## The Subject Picks the Workspace and the Module
- **Place a file by what it is about, never by who calls it.**
- **A row that names an entry point places the entry and its flow alone.**
- **The dependency direction can veto the workspace: a file never imports a workspace that does not list its own in `workspace.dependents`.**
- **Where only a predicate or a value needs data from a workspace the file cannot import, the file takes it as a parameter and the entry point in the importing workspace passes it in.**
- **A file mixing subjects is split, and each part is placed on its own.**

## A File Sits at the Lowest Folder Holding Every Importer
- **Inside its module, a file sits at the lowest folder holding every file that imports it, specs excluded.**
- **An entry-private file sits inside the entry that imports it, in its `scripts/<name>/`, `validation/<name>/` or `hooks/<name>/` folder.**
- **A module-shared file sits at the module's root and stays out of the module's `index.mts`.**
- **A module-public file sits at the module's root and is re-exported in the module's `index.mts`, the one file another module imports.**
- **A workspace-public file sits at the module's root, and its module's key is in the `exports` map.**
- **A file two modules need stays with its subject and is re-exported through its module's `index.mts`.**
- **A helper with no subject that two modules need goes to `@tooling/lib` where it imports nothing workspace-specific and knows no workspace's subject, and otherwise to the model whose data it formats.**

## A Module's Shape
- **A concern file outside `tooling/monorepo/src/model/` holds flow its module's entries share, never logic characteristic of a model.**
- **A module is a subject broad enough to hold several entry points, never one module per entry.**
- **A subject with one concern and no entry point stays a single file, `src/<subject>.mts`, until a second non-supplementary file has to live beside it.**
- **A supplementary file (`types.mts`, `constants.mts`, `schemas.mts`, `util.mts`) never earns a folder, and one serves every file beside it, per `docs/wiki/practices/code-quality/code-organization/modularization.md`.**
- **A module that mixes concerns becomes a folder whatever its length.**
- **A module's suite is the workspace's package-root `tests/`, mirroring `src/`, never a `tests/` folder inside the module.**

## Entry Points Are Folders Whose `exec.mts` Only Runs
- **Sort an entry point by what runs it: `validation/` holds a validator, which checks the repository and reports a verdict, and `scripts/` holds every other command.**
- **Every entry point is a folder, the one-line ones included, so an entry gaining its first declaration grows a sibling file rather than moving.**
- **`exec.mts` holds the run and nothing else: it exports nothing, declares nothing a spec needs, and carries no `import.meta.main` guard.**
- **A sibling of `exec.mts` holds a part of that entry's flow alone**: the argument parser, the report printer, or a `main` that takes the arguments and returns the exit status.
- **A sibling never declares a function that reads the repository, scans files, compares against a base or formats one finding.**
- **Nothing outside the entry folder imports a file in it.**

## A Hook's Logic Sits in the Module of Its Subject
- **A hook's logic sits in a `hook.mts` in the `hooks/<name>/` folder of the module whose subject it acts on, in any of the four workspaces, and exports `hook`.**
- **`hook.mts` holds the handler alone**: it reads the payload, asks the models and returns the hook's decision.
- **Its spec calls `hook`, and the flow files only that hook uses sit beside it.**

## Config Is Declared Apart From the Code That Reads It
- **A value is config where someone would change it to change what a tool does or what a page says, without touching any logic.**
- **A fixed value declared by a file in a module folder goes in the folder's one `constants.mts`, closed sets included, even where one file reads it.**
- **A table of config sits in a file named for the subject it configures, never inside a file named for something else.**

## The Bootstrap Set Imports Only Built-Ins
- **A file in the set imports only `node:*` and its own package's files by a relative path to the concern file, never through an `index.mts` and never another workspace by name.**

Full rule: .rule-library/monorepo/structure/packages/tooling/modules.md
