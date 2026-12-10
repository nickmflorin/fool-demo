<!-- Generated from .rule-library/code-quality/typescript/compile-time-errors.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4fc89843c199 -->

# Compile-Time Errors

Code is written so that the mistakes a later change can make fail to compile. Every guard, warning,
thrown error, fallback value and silent return inside typed code is held to one test: whether a type
could have refused the input instead. Where it could, the type is written and the runtime handling
is deleted.

This rule binds where no page under `docs/wiki/practices/code-quality/typescript/` names the case.

## A Mistake Is Any State the Code Should Not Reach
- **Output that is wrong without failing is a mistake**: a heading rendered above no content, a label beside a value that is absent, a total over a list that was never loaded
- **A branch that checks several things to learn one is a mistake**, because the type states the facts apart
- **A case the logic introduced and the data never had is a mistake**: `null`, `undefined` and `''` each meaning absent, or two booleans with four combinations of which three occur
- **A branch nothing can reach is a mistake**, written because the type admits what the program never produces
- **Repair each mistake by stating in the type the states that occur, and delete the code that existed to cope with the rest.**
- **Read a unit for the states its types allow and the states that actually occur, and treat every difference between the two as this kind of mistake, whether or not anything throws.**

## The Order of Preference
- **Handle a mistake at the earliest of four points, reaching each later point only where the one above it cannot hold.**
- **Make the mistake impossible to write where the type can.**
- **Where it can be written, have the compiler name every site that has to respond.**
- **Refuse data arriving from outside the program once, at a boundary.**
- **Handle a mistake at run time inside typed code only as the last resort.**

## A Change Elsewhere Breaks the Build Here
- **Design against the mistake made later, in another file, so that it fails to compile at every dependent site.**
- **A fact is declared once and derived everywhere else**, so the copies cannot disagree: a union from its runtime array, a type from its schema, a set of keys from the type they index.
- **A dispatch over a finite set has no fall-through.**
- **A collection that has to cover a set proves it.**
- **Where coverage matters, key a record by the union and derive the collection from the record.**

### Two Sets That Must Not Overlap Fail at the Overlapping Member
- **The second declaration's `satisfies` target is intersected with a mapped type** that types every member of the first set as a `never` key, so an overlapping key fails to compile on its own line.
- **Where the error should name its cause, make the mapped value a message string literal in place of `never`.**
- **Never use `Exclude` over a pattern type for this, because it proves nothing.**
- **A `[Extract<A, B>] extends [never]` check placed after both sets is not the form.**

### A Set Proves Its Consumer Carries Every Member
- **Where every member of a literal set must have a place in a consumer's shape, name for each member the key that carries it with a mapping `as const satisfies Record<Member, keyof Shape>`**, such as each status shown in a section of a report.
- **A member with no place fails to compile**, and so does a mapping naming no key of the shape.

## The Contract Refuses Misuse
- **A function, a component, a hook or a class makes its misuse unrepresentable, and never detects it at run time to log or throw.**
- **Replace a guard refusing a member the parameter admits with a parameter of the members handled (`type-widening.md`).**
- **Replace a check that two values were supplied together with one value holding both (`discriminated-unions.md`).**
- **Replace a check for a combination of options that makes no sense with a union of the combinations that do (`discriminated-unions.md`).**
- **Replace a lookup that misses because the wrong id was passed with a type per kind of id (`string-types.md`).**
- **Replace a string checked for its prefix or its format with a template literal or branded type (`string-types.md`).**
- **Replace a `default` for a member nobody handled with a keyed record or an exhaustive `switch` (`exhaustiveness.md`).**
- **Replace a generic argument validated against the others with `NoInfer` on the argument (`type-widening.md`).**

## What Stays at Run Time
- **Untrusted data at a boundary is validated there once**, per `docs/wiki/practices/code-quality/typescript/type-coercion.md`
- **An expected failure of the world outside the program (a record that is not there, a service that refused) is returned as a typed result**, per `docs/wiki/practices/code-quality/error-handling/result-pattern.md`
- **An invariant no type can express throws as the defect it is**, per `docs/wiki/practices/code-quality/error-handling/custom-errors.md`
- **Find the type before keeping a runtime check outside those three.**

## Applying the Convention
- **Replacing a runtime guard with a type reaches every caller of the function it guards.**

Full rule: .rule-library/code-quality/typescript/compile-time-errors.md
