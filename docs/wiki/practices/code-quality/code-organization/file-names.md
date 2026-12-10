<!-- Rule-sync: d814d131dbe1 -->

# File Names

This page argues how every folder and file in a yarn workspace is named, and which names are fixed
by something other than this rule. What a barrel declares is [Barrels](./barrels.md), and which
import path a module writes where a barrel exists is
[Browser Bundle Imports](./browser-bundle-imports.md).

## Content

A filename is the only part of a module visible before anything is opened. Two casings carry all the
information this convention needs to convey: PascalCase means "this file is a React component", and
hyphen-case means everything else. A reader scanning a directory listing knows which files render
and which do not without opening any of them, and a search for `TabButton.tsx` finds the component
rather than a folder that happens to contain it.

The convention covers the yarn workspaces, which are the JavaScript and TypeScript half of the
repository. The Python and Go projects name their files the way their own languages do, and nothing
on this page reaches them.

### What Belongs Here

This page sets how folders and files are named, and which names are fixed rather than chosen.

### What Does Not

Neighboring subjects have pages of their own:

| Not this                                          | It goes here instead                                |
| ------------------------------------------------- | --------------------------------------------------- |
| What a component file may export, and how grouped | [Component Files and Folders](./component-files.md) |
| What a binding _inside_ the file is named         | [Variable Naming](../style/variable-naming.md)      |
| What a module folder holds                        | [Modularization](./modularization.md)               |
| What a barrel declares, and which path imports it | [Barrels](./barrels.md)                             |

## Folders Are hyphen-case

Every folder is named in hyphen-case: `features/item-catalog/`, `components/forms/my-large-form/`.
There is no second casing for folders, because a folder is never a component: the casing that says
"this renders" belongs to files alone, and a PascalCase folder would claim something no folder can
be. [Component Files and Folders](./component-files.md) argues the shape that claim usually arrives
in, the folder that stands in for a component.

```text
Disallowed: a PascalCase folder, including one that groups the pieces of a single component.
  components/forms/MyLargeForm/

Correct: the same folder in hyphen-case.
  components/forms/my-large-form/
```

The exception is a folder whose exact name a framework or a tool resolves. React Router's route
folders, with their `(group)`, `$param` and `_layout` segments, are that case in this repository:
the router reads the name as syntax, so renaming it changes what the application does rather than
how it reads.

## Files Are hyphen-case, and a Component File Is PascalCase

Hooks (`use-filter-state.ts`), utilities (`get-entity.ts`), types modules, configs, scripts and
Markdown (`best-practices.md`) are all hyphen-case, and a single lowercase word already satisfies
it. The one file named otherwise is a **component file**, named in PascalCase after the component it
exports: `TabButton.tsx`. What makes a file a component file (including the `.ts` file that renders
nothing) is [Component Files and Folders](./component-files.md).

The rule that a Markdown file is hyphen-case is restated in
`docs/wiki/practices/documentation/prose-style.md`, whose rule counterparts apply to every markdown
file; this page's counterparts apply only to code. The restatement is what keeps the naming guidance
present at the moment a markdown file is created, without charging every markdown edit for the whole
of this convention.

A file that exists for one component takes that component's name as its stem, so its spec is
`TabButton.test.tsx`, its stories are `TabButton.stories.tsx`, and its intlayer content dictionary
is `TabButton.content.ts`. The name is the link between them: a reader looking for a component's
tests, or for the copy it renders, searches for the component. None of these exports a component,
and none is a component file; each borrows the casing of the component it belongs to, and the suffix
is the one its tool looks for. Where a dictionary sits, and what one shared by a set of components
is named, is [Content Dictionaries](../react/content-dictionaries.md).

### Names That Are Fixed Rather Than Chosen

Three kinds of name keep the form they are given, because in each case the string is read by
something other than a person:

- **Framework-reserved modules**: React Router owns `root.tsx`, `routes.ts`, `entry.client.tsx`,
  `entry.server.tsx` and the route modules addressed by path; renaming any of them to PascalCase
  breaks the framework's resolution.
- **Conventional names**: `README.md`, `index.md` and `index.ts` are names a tool or a reader looks
  for as exact strings.
- **The files the shadcn CLI generates**: the CLI writes hyphen-case names (`button.tsx`,
  `dropdown-menu.tsx`) into the folder the `ui` alias in the workspace's `components.json` names,
  and `components.json` exposes no setting that changes the casing. A generated component file
  therefore keeps the CLI's hyphen-case name permanently. Renaming one by hand would leave the CLI's
  path free, so the next time the component is added, directly or as another item's dependency, the
  CLI writes a second copy under its own name beside the renamed one. A component written by hand in
  the same folder is PascalCase like any other. The one exception is a hand-written placeholder in
  `@ui/base`'s shadcn layer, which re-exports a component the package owns and takes the exact name
  the CLI would write, `.tsx` extension included, because the components the CLI generates import
  that path and the CLI checks it before writing, as
  [Generated Components](../../workspaces/ui/base/generated-components.md) describes.

## A File Does Not Repeat Its Folder's Name

A file inside a folder is named for what it holds within that folder's subject, never for the
subject itself. The folder already supplies the subject, so `invoices/invoice-totals.ts` says
"invoice" twice in a path an importer reads whole (`./invoices/invoice-totals`), and a listing of
the folder becomes a column of one prefix with the distinguishing word buried after it.

```text
Disallowed: the folder's name is repeated in the file's, and in its spec's.
  invoices/invoice-totals.ts
  tests/invoices/invoice-totals.test.ts

Correct: the file names its part of the folder's subject.
  invoices/totals.ts
  tests/invoices/totals.test.ts
```

A spec follows its module, so the spec of `invoices/totals.ts` is `totals.test.ts` in the same
relative folder under `tests/`, and a reader finds one from the other by adding or dropping the
suffix.

A file that is the folder's whole subject cannot drop the folder's name without having none left,
and inventing an operation name for it only hides that the folder holds one file. A subject with one
file is that file, as [Modularization](./modularization.md) argues.

```text
Disallowed: the stem equals the folder's name, so the path says "reminders" twice and nothing else.
  reminders/reminders.ts

Correct: the subject is one file, so there is no folder.
  reminders.ts
```

`index.ts` is exempt because its name is fixed, and a component file is exempt because it is named
after its component, per the sections above.

## Applying the Convention

The rules on this page govern every new folder and file. Much of the repository predates them, and a
mass rename as a side effect of unrelated work is its own kind of defect: it buries the real change
and rewrites history for every file it touches. When a file is already being split, moved or
rewritten, bring its name and its folder's name into conformance as part of that change.

## Related

- [Component Files and Folders](./component-files.md): what a component file is, exports and sits
  beside
- [Barrels](./barrels.md): what an `index.ts` declares and which import path a spec writes
- [Browser Bundle Imports](./browser-bundle-imports.md): which path a browser-bound module imports
- [Modularization](./modularization.md): what a module folder holds, and why a subject with one file
  has no folder
