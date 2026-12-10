<!-- Generated from .rule-library/code-quality/typescript/exhaustiveness/union-keyed-lookup-records.md by `yarn rules:build` — edit the library file, never this one. Rule body: f1e4074b10c9 -->

# Union-Keyed Lookup Records

This rule governs a lookup object keyed by the members of a finite type, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

## Approach 1: A Lookup Record Typed Over the Union
- **Use `as const satisfies Record<Union, T>` where the values must stay narrow, to derive a type from them or to index into them, and for a table of string or number literals.**
- **Use a `Record<Union, T>` type annotation where the values carry no literal type to lose, such as components or functions.**
- **A record whose values are components or elements is never exported.**
- **Never weaken the key type: no `Record<string, T>`, no `Partial<Record<Union, T>>` and no unannotated lookup.**
- **A record that applies to only some members is keyed by a subset type built with `Subset` or `Exclude` (`Extract` only where it selects by shape and lists no member), never by `Partial`.**
- **Read a record keyed by a union or an enum only as an output**: a function that is called or passed on (each member's function declared separately, with one signature), a component or a JSX element, an object literal, a label, an icon, a route, or any value consumed as data or returned.
- **Never read a record keyed by a union or an enum as a pivot**: never as the value a branch turns on.
- **A record's value compared with another input is data, never a pivot.**
- **The pivot over a finite type is a `switch` or a narrowing test over the key itself.**
- **Never read a `Record<Union, boolean>` in a condition, whether or not it is named for one member.**
- **A boolean-valued record stays legal where its value is data**, such as a flag a component renders or an option a call takes.

Full rule: .rule-library/code-quality/typescript/exhaustiveness/union-keyed-lookup-records.md
