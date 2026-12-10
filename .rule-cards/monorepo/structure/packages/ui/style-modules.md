<!-- Generated from .rule-library/monorepo/structure/packages/ui/style-modules.md by `yarn rules:build` — edit the library file, never this one. Rule body: a9fc3323ee92 -->

# Style Modules

A reusable UI package declares the styling that more than one of its modules reads in a style
module, and never in `lib/` or in a constant exported from one component's file. This governs the
workspaces of the `ui` sub-type: a frontend holds no styling that cuts across components, because
anything several components share lives in the UI package they import.

- **A class list, a variant set or a token that more than one module reads is a style module's.**
- **The module sits as near its readers as they allow.**
- **Where the readers are in one component folder, the module is that folder's `style.ts`, or its `style/` folder once it holds more than one subject.**
- **Where the readers are in several component folders, the module is `src/style/`, which the package exports as `<package>/style`.**
- **A class list one module reads stays inline in that module**, per `docs/wiki/practices/code-quality/react/class-name-abstraction.md`.
- **A class list that several modules put on the same kind of element is still a component.**
- **The style module holds only a treatment that crosses element types or components, such as a ring any control can wear.**
- **A style module is named for its subject**: `focus.ts` and `press.ts`, never `utils.ts` or `constants.ts`.
- **A style module's constants are PascalCase.**
- **A barrel re-exports exactly the constants the package exposes.**
- **A module in the package imports the style file, never the barrel.**
- **A frontend imports the package's `style` export.**
- **`lib/` holds no class list, variant or token**, per `docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`.

Full rule: .rule-library/monorepo/structure/packages/ui/style-modules.md
