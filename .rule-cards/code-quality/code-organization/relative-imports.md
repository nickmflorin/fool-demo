<!-- Generated from .rule-library/code-quality/code-organization/relative-imports.md by `yarn rules:build` — edit the library file, never this one. Rule body: 6c3d29616136 -->

# Relative Imports

A module never aliases into itself:

## Converting One Regroups It
- **A relative value import sits below the `~/` block, and a relative type import sits above it.**
- **The ordering is never reasoned about while converting.**

## Applying the Convention
- **A file a change edits converts every self-aliased import it holds, not only the ones on edited lines.**

Full rule: .rule-library/code-quality/code-organization/relative-imports.md
