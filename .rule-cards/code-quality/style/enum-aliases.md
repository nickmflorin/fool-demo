<!-- Generated from .rule-library/code-quality/style/enum-aliases.md by `yarn rules:build` — edit the library file, never this one. Rule body: f7e0e28cda7d -->

# No Constant That Renames One Member

A module-scope `const` whose value is a single member of an enum or a frozen object is not declared.
Write the member itself, `WorkspaceSubtype.Tooling`, at every use.

- **The rule reaches an enum member (`Enum.Member`) and a member of a frozen object read by name.**
- **It does not reach a constant bound to a member of a namespace import, such as a component a UI library exports.**
- **A constant that computes something from a member, or combines several members, is not a rename.**

## Applying the Convention
- **This governs a constant declared now and one a change already edits**, per `docs/wiki/practices/workflow/change-scope.md`.
- **The lint rule `larder/no-member-alias` reports a module-scope constant that only renames a member chain**, `ts.TypeFlags.Object` through a namespace import included, and leaves out a snapshot of a global or of an object the file mutates, the `default` export, and a constant the module exports.

Full rule: .rule-library/code-quality/style/enum-aliases.md
