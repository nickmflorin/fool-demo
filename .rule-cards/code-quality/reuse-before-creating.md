<!-- Generated from .rule-library/code-quality/reuse-before-creating.md by `yarn rules:build` — edit the library file, never this one. Rule body: ece73383a380 -->

# Reuse Before Creating

Search for an existing primitive before authoring a new one: a component, hook, guard, formatter,
type or service.

This rule is distinct from pattern mining: `docs/wiki/practices/workflow/change-scope.md` governs
mirroring the architecture of the most recent real example, and this rule governs not writing the
duplicate at all.

- **Search by shape**, by signature, concept and call site, never by the name you would have given it.
- **A near-miss is a hit.**
- **A genuinely missing primitive is library work.**

## Architectural Correctness Outranks Reuse
- **Never reuse something fundamentally flawed.**
- **Never reuse something that collides with the architecturally sound approach the surrounding context defines.**
- **When the existing primitive is the wrong shape, either fix it or build the right one alongside a plan for retiring it.**

Full rule: .rule-library/code-quality/reuse-before-creating.md
