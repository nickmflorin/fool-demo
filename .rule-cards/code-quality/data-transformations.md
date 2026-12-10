<!-- Generated from .rule-library/code-quality/data-transformations.md by `yarn rules:build` — edit the library file, never this one. Rule body: 94f413d13972 -->

# Data Transformations

The original model travels through a flow unchanged. A derivation, whether a formatted string, a
default, a computed field or a reshaped or renamed object, is applied by the last consumer that
needs it and never at an intermediate step. An intermediate function takes the model and returns the
model, or returns only the new fact it computed, never a copy of the model with derived fields mixed
in.

## A Step Declares No Type for a Model With Something Added
- **A step never declares a type that is the model plus something added or reformatted.**

## Absence Stays Absent Until Its Consumer
- **A default is applied by the consumer that knows what absence means.**
- **The reverse, a known case replaced by an absence for a later test, is `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`'s.**
- **A fresh read of a record never falls back to an earlier copy of that record**, whether the fallback is written `??`, `||`, a ternary or a reassignment.

## Formatting and Shaping Come Last
- **Formatting is the last step.**
- **A value is shaped once.**

## A Transform Returns a New Value
- **A transform returns a new value and never mutates its input.**
- **A value computed along several paths is a function that returns on each path, never a `let` reassigned along the way**, per `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`.

## Where a Derivation Sits Higher
- **A trust boundary**, where a schema parses external data into the model: that is where the model is born, not a derivation of it.
- **A derivation several consumers at the bottom need identically and that is expensive to compute**, which is computed once and passed beside the model as its own argument or field, never merged into the model's shape.
- **A wire or storage format that cannot be the model**, such as a database row or a third party's payload: the boundary that speaks it converts to and from the model.

Full rule: .rule-library/code-quality/data-transformations.md
