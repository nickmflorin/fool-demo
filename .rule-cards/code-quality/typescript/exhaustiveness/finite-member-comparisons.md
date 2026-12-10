<!-- Generated from .rule-library/code-quality/typescript/exhaustiveness/finite-member-comparisons.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4e3be00d7f81 -->

# Finite Member Comparisons

This rule governs a comparison or a membership test against a member of a finite type, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

Disallowed when branching on a finite type:

- **Never choose a value by comparing it against a member (`===`, `!==`, `==`, `!=`) or by a membership test on a fixed member list (`.includes`, `.has` on an array literal, a `new Set` over one, or a tuple).**
- **A comparison or membership test that chooses a value becomes a `Record<Union, T>` lookup whose value is the result, and one that chooses a branch becomes a `switch` over the value that groups the members sharing a result.**
- **Never write a `Record<Union, boolean>` named for the one member that differs**, such as a table that is true only for `Present`.
- **A comparison against `null` or `undefined` is this violation where the value's set has exactly one literal member beside its nullish ones, as in `reason === undefined` over `'unconfigured' | undefined`.**
- **A chain ending in `assertNever`, a type-guard argument cast such as `Members.includes(value as Member)` and a `typeof` comparison such as `typeof value === 'string'` are not this violation.**
- **A guard clause that exits is not this violation only where a later statement of the same block pins what is left of the set**: a `value satisfies` statement naming each remaining member explicitly, an `assertNever(value)` call, a `never`-typed `const`, or a `switch` over the same value whose `default` holds a `never` pin over it.
- **A `satisfies` pin names each remaining member explicitly.**
- **A `switch` over the value is a pin only where its `default` holds a `never` pin over the same value**, as `const _exhaustive: never = value;` or `assertNever(value)`.
- **A strict `===` or `!==` comparison that is the whole expression body of the arrow function passed as the first argument to `.filter`, `.find`, `.findLast`, `.findIndex`, `.findLastIndex`, `.some` or `.every`, with the union-typed operand read off the callback's own first parameter, is not this violation, as in `rows.filter(row => row.status === 'open')`.**
- **A strict `===` or `!==` comparison against one member that names a boolean is not this violation.**
- **Every other placement of that comparison stays a violation**: an `if` or ternary test, one joined with `&&`, `||` or `!`, comparisons against two or more members, `==` and `!=`, a function passed straight to a call, a membership test, and the body of a function, per _No Function That Only Answers Membership_.

## No Function That Only Answers Membership
- **Never declare a function, a method or a getter whose answer is only whether a value from a finite set is a given member, or one of a group of members.**
- **Switch over the value where the answer is used, in one switch tree whose cases hold the logic each member runs.**
- **A function that switches and returns what each branch produces is not this violation**, a boolean included where at least one case computes it from something besides the member.
- **A type guard that admits a value into a set declared once with its runtime members, such as one built by `enumGuard`, is not this violation.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness/finite-member-comparisons.md
