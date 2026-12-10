<!-- Generated from .rule-library/code-quality/react/performance/barrel-imports.md by `yarn rules:build` — edit the library file, never this one. Rule body: 99563894acd6 -->

# Import Concrete Modules in App Code and From Packages

An app's client code, and any consumer of a package, imports concrete module paths, never a barrel.

- **A package's own modules may import the package's barrel.**
- **An app's client code may import a hooks barrel** under `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.

Full rule: .rule-library/code-quality/react/performance/barrel-imports.md
