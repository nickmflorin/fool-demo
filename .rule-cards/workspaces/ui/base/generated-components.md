<!-- Generated from .rule-library/workspaces/ui/base/generated-components.md by `yarn rules:build` — edit the library file, never this one. Rule body: cb00141c9c1e -->

# Generated Components Live Only in `@ui/base`

- **`@ui/base`, at `ui/base`, is the only workspace the shadcn CLI writes components into and the only one that exposes generated components or primitives.**
- **No other UI package and no frontend runs the CLI, keeps a `components.json` or holds a generated layer.**
- **A component another workspace wants from the registry is generated into `@ui/base` and reaches that workspace through the component group that owns it.**

## Only `@ui/base` Holds the Generated Layer
- **The CLI's manifest, `components.json`, sits in `ui/base` and nowhere else.**
- **A consumer that needs a generated primitive imports the group that re-exports it.**

## The Generated Layer Is `src/shadcn/`
- **The CLI writes into `ui/base/src/shadcn/`, a sibling of `components/`, `features/` and `lib/`.**
- **The layer is never a folder inside `components/`.**
- **`ui/base/components.json` targets the layer through its `ui` alias, so a fresh generation lands there and nowhere else.**
- **The layer holds the files the CLI generates, each edited only as "A Vendored Component Is Edited in Place" below allows, and one hand-written placeholder for each component the package owns, under "An Owned Component Leaves a Placeholder" below.**

## No Export Reaches the Generated Layer
- **No key in `ui/base/package.json`'s `exports` targets `src/shadcn/`.**
- **A consumer reaches a generated primitive only through the component group that owns it.**

## Each Component Is Vendored or Owned
- **Every registry component the package uses is in exactly one of two modes.**
- **A vendored component's one implementation is the CLI's file in `src/shadcn/`, and its `src/shadcn/<name>.tsx` holds the CLI's file with its recorded in-place edits.**
- **An owned component's one implementation is the package's own file in `src/components/<group>/`, and its `src/shadcn/<name>.tsx` holds a placeholder that exports nothing.**
- **A component is vendored unless one of the two conditions under "An Owned Component Leaves a Placeholder" below holds.**
- **In either mode the component has one entry point: the group's PascalCase file, which re-exports it or wraps it to add the package's variations, under "A Group Re-Exports or Wraps the Primitives It Owns" below.**

### A Vendored Component Is Edited in Place
- **A small edit that changes neither the component's structure nor its props is made in the generated file itself.**
- **A generated component keeps the destructure and the spread position its generator writes, and `.rule-library/code-quality/spread-order.md` binds the wrappers written around it.**
- **An edit that adds, removes or renames a prop is made in a wrapper, never in the generated file.**
- **A lint rule whose fix would change the interface, such as a boolean prop's name, is turned off for `src/shadcn/` in the workspace's lint configuration, and the wrapper applies the package's form.**
- **An edit that splits the component, or rewrites its structure, makes it owned.**
- **Every in-place edit other than a lint or committed-rule fix is recorded in `ui/base/shadcn-edits.json`, the ledger, in the same change as the edit.**
- **The ledger is created with its first entry.**
- **The ledger is one JSON object keyed by the generated file's path relative to `src/shadcn/`.**
- **Each key holds an array of entries, and each entry has two string fields: `edit`, what the file carries that the registry's version does not, and `why`, the reason the package needs it.**
- **A file with no recorded edit has no key, and an entry is deleted in the change that removes its edit.**
- **A lint or committed-rule fix is not recorded, because the rule that asked for it asks again after a refresh.**
- **No comment in the generated file marks an edit.**

### An Owned Component Leaves a Placeholder
- **A component is owned when either condition holds.**
- **It has to be split into parts the registry's single component cannot express, such as a registry button that becomes a shapeless base control and a button drawn over it.**
- **Layering over it would mean reversing its classes or behavior rather than setting them, beyond what an in-place edit above fixes.**
- **The package writes an owned component under `src/components/<group>/`, where every rule for the package's own components binds it.**
- **`src/shadcn/<name>.tsx` becomes a hand-written placeholder whose entire content is `export {};`, so an import through it fails to compile, and it appears in no `exports` key.**
- **`ui/base/eslint.config.mjs` restricts an import of the placeholder's path, with a message naming the group that owns the component.**
- **The placeholder takes the exact path the CLI writes the item to, `.tsx` extension included.**
- **An owned component has no ledger key.**

## A Group Re-Exports or Wraps the Primitives It Owns
- **A group under `src/components/<group>/` exposes each generated primitive it owns from a file of its own: one PascalCase file per primitive, named in the group's barrel.**
- **A primitive the package exposes as the vendored file defines it is a file whose entire content is the re-export.**
- **A primitive the package adds variations to is a wrapper in that same file, under "A Wrapper Sets, Never Reverses" below.**
- **The group is exported as `./components/<group>`.**
- **No generated file moves into a group, and no group holds a copy of a component whose generated file still stands: each component has one implementation, the vendored file or the owned one.**

### A Wrapper Sets, Never Reverses
- **A wrapper adds the package's variations to a vendored component: a renamed or added prop, a variant, a class the registry does not set.**
- **The group's PascalCase file for that primitive imports the generated component under a `Generated` prefix and renders it with the variation applied.**
- **A wrapper never undoes what the registry's component sets.**
- **Where layering would mean reversing a registry class or behavior, the fix is an in-place edit of the vendored file, or ownership where an in-place edit does not reach.**
- **Why a wrapper exists rather than an edit of the generated file is true of every wrapper, so it is stated here and in no wrapper's JSDoc block, per `.rule-library/code-quality/style/commenting/jsdoc/applications/components.md`.**

## Refreshing a Vendored Component
- **`shadcn add <name> --diff`, run from `ui/base`, shows what the registry's version differs by from the file in the layer.**
- **The registry's changes are merged into the file by hand.**
- **Every hunk on the package's side is kept only where the ledger lists it or a lint or committed rule asks for it; any other is recorded if it qualifies as an in-place edit, and otherwise moves into a wrapper or makes the component owned.**
- **The parity spec of each wrapper over the file, which pins that the wrapper still reaches the generated prop it maps, runs after the merge, so a prop the registry renamed or removed fails there rather than at a consumer.**
- **A refresh never runs `shadcn add --overwrite` or `shadcn init --reinstall`: both write the registry's files over the layer, which drops every recorded edit and replaces each placeholder with a standalone copy.**
- **Answer no when an add of another item asks before replacing a file the item lists among its registry dependencies.**

Full rule: .rule-library/workspaces/ui/base/generated-components.md
