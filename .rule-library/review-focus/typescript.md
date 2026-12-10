---
description:
  'The TypeScript a change adds, read as TypeScript: whether its types model the data closely enough
  that the logic is correct by construction, ruled on against a fixed set of named checks drawn from
  the whole TypeScript rule set, with every type coercion rated by what the check it withdraws would
  have caught'
paths:
  - '**/*.<typescript>'
select:
  content:
    - '\b(type|interface|enum|class)\s+[A-Za-z_]'
    - '[\w)\]?]\s*:\s*[A-Za-z_{[("`\x27]'
    - '\b(as|satisfies|is|keyof|typeof|readonly|any|unknown|never)\b'
    - '[\w)\]]!(\.|\)|\[|;|,)'
    - '<[A-Z]\w*'
    - '\bswitch\s*\('
    - '\w\['
    - '\belse\b'
    - '\.\.\.\('
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing', 'security.input']
    severity:
      - when: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts']
        min: 'fix'
        max: 'blocking'
      - when:
          - '**/*.test.ts'
          - '**/*.test.mts'
          - '**/*.test.cts'
          - '**/*.test.tsx'
          - '**/*.spec.ts'
          - '**/*.spec.mts'
          - '**/*.spec.cts'
          - '**/*.spec.tsx'
        min: 'fix'
        max: 'fix'
    grounded-in:
      - 'docs/wiki/practices/code-quality/typescript/compile-time-errors.md'
      - 'docs/wiki/practices/code-quality/typescript/conditional-branching.md'
      - '.rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md'
      - 'docs/wiki/practices/code-quality/typescript/discriminated-unions.md'
      - 'docs/wiki/practices/code-quality/typescript/exhaustiveness.md'
      - '.rule-library/code-quality/typescript/exhaustiveness/boolean-switch-statements.md'
      - '.rule-library/code-quality/typescript/exhaustiveness/finite-dispatch-statements.md'
      - '.rule-library/code-quality/typescript/exhaustiveness/finite-member-comparisons.md'
      - '.rule-library/code-quality/typescript/exhaustiveness/union-keyed-lookup-records.md'
      - '.rule-library/code-quality/typescript/exhaustiveness/union-subset-types.md'
      - '.rule-library/code-quality/typescript/exhaustiveness/validated-finite-dispatch.md'
      - 'docs/wiki/practices/code-quality/typescript/function-signatures.md'
      - 'docs/wiki/practices/code-quality/typescript/indexed-access.md'
      - 'docs/wiki/practices/code-quality/typescript/object-mapping.md'
      - 'docs/wiki/practices/code-quality/typescript/optional-keys.md'
      - 'docs/wiki/practices/code-quality/typescript/string-types.md'
      - 'docs/wiki/practices/code-quality/typescript/type-coercion.md'
      - 'docs/wiki/practices/code-quality/typescript/type-guards.md'
      - 'docs/wiki/practices/code-quality/typescript/type-widening.md'
      - 'docs/wiki/practices/code-quality/typescript/types-interfaces.md'
      - 'docs/wiki/practices/workflow/code-review.md'
sources:
  - url: https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions
    look-for: what the handbook says an assertion does and does not check at runtime
  - url: https://zod.dev
    look-for:
      the schema form that replaces a hand-rolled guard once it needs an assertion to compile
---

# The TypeScript Review Lens

This lens asks one question of all the TypeScript the diff adds or changes: whether the types model
the data closely enough that the logic is correct by construction. Code passes where the compiler
proves what the code relies on. It falls short where correctness rests on something the types do not
say, so a person has to remember it, a runtime check has to re-establish it, or a caller has to
behave. No tool checks most of the TypeScript rule set, because loose TypeScript compiles, so a
review is the only place it is applied. The lens puts that question as a fixed set of named checks,
and rules on every check each unit is subject to. A type coercion is the sharpest case of a check
withdrawn, so this lens also rates every coercion the diff adds by what that check would have
caught.

## Read the Whole Rule Set First

Before reading the diff for this lens, read every page under
`docs/wiki/practices/code-quality/typescript/`, in full, whatever that directory holds on the day.
The frontmatter lists the pages it held when this lens was written, and the directory is the
authority where the two differ.

Read those pages for what they protect: a type is a claim about the data, the compiler holds every
consumer to it, and a claim looser than the data pushes the difference into branches, fallbacks,
assertions and assumptions that nothing checks. A reviewer who has that idea recognizes a case no
rule lists.

## The Checks

Every unit is ruled on against the checks in this table. Each page in the Rule column sits under
`docs/wiki/practices/code-quality/typescript/`, except `single-source-of-truth.md`, which is
`docs/wiki/practices/code-quality/single-source-of-truth.md`, and
`conditional-branching/narrowing-check-stand-ins.md`, which is
`.rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md`.

| Id  | Check                            | What to look for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | The form that replaces it                                                                                                                                                                                                                                                | Rule                                                                                        |
| --- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| T1  | Widened types                    | An annotation, a parameter, a return type or a field typed wider than what it holds or handles: `string` over a union, `Record<string, …>` over a known shape, `string[]` over a tuple, `readonly string[]` over literals, `number` over a set of numbers, a return wider than what is returned (`\| null` never returned, `Promise<unknown>` over a known shape), a parameter admitting members the body refuses by returning, logging or throwing, and an annotation over a literal table where `satisfies` would check it; also a forwarded value narrowed to the members it carries today                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | The inferred type or the literal union; `as const satisfies`; a parameter of the members handled (`Exclude<…>`), narrowed by the caller; the source's own type (`Source['field']`) on a value passed through                                                             | `type-widening.md`                                                                          |
| T2  | Literal sets                     | A finite set declared without `as const`, or in another form than a string `enum` (a frozen object in a file Node runs directly, a `readonly` array only where order is data or the set is a subset); a union declared separately from its runtime members; a value that is a label rather than a slug, outside a set another system owns; a model split into one record per property; a model accessor returning a wider type than the record holds; an input typed as the enum where `` `${Set}` `` fits, or a contract field typed as the template literal; a subset listed with `Extract` or a bare literal union, or one with runtime members not declared `as const satisfies readonly Parent[]`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | One declaration with the type derived from it; one model record `as const satisfies Record<Set, { … }>` with a generic accessor; `Subset<Parent, …>`                                                                                                                     | `identifier-sets.md`, `type-guards.md`, `exhaustiveness.md`                                 |
| T3  | String shapes                    | A `string` standing for a finite set; a string with a fixed prefix, suffix or join not typed as a template literal; a template slot typed `${string}` where its part is one of a set; a name built from other sets written out by hand; two kinds of id sharing `string`; a runtime string entering a narrow string type without a guard. Free text, a forwarded value and a composition past the compiler's union limit keep `string`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | A literal union; a template literal type; a template composed from the parts' types, with key remapping and the intrinsic casing types; a template literal or branded type per kind of id; a guard checking the shape                                                    | `string-types.md`                                                                           |
| T4  | Discriminated unions             | Independent optional or nullable fields standing for one status or form; a union member not closed with `?: never` against the other members' fields; values present together, absent together or derived from one source, declared apart as two fields, parameters, props, pieces of state or return values; a consumer checking more than the discriminant to use a property                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | One member per form, selected by a discriminant and closed with `?: never`; the dependent values as one value, with `\| null` on the group                                                                                                                               | `discriminated-unions.md`                                                                   |
| T5  | Invariants held outside the type | An invariant the logic relies on that something other than the type holds: a database `CHECK` constraint, a unique index, or a status the entity documents as derived from mutually exclusive columns, while the type lets those fields vary; a spec asserting at run time what a type could prove, such as two lists checked for overlap or a map checked for a missing key; a comment saying what a value "will always" be; logic correct only because of how another site is written today                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | The type that states the invariant, usually a T4 union mirroring the constraint or a T16 proof, with the spec's runtime assertion deleted                                                                                                                                | `compile-time-errors.md`, and this lens                                                     |
| T6  | Restated shapes                  | An export, a data transfer object (DTO) or a wire shape restating its entity field by field; a type declared beside its schema; a parameter of a schema-backed input typed by hand; a shape, a set, a mapping or a threshold declared twice; a field restating a union the domain already declares                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | A mapped type over a `Pick` of the entity; `z.infer<typeof Schema>`; the domain's own type (`Entity['kind']`); one declaration, with any second copy generated and checked                                                                                               | `single-source-of-truth.md`, `type-widening.md`, `type-coercion.md`                         |
| T7  | Readonly                         | A declared property without `readonly`; the modifier omitted across a whole type rather than on exactly the properties assigned after construction; an existing `readonly` removed to make a write compile; `readonly` put on the value type in place of the key                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `readonly` on every property, omitted only where an accumulator or a builder assigns it; a fix at the write, such as a spread or one expression                                                                                                                          | `types-interfaces.md`                                                                       |
| T8  | Interfaces and types             | An interface where an index signature is needed, such as a shape passed where a `Record` is expected; a `type` declaring props, a class contract or a parameter object; a class contract not named `I` plus the class, or `I` plus the role where several classes implement it; an `I` prefix on a shape no class implements; blank lines between members                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | An `interface` by default, and a `type` for an index signature, a union, a tuple, a mapped or conditional type, or an alias of a primitive or function type                                                                                                              | `types-interfaces.md`                                                                       |
| T9  | Coercions                        | `as` on data the compiler did not derive from this repository; `as unknown as` or `as any as`; `!`; `any` outside an inference position; `as` where `satisfies` compiles; `await res.json()` not annotated `unknown`; a sanctioned assertion asserting from a wider type than it needs, standing where an overload set fits, or lacking its justifying comment; `parse` where the caller handles the failure, a discarded `safeParse` failure, and a schema checking shape where the value has a range                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | A guard, an assertion function or a Zod schema, chosen under "Replacing a Coercion: a Guard, or a Schema"; `unknown`; `satisfies`; `\| null` where the value may be absent                                                                                               | `type-coercion.md`, rated by "Type Coercions Are Rated by What the Check Would Have Caught" |
| T10 | Guards                           | A guard that is not total; a cast on the reference rather than the value; a hand-written guard where `enumGuard` is reachable; a guard parameter typed `any`, or `unknown` where it narrows within a known union; a format check narrowing to `string` rather than to a brand; a hand-written guard over a large shape or at a trust boundary; an assertion function where both branches are legitimate, or a guard turning a bug into an early return; an assertion function that restates its guard or throws a bare `Error`; a hand-written guard re-deriving its members on every call; an uncalled guard over a union that already exists                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `enumGuard`; the cast on the argument; a branded type with its guard, assertion and normalizer, none deleted for having no caller; a Zod schema; `assertX` built on `isX`, throwing a `TypeError` that names what arrived                                                | `type-guards.md`, `type-coercion.md`                                                        |
| T11 | Exhaustiveness                   | A `default`, a trailing `else` or an unconditional trailing `return` producing a real value over a finite type, or a `default` throwing a generic error; a lookup typed `Record<string, T>`, `Partial<Record<Union, T>>` or left unannotated; a return annotation admitting `undefined` (`ReactNode`, `\| undefined`) on a dispatch; a `never` guard where a record or an annotated return fits; an `if` chain not ending in `return assertNever(…)`; a comparison or `.includes`/`.has` test choosing on a finite type; a record keyed by a finite type read as the value a branch turns on: the whole test of an `if`, a ternary or a loop, an operand of `&&`, `\|\|`, `!` or `??`, a `switch` discriminant, or a value compared against a literal, whatever its value type, and never a record's value compared with another input, which is data (not a strict `===` or `!==` that is the whole expression body of a `.filter`, `.find`, `.findLast`, `.findIndex`, `.findLastIndex`, `.some` or `.every` callback and reads the callback's own first parameter, and not a strict `===` or `!==` against one member that names a boolean); a function, method or getter whose answer is only whether a finite-set value is a given member or group of members, whatever its body; untrusted input coerced or dispatched before it is validated; a form control repeating an intent's wire string | A record keyed by the union where the value is the result; a `switch` over the key where the answer steers a branch; a function with an annotated return dispatching with a `switch`; a `never` guard only past the gate; a guard with an early exit before the dispatch | `exhaustiveness.md`                                                                         |
| T12 | Indexed access                   | An index access or an array destructure whose index nothing nearby bounds, typed without `\| undefined` (`parts[0]`, `parts[parts.length - 1]`, a destructured `split`, `filter(…)[0]`); a `Record` with a non-finite key not declared `Partial`; a truthiness check on an index access that was not widened; an element type restated rather than derived; an index bounded by one collection used on another; a function that needs an element taking a collection its signature lets be empty                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `at()`, `find`, `for...of` or `entries()`; `Partial<Record<K, V>>`; `(typeof rows)[number] \| undefined`; a `readonly [T, ...T[]]` parameter                                                                                                                             | `indexed-access.md`                                                                         |
| T13 | Branch narrowing                 | A boolean standing in for a narrowing check, above all one passed across a boundary; a local copying a binding a guard already narrowed; a branch nothing can reach                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | The narrowing check itself, tested where its narrowing is used; narrowing in place, read through the binding the guard narrowed; the unreachable branch deleted                                                                                                          | `conditional-branching/narrowing-check-stand-ins.md`, `conditional-branching.md`            |
| T14 | Signatures                       | Two positional parameters sharing a type, a pair included; a positional parameter the function's name does not imply, such as a flag; an overload reordering positionals; an argument drawn from a type parameter (a default, a selected value, an initial state, a key into a supplied record) not marked `NoInfer`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | The positionals the name implies, then one `<Function>Options` object; a named shape for a pair; `NoInfer<T>`                                                                                                                                                            | `function-signatures.md`, `type-widening.md`                                                |
| T15 | Optional keys and mapping        | A conditional spread per optional key; a JSON payload pruned or guarded with spreads; keys present together under one condition split per key; properties passed through unchanged restated in a mapping where at least half pass through; an exclusion left to a spread rather than destructured; an override written before the spread; a deliberate subset written inline rather than as a named function over `pick`; an exclusion list repeated across a module's mappings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `pruneObject`; the payload with its `undefined` values in place; one spread for a group; destructure, spread, then the overrides; a named function over `pick`; one helper typed with `Omit`                                                                             | `optional-keys.md`, `object-mapping.md`                                                     |
| T16 | Compile-time errors              | A guard, a warning, a throw, a fallback value or a silent return inside typed code where a type could refuse the input; a state the code should not reach that fails nothing, such as a heading rendered above an empty list; two lists that must stay disjoint with nothing proving it, or proved by `Exclude` over a pattern or by a check placed after both lists; a list that must cover a shape, or a collection that must cover a set, with nothing proving it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | The type that refuses the mistake; a `satisfies` target intersected with a mapped type of `never` keys over the first list; `as const satisfies Record<ListMember, keyof Shape>`; a record keyed by the union, with the collection derived from it                       | `compile-time-errors.md`                                                                    |

- **A check applies to a unit wherever the unit carries its construct**, and the lens rules on every
  check that applies.
- **A finding names its check id** beside the rule page it cites.
- **T11 also reports any `switch` over a boolean value**, nullable ones, `switch (true)` and
  `switch (false)` included.
- **A boolean is not a finite type for T11's other cases**, a discriminated union's boolean tag
  included.
- **T13 rules on a branch only where the types decide it.** The shape of branching, values standing
  in for a case, and the functions a branch calls and what they return are the simplicity lens's,
  `.rule-library/review-focus/simplicity.md`.
- **T9 is rated by the coercion section**, and every other check by the rating table.
- **A finding no other check names is ruled under T5** where nothing establishes what the logic
  relies on, and under T16 where a runtime check inside typed code does.

## Read the Code for What Its Types Leave Unsaid

Read each added or changed unit whole:

- **The type**: the declaration itself
- **Its producers**: the code that produces values of it
- **Its consumers**: the code that consumes those values
- **The schema behind a type that mirrors stored data**: the entity and its migration's constraints
- **The specs that assert the type's invariants**: the cases that check what the type holds

The schema and the specs are read because either can state an invariant the type omits. For each
unit, work out what has to be true for the logic to be correct, and find where that is established:

- **In the type**, where the compiler enforces it for every consumer. This is the target.
- **In a runtime check**, which is right at a boundary where data arrives untrusted, and anywhere
  else is the type being looser than the data (T16).
- **Nowhere**, where the code is correct only because of how another site is written today (T5).

The second and third are where findings come from. Each sign below shows that a type leaves
something unsaid, and names the check that rules on it:

- A check that can never fail, or a fallback for a case that cannot occur: T16, or T13 for a branch
- An assertion: T9; an optional chain on a value that is always present: T1 or T4
- A `default` that returns a real value: T11
- A record keyed by a finite type read as the value a branch turns on, or as a `switch`
  discriminant: T11
- A `string` or a `number` standing for a finite set: T3, or T1 for a number
- Values that travel apart and are only ever valid together: T4
- A shape declared twice: T6
- A comment explaining what a value "will always" be: T5
- A spec asserting at run time an invariant a type could prove, such as two lists checked for
  overlap or a map checked for a missing key: T5, with the proof from T16
- An invariant the schema holds that the type ignores, such as a database `CHECK` constraint, a
  unique index, or a status the entity documents as derived from mutually exclusive columns, while
  the type lets those fields vary independently: T5
- A `string` field restating a union the domain already declares, where the field could derive from
  that union or from the source column's type (`Entity['kind']`): T6
- An export, a data transfer object (DTO) or a wire shape restating its source entity field by
  field, where a mapped type over a `Pick` of the entity would derive it: T6
- A literal list or record typed wider than its literals (`readonly string[]`,
  `Record<string, string>`), so no other declaration can use its names as a type: T1, or T2 for the
  set's declaration
- A declared property without `readonly`: T7
- Independent nullable or optional fields standing for one status, where a discriminated union would
  carry it: T4

Each sign is a place to look behind, never the list of what to find: the finding is whatever the
code relies on that its types do not guarantee, ruled under the check that names it.

## A Finding Names the Type That Would Carry It

A finding states what the code relies on, where that is established today, the type that would
establish it, and the code that goes away once it does.

```text
Disallowed: a looseness is named, and nothing says what it costs or what replaces it.
  "[🟠 fix] `shippedAt` could be typed more precisely."

Correct: what the logic relies on, the type that guarantees it, and what that removes.
  "[🟠 fix] T4: `describeOrder` reads `order.shippedAt` after checking only
   `order.status === 'shipped'`, which is safe because the one producer sets both together. Nothing
   ties the two: a shipped order with no `shippedAt` type-checks and renders `Invalid Date`. A
   `shipped` member carrying a required `shippedAt` makes the first check enough, and the fallback
   below it goes."
```

Cite the rule a finding falls under where one covers it. A finding no rule lists needs none: this
lens is its authority, stated as a requirement at the rung its cost earns.

## The Table Is Built Before Any Row Is Ruled On

The table is built from every unit the diff adds or changes (a type, a function, a component, a
hook, a class) and every check that applies to it:

- **One row per unit per check that applies.** A check applies where the unit carries its construct:
  a union type is subject to T4 and T11, a DTO to T6 and T7, a function that indexes a collection to
  T12, and every unit carrying an `as`, a `!` or an `any` to T9.
- **The columns are `Unit`, `Check`, `The logic relies on`, `Established by` and `Verdict`.** The
  Check cell carries the id and the name, and a finding's Verdict cell carries the form that
  replaces what the unit has.
- **A unit no check applies to takes one row**, with `-` in the Check column.

```text
| Unit          | Check                               | The logic relies on                  | Established by                   | Verdict                         |
| ------------- | ----------------------------------- | ------------------------------------ | -------------------------------- | ------------------------------- |
| OrderSummary  | T6 Restated shapes                  | Its fields matching the `Order` type | A hand copy of five fields       | A mapped type over a `Pick`     |
| OrderSummary  | T7 Readonly                         | No consumer writing a field          | `readonly` on every property     | Correct                         |
| Order         | T4 Discriminated unions             | `shippedAt` set exactly when shipped | Nothing; the one producer        | A member per status, `?: never` |
| Order         | T5 Invariants held outside the type | The status rule the `CHECK` holds    | The constraint alone             | The T4 union carries it         |
| describeOrder | T11 Exhaustiveness                  | Every `Status` member labelled       | A `switch` with annotated return | Correct                         |
| ItemTags      | T2 Literal sets                     | The tags being one closed set        | A `string[]` with no `as const`  | A string `enum`                 |
| tagLabel      | T1 Widened types                    | Only a tag reaching the lookup       | A `string` parameter and a guard | A parameter typed by the set    |
| EmptyCart     | -                                   | Nothing its types carry              | -                                | Correct                         |
```

The rows whose verdict is not `Correct` reach the review. Where every row is `Correct`, the body's
closing table carries one row, `TypeScript ✅`, with the count of units read and the count of checks
ruled on across them.

## Type Coercions Are Rated by What the Check Would Have Caught

`as T` on a value the compiler did not derive from code in this repository withdraws a check. How
that finding is rated, and the floor it never drops below, are
`workflow/code-review/review-findings.md`'s, under "Two Defects a Reviewer Is the Only Checker For".
This lens decides which of three outcomes a coercion is:

| The coercion…                                                           | Rung           |
| ----------------------------------------------------------------------- | -------------- |
| Can let a wrong shape reach something downstream that then misbehaves   | `blocking`     |
| Is safe where it stands, avoidable, and withdraws a check anyway        | `fix`          |
| Is the only way to express a type-level fact the compiler cannot derive | **no finding** |

- **Blocking.** The coerced value crosses into something that acts on it: a request handler, a
  database write, a render that indexes it, a message put on a queue. The test is whether a value
  that does not match the asserted type produces a wrong outcome somewhere the author is not
  looking.
- **Fix, the default.** The coercion is correct where it stands, a guard or a schema is available,
  and it costs only the check it withdrew. It is never rated below `code-review.md`'s floor.

### Replacing a Coercion: a Guard, or a Schema

`type-coercion.md` draws the line between a hand-written guard and a Zod schema, under "Validating
Unknown Data". Quote its tell in the comment: a guard that cannot typecheck without an assertion has
already answered the question.

Where a schema is present but misused, the same section sets three further checks, each its own
finding:

- `safeParse` against `parse`
- A discarded failure
- A type declared beside its schema rather than derived with `z.infer`

A schema that validates only shape where the value has a range (a non-empty string, a non-negative
integer, a bounded number) is a weaker check than the value needs. Say so where the constraint is
knowable.

### A Coercion With No Finding: the Type-Level Cases

`type-coercion.md` names three situations where an assertion is legitimate, under "Where an
Assertion Is Legitimate", all about what the **compiler** cannot see. Read each case's conditions
there: an assertion the rule asks to be an overload set, or one asserting from a wider type than it
needs, is not the sanctioned form.

Raise nothing for the sanctioned form. Check only that the comment justifying it is present and says
why the claim is sound, which `code-quality/style/commenting/comments.md` treats as the case that
survives extraction. The guard-argument cast, as in
`PipelineStages.includes(value as PipelineStage)`, carries no comment requirement, per
`docs/wiki/practices/code-quality/typescript/type-coercion.md`.

### A Coercion in a Spec Is Capped, Not Excused

`docs/wiki/practices/code-quality/testing/safety-standards.md` governs specs **unrelaxed**, so a
coercion in a spec is a finding on the same terms as in source. Only the ceiling changes: a cast in
a spec cannot reach production, so it never reaches `blocking`, and the floor stays `fix`.

## What This Lens Does Not Raise

- **A type the diff neither added nor changed**, unless code the diff adds exists to compensate for
  it
- **A runtime check at a boundary that receives untrusted data**, which is the correct place for one
- **A mismatch the compiler reports**, which is the author's to see

## Rating

A finding this lens raises starts at `fix`, and a type coercion takes the rung its own section sets.
Every other finding is rated by its kind:

| The finding                                                                            | Rung                                                          |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| A type that lets a wrong value reach a consumer that mishandles it                     | A correctness finding, rated by what breaks, up to `blocking` |
| Logic correct only by arrangement, or a type that hides a state a consumer must handle | `fix`                                                         |
| A tightening that only records what already holds                                      | `fix`                                                         |
