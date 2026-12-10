---
description:
  "Every folder and file in a yarn workspace is hyphen-case, except a component file, which is
  PascalCase, and a name a framework, a tool or the shadcn CLI fixes; a file does not repeat its
  folder's name"
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.naming']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/code-organization/file-names.md -->

# File Names

This rule sets the name of every folder and file in a yarn workspace, the JavaScript and TypeScript
half of the repository. The Python and Go projects follow their own languages' conventions and sit
outside it. What a component file is, what it may export, and how components are grouped into
folders is `docs/wiki/practices/code-quality/code-organization/component-files.md`. What a barrel
declares is `docs/wiki/practices/code-quality/code-organization/barrels.md`, and which import path a
module writes through one is
`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`.

## Folders Are hyphen-case

- **Every folder is named in hyphen-case**: `features/item-catalog/`,
  `components/forms/my-large-form/`. A single lowercase word (`hooks`, `tests`) already satisfies
  it.

```text
Disallowed: a PascalCase folder, including one that groups the pieces of a single component.
  components/forms/MyLargeForm/

Correct: the same folder in hyphen-case.
  components/forms/my-large-form/
```

- **The one exception is a folder whose exact name a framework or a tool resolves**: React Router's
  route folders, with their `(group)`, `$param` and `_layout` segments.

## Files Are hyphen-case, and a Component File Is PascalCase

- **Every file is named in hyphen-case**: hooks (`use-filter-state.ts`), utilities
  (`get-entity.ts`), types modules, configs, scripts and Markdown (`best-practices.md`).
- **The one exception is a component file, which is named in PascalCase after the component it
  exports**, as `TabButton.tsx`.
- **A file that exists for one component carries that component's name as its stem**, so its spec is
  `TabButton.test.tsx`, its stories are `TabButton.stories.tsx`, and its intlayer content dictionary
  is `TabButton.content.ts`.

Where a dictionary sits, and what one shared by a set of components is named, is
`docs/wiki/practices/code-quality/react/content-dictionaries.md`.

Three kinds of name are fixed rather than chosen, and keep the form they are given:

- **A framework-reserved module keeps the name the framework gives it.** React Router's `root.tsx`,
  `routes.ts`, `entry.client.tsx`, `entry.server.tsx` and the route modules addressed by path. None
  is ever renamed to PascalCase.
- **A conventional name a tool or a reader looks for keeps its form.** `README.md`, `index.md` and
  `index.ts`.
- **A file the shadcn CLI generates keeps the name the CLI writes.** The CLI writes hyphen-case
  names (`button.tsx`, `dropdown-menu.tsx`) into the folder the `ui` alias in the workspace's
  `components.json` names, and a generated component file keeps that name permanently.
  - **A component written by hand in the same folder is PascalCase like any other.**
  - **The one exception is a hand-written placeholder in `@ui/base`'s shadcn layer**, which
    re-exports a component the package owns and takes the exact name the CLI would write, `.tsx`
    extension included, because the components the CLI generates import that path and the CLI checks
    it before writing, as `docs/wiki/practices/workspaces/ui/base/generated-components.md`
    describes.

## A File Does Not Repeat Its Folder's Name

- **A file inside a folder is named for what it holds within that folder's subject, never for the
  subject itself**: the path already says it, and an importer reads both.

```text
Disallowed: the folder's name is repeated in the file's, and in its spec's.
  invoices/invoice-totals.ts
  tests/invoices/invoice-totals.test.ts

Correct: the file names its part of the folder's subject.
  invoices/totals.ts
  tests/invoices/totals.test.ts
```

- **A spec follows its module.** The spec of `invoices/totals.ts` is `totals.test.ts`, in the same
  relative folder under `tests/`.
- **A folder whose only file would be named for the folder is that file instead.** A subject with
  one file is `reminders.ts`, never `reminders/reminders.ts` or `reminders/index.ts` over a renamed
  file, per `docs/wiki/practices/code-quality/code-organization/modularization.md`.
- **`index.ts` and a component file are exempt.** `index.ts` is a fixed name, and a component file
  is named after its component, per the sections above.

```text
Disallowed: the stem equals the folder's name, so the path says "reminders" twice and nothing else.
  reminders/reminders.ts

Correct: the subject is one file, so there is no folder.
  reminders.ts
```

## Applying the Convention

- **A change that renames, splits or moves a file also brings the file's folder name into
  conformance.**
