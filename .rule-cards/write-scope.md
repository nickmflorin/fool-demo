<!-- Generated from .rule-library/write-scope.md by `yarn rules:build` — edit the library file, never this one. Rule body: ec17ead8e850 -->

# Write Scope

Every ESLint rule the repository enables sits in one of three groups, and the group decides whether
the rule is yours to satisfy as you write. The catalog is
`tooling/eslint/src/agents/rule-scope.mts`; the list it produces, every rule by group, is
`docs/wiki/reference/ai/rule-scope.md`. Open the list when a rule's group is in doubt.

The schedule that decides when each checker runs, and what a finding does to the turn, is
`docs/wiki/reference/workflows/checks/schedule/index.md`.

- **Satisfy while writing every rule with no fixer.**
- **Leave to the fixer every rule with a fixer that needs no type program.**
- **On request, satisfy every rule that needs a type program.**

Full rule: .rule-library/write-scope.md
