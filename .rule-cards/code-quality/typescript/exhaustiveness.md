<!-- Generated from .rule-library/code-quality/typescript/exhaustiveness.md by `yarn rules:build` — edit the library file, never this one. Rule body: a342f2ae5ae1 -->

# Exhaustiveness

Any conditional branching on a **finite** type (a string- or number-literal union, an `enum`, a
discriminated union's tag other than a boolean one) handles every member in a form the compiler
verifies. Adding or removing a member must be a **compile error at every branch site**.

## The Ordered Preference
- **Use a lookup record keyed by the union whenever each member maps to a value that is the result.**
- **Use a function whose return annotation excludes `undefined`, dispatching with a `switch`, whenever the members carry logic.**
- **Use a `switch` with a `never` guard only where neither of the above can apply.**

## A Function Is Typed Against the Members It Handles
- **Type a function against the members it handles rather than accepting the full union and handling the remainder with a fallback.**
- **The caller owns the narrowing, and the callee needs no defensive branch.**

## Where This Does Not Apply
- **A value typed `string`, `number` or an open-ended branded string has no enumerable member set, so a `default` or final `else` is expected.**
- **If a value that ought to be finite is typed `string`, give it a finite type rather than accepting the fallthrough.**

## Applying the Convention
- **Adding a member to a union brings every conditional site over that union into conformance in the same change.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness.md
