<!-- Generated from .rule-library/code-quality/code-organization/barrels.md by `yarn rules:build` — edit the library file, never this one. Rule body: 55012b57dd94 -->

# Barrels

This rule sets what an `index.ts` barrel is and that it stays the module's declared API. Which
import path a module writes where a barrel exists is
`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`, and what a folder or
file is named is `docs/wiki/practices/code-quality/code-organization/file-names.md`.

## A Barrel Declares a Module's API
- **Which folders may declare a barrel inside a tree of components** is `docs/wiki/practices/code-quality/code-organization/component-files.md`.
- **Whether a hooks folder declares a barrel** is `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.
- **The barrel still exists and is still the module's declared API.**

## Applying the Convention
- **A spec reaches no bundle, so it imports the module under test through the barrel** like any outside consumer.

Full rule: .rule-library/code-quality/code-organization/barrels.md
