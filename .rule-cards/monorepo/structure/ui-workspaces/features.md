<!-- Generated from .rule-library/monorepo/structure/ui-workspaces/features.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4210b96ccd29 -->

# Feature Anatomy

A feature is one domain's UI. Its components sit in `components/`, its suite in `tests/` and its
stories in `stories/`, with the modules the whole domain shares at its root and its sub-features,
where it has any, in `features/`.

- **Every component goes in `components/`**, in a hyphen-case sub-group where one is earned and at the root of `components/` where none is.
- **A component is named for the domain**: `SessionCard.tsx`, `SessionCardFooter.tsx`.
- **The suite is one `tests/` folder**, one spec per unit, and **the stories are one `stories/` folder**, both at the domain's root rather than inside `components/`.
- **The domain's shared modules are its members**: its helpers, the types its components name, what those components publish to one another, and its hooks, each named for what it returns.
- **The domain's `index.ts`** exists only in a UI package, as _Where the Feature Sits Decides Its Index Files_ states.

## A Feature Holds Only What Renders
- **A feature owns what its UI is made of and nothing else.**
- **Anything a server could also load is not UI and does not belong to a feature.**
- **In a frontend, such a module has folders of its own,** per `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`; a UI package has no server half, so every module under `features/<domain>/` there is the domain's UI.

## A Feature Is a Domain, Never a Page
- **A feature is a subject of the product, named for the domain it renders, never for a page or a route.**
- **Code that only serves other features and names no domain is not a feature.**
- **A route module reads from several features and none of them reads the route.**
- **A feature imports from another feature the way it imports from `components/`, and a domain other features render (documents inside a library) is a feature in its own right rather than a folder the others sit inside.**
- **The one feature that sits inside another is a sub-feature**, whose subject is part of its parent's, per _Sub-Features Inside a Feature_.

## Sub-Features Inside a Feature
- **A feature may hold sub-features, in a `features/` folder at its root**, beside its own `components/`, `hooks/` and other members.
- **Only a folder named `features/` holds features**, so a member folder is told from a sub-feature by its name alone.
- **A sub-feature is a feature in every respect**: its own `components/`, `hooks/` and shared modules, its own `stories/`, and in a frontend its own `tests/` folder at its root holding its whole suite.
- **Nesting stops at one layer: a sub-feature holds no `features/` folder.**
- **A sub-feature's folder does not repeat its parent's name.**
- **A feature nests only where its subject is part of its parent's and makes no sense without it.**
- **A subject that makes sense on its own, or that several features or screens render, stays a top-level feature.**
- **Nesting is organization only: it says which features share a subject.**

## Where the Feature Sits Decides Its Index Files
- **The workspace the feature sits in decides whether it carries an index file, never the feature.**
- **In a frontend, the domain carries no index file.**
- **In a UI package, the domain's `index.ts` is its public surface**, which the manifest exports as one subpath, per _A UI Package Exports Each Domain Once_.
- **A member folder other than `hooks/` carries its own `index.ts` in a frontend and in a UI package alike**, since it re-exports no components.
- **`hooks/` carries an `index.ts` only over what is light**, in both, and whether it does is `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.

## A UI Package Exports Each Domain Once
- **Where the workspace is a UI package, `package.json` exports each domain once, as `./features/<domain>`, pointing at that domain's `index.ts`.**
- **A consumer imports the domain rather than a file inside it.**
- **The index re-exports what consumers use and nothing else.**
- **A piece that only the domain's own components compose stays unexported until an application needs it.**
- **A top-level domain's `index.ts` stays its one public surface and its one `./features/<domain>` export where it holds sub-features**: it re-exports what consumers use from each sub-feature, and a sub-feature gets no export of its own.

Full rule: .rule-library/monorepo/structure/ui-workspaces/features.md
