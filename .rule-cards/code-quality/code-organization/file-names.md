<!-- Generated from .rule-library/code-quality/code-organization/file-names.md by `yarn rules:build` — edit the library file, never this one. Rule body: d814d131dbe1 -->

# File Names

This rule sets the name of every folder and file in a yarn workspace, the JavaScript and TypeScript
half of the repository. The Python and Go projects follow their own languages' conventions and sit
outside it. What a component file is, what it may export, and how components are grouped into
folders is `docs/wiki/practices/code-quality/code-organization/component-files.md`. What a barrel
declares is `docs/wiki/practices/code-quality/code-organization/barrels.md`, and which import path a
module writes through one is
`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`.

## Folders Are hyphen-case
- **Every folder is named in hyphen-case**: `features/item-catalog/`, `components/forms/my-large-form/`.
- **The one exception is a folder whose exact name a framework or a tool resolves**: React Router's route folders, with their `(group)`, `$param` and `_layout` segments.

## Files Are hyphen-case, and a Component File Is PascalCase
- **Every file is named in hyphen-case**: hooks (`use-filter-state.ts`), utilities (`get-entity.ts`), types modules, configs, scripts and Markdown (`best-practices.md`).
- **The one exception is a component file, which is named in PascalCase after the component it exports**, as `TabButton.tsx`.
- **A file that exists for one component carries that component's name as its stem**, so its spec is `TabButton.test.tsx`, its stories are `TabButton.stories.tsx`, and its intlayer content dictionary is `TabButton.content.ts`.
- **A framework-reserved module keeps the name the framework gives it.**
- **A conventional name a tool or a reader looks for keeps its form.**
- **A file the shadcn CLI generates keeps the name the CLI writes.**
- **A component written by hand in the same folder is PascalCase like any other.**
- **The one exception is a hand-written placeholder in `@ui/base`'s shadcn layer**, which re-exports a component the package owns and takes the exact name the CLI would write, `.tsx` extension included, because the components the CLI generates import that path and the CLI checks it before writing, as `docs/wiki/practices/workspaces/ui/base/generated-components.md` describes.

## A File Does Not Repeat Its Folder's Name
- **A file inside a folder is named for what it holds within that folder's subject, never for the subject itself**: the path already says it, and an importer reads both.
- **A spec follows its module.**
- **A folder whose only file would be named for the folder is that file instead.**
- **`index.ts` and a component file are exempt.**

## Applying the Convention
- **A change that renames, splits or moves a file also brings the file's folder name into conformance.**

Full rule: .rule-library/code-quality/code-organization/file-names.md
