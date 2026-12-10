<!-- Generated from .rule-library/monorepo/structure/ui-workspaces/folders.md by `yarn rules:build` — edit the library file, never this one. Rule body: c779952c0453 -->

# UI Folders

A UI workspace splits its sources on one question: **does the module name a domain?**

- **A module that would still make sense with every domain word removed is a primitive and lives in `components/`, grouped by the kind of thing it is.**
- **A module bound to one domain (an item, a session, a conversation) lives in `features/<domain>/`.**
- **Code that renders nothing and styles nothing lives in `lib/`.**
- **A UI package's styling that more than one of its modules reads lives in its `style/` folder or a `style.ts` beside the readers**, per `docs/wiki/practices/monorepo/structure/packages/ui/style-modules.md`.

## The Placement Test
- **A piece a feature needs that passes the test is extracted into `components/` rather than kept inside the feature.**

## Which Workspace a Primitive Belongs To
- **The shared UI package holds the design system and the primitives that have moved into it.**
- **An application's own `components/` holds the primitives that have not moved up, and what is bound to the application: its page frames, its shells, the composites its routes are built from.**
- **A primitive the package holds is never copied down into an application.**
- **`features/<domain>/components/` is decided by the placement test first: a component that names a domain is a feature's whichever workspace it sits in, and only a domain-free one is filed by where it lives.**

## The Import Direction Is One-Way
- **A feature imports from `components/` and `lib/`.**
- **Nothing in `components/` or `lib/` imports from a feature.**

## Lib Holds What Renders Nothing and Styles Nothing
- **`lib/` holds functions and types with no opinion about how anything looks: merging the classes a caller supplies, reading a React node, building an href.**
- **A class list, a design token, a component's styling or a piece of UI behavior is never declared there.**
- **Such a declaration belongs to the component that applies it, in `components/` or `features/<domain>/`.**
- **A module in `lib/` is a folder named for its subject in hyphen-case (`localization`, `ui`, never `<thing>-utils`), holding the members `docs/wiki/practices/code-quality/code-organization/modularization.md` fixes, except that a UI package's specs for it sit in the suite at the package root.**
- **A consumer inside the workspace imports the concrete file, never the barrel** (`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`).

Full rule: .rule-library/monorepo/structure/ui-workspaces/folders.md
