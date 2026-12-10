<!-- Generated from .rule-library/code-quality/typescript/type-coercion/schema-owned-validation.md by `yarn rules:build` — edit the library file, never this one. Rule body: 2a108d6a4cc0 -->

# Schema-Owned Validation

**The schema is the one place a boundary's value is validated and parsed.** Whatever decides whether
the value is acceptable, or turns it into the form the code uses, lives in the schema: presence,
type, format, range, cross-field conditions, trimming, case folding, coercion from a string, and a
default the boundary itself defines. Code past the schema receives the parsed type and trusts it.

## Requirements
- **Parse once, where the value enters**: a request body, a form submission, a URL, a file, an environment variable or a response from another service.
- **Write no check beside the schema.**
- **Keep one schema per shape.**

## What Stays Out of the Schema
- **A check that needs I/O or state the boundary does not hold stays in the service**, such as whether a record exists or whether the caller may act on it.
- **Presentation stays out of the schema** and goes to the last consumer, per `.rule-library/code-quality/data-transformations.md`.
- **Nothing else stays out.**

Full rule: .rule-library/code-quality/typescript/type-coercion/schema-owned-validation.md
