<!-- Generated from .rule-library/code-quality/code-organization/browser-bundle-imports.md by `yarn rules:build` — edit the library file, never this one. Rule body: e7f640c172d8 -->

# Browser Bundle Imports

This rule sets which import path a module writes where the module it imports has a barrel, decided
by whether the importing module reaches the browser. What a barrel declares, and that it still
exists, is `docs/wiki/practices/code-quality/code-organization/barrels.md`, and what a folder or
file is named is `docs/wiki/practices/code-quality/code-organization/file-names.md`.

## Imports Through a Barrel and Into the Bundle
- **Server-only modules may import through a barrel freely**: NestJS providers in a service, node scripts, migrations, anything that never reaches a client bundle.
- **An app's modules that ship to the browser import the concrete module path instead.**
- **The one exception is a hooks barrel** under `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`: it holds only what is light, or hooks that all import one heavy dependency, so importing through it brings no heavy module the imported hook would not bring alone.
- **A module inside a package may import its own package's barrel.**
- **An app still under `packages/` is an app and imports concrete paths.**

## A Package's Consumers
- **A package's consumers are still held to the concrete path.**
- **A UI package's declared subpath is the concrete path its consumers have**: the package exports one per component group or domain, and one per submodule of a bucket it splits for size, so the ban reaches its root, never a subpath it declares.
- **A just-in-time UI package makes the same choice at its own boundary**: its `exports` map publishes no root entry, and the map's shape is `docs/wiki/practices/monorepo/structure/packages/ui/contract.md`.

Full rule: .rule-library/code-quality/code-organization/browser-bundle-imports.md
