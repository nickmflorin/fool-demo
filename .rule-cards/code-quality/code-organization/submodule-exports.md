<!-- Generated from .rule-library/code-quality/code-organization/submodule-exports.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9be9e6413b0c -->

# Submodule Exports

A submodule is a folder with its own index inside a folder that has one. A module's index re-exports
a submodule only through the submodule's own index, and never from a file inside it.

- **Use a wildcard where the audiences coincide.**
- **Name a subset where they differ.**
- **Never reach past a submodule's index into its files.**
- **A folder with no index is not a submodule.**
- **Whether a parent re-exports a submodule at all stays the module's choice.**
- **The specifier reaches the submodule the way its resolver reaches a folder.**
- **The `./submodule/index.mts` specifier needs a disable in most workspaces.**
- **A Python wildcard needs a `noqa`.**
- **A Python package re-exported this way declares `__all__`**, which is what `import *` brings.

Full rule: .rule-library/code-quality/code-organization/submodule-exports.md
