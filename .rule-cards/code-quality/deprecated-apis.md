<!-- Generated from .rule-library/code-quality/deprecated-apis.md by `yarn rules:build` — edit the library file, never this one. Rule body: c3914b64248d -->

# Deprecated APIs

New code never calls, renders, extends or re-exports a declaration whose JSDoc carries
`@deprecated`. The tag names what replaces it, and the replacement is what the new code uses. Take a
shared component whose tag names its replacement:

## A Replacement the Tag Places in the Consumer Is Declared There
- **Where the tag says the replacement belongs to the consuming application, declare it there, in the layer `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` places it in.**
- **Never copy the deprecated body into the call site.**

## Copied or Moved Code Keeps Its Call
- **Code carried across as it stands (a component extracted from a route, a module moved between folders, a block copied into a new file to be adapted later) keeps a deprecated call where replacing it would widen the change past what it was for.**
- **The exemption lasts as long as the code stays as it was carried.**

Full rule: .rule-library/code-quality/deprecated-apis.md
