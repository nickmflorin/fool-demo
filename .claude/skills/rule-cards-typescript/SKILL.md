---
name: rule-cards-typescript
description: Holds the requirements cards of the rules held on every tracked typescript file, preloaded by agents through their skills list.
user-invocable: false
---

rule-card code-quality/data-transformations 94f413d13972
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

rule-card code-quality/deprecated-apis c3914b64248d
# Deprecated APIs

New code never calls, renders, extends or re-exports a declaration whose JSDoc carries
`@deprecated`. The tag names what replaces it, and the replacement is what the new code uses. Take a
shared component whose tag names its replacement:

## A Replacement the Tag Places in the Consumer Is Declared There
- **Where the tag says the replacement belongs to the consuming application, declare it there, in the layer `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` places it in.**
- **Never copy the deprecated body into the call site.**

## Copied or Moved Code Keeps Its Call
- **Code carried across as it stands (a component extracted from a route, a module moved between folders, a block copied into a new file to be adapted later) keeps a deprecated call where replacing it would widen the change past what it was for.**
- **The exemption lasts as long as the code stays as it was carried.**

Full rule: .rule-library/code-quality/deprecated-apis.md

rule-card code-quality/iteration-passes 45f0bfb48928
# Iteration Passes

Loop as little as the result needs. Work over one source is one pass: whenever code walks the same
values more than once, whether adjacent or a few lines apart, collapse the walks into one pass that
produces every result. Each extra traversal is one more thing a reader follows and one more place
the two can drift apart.

- **Every form of looping counts**: an array method or a chain of them, a `reduce`, a `for`, `for...of` or `while` loop, a recursion over the members, a spread or `Array.from` that copies a collection, and any other code that accumulates a result by walking values.
- **Before writing a loop, look for one already walking the same values, and do the work there.**
- **Two results built from one collection are accumulated in one pass.**
- **Two aggregates over one collection, such as a count and a total, are one `reduce`.**
- **A pass that maps a collection to a shape and a pass that then re-reads that shape to derive something are one pass where the derivation can run on the element.**
- **Two passes stay only where the sources differ, where the second pass needs the first pass's finished result (a total, a sorted order, a lookup built from every element), where one pass can stop early (`find`, `some`, `every`) and the other cannot, or where the collection is a small fixed set, such as a handful of literal members, whose chain stays in whatever form reads best.**
- **A chain is read for an intermediate array that exists only to be consumed by the next call, and that array is folded into the call.**
- **A `filter` whose output only feeds a `map`, `flatMap`, `find`, `some`, `every` or `forEach` is folded into one call.**
- **Feeding a `map` or a `flatMap`, the two become one `flatMap` that returns `[]` for a dropped element.**
- **Feeding a `find`, `some` or `every`, the predicate carries the filter's condition.**
- **Feeding a `forEach`, the callback tests the condition before acting.**
- **A spread into a new array only to run one method over it is the same throwaway array: call the method on the source, or iterate it directly.**
- **Two passes that build a collection and then test it are one where one pass can answer the question: a `Set` built only to ask whether any member matches is a `some`.**
- **A condition a loop cannot change is decided before the loop, per `docs/wiki/practices/code-quality/variable-economy.md`.**
- **Readability wins where folding hides a branch a reader needs.**

Full rule: .rule-library/code-quality/iteration-passes.md

rule-card code-quality/readability 3acb3dd7cdd7
# Readability

Optimize for the reader, not the writer. Each lever below cuts how much a reader holds at once:

- **Directness: code is as direct as the number of things that stand between an input and its result (bindings, passes over a collection, transforms of a value, operations and operands), so among correct forms write the one with the fewest.**
- **Conciseness means fewer of those things, never fewer characters.**
- **Before adding a binding, a pass, a transform or a branch, ask whether the code can reach the result without it.**
- **Novelty: avoid novelty in function shapes, operators and syntactic sugar, and reuse the pattern already in the codebase.**
- **Conditional simplicity: keep tests as short as possible, and prefer a sequence of one logical operator over a mix of operators in one conditional.**
- **Nesting: where deep nesting is genuinely required and forms a clean seam, isolate it in its own function.**
- **Never flatten a nested fork into joined conditions to save indentation: combinations are the cost, not depth.**
- **Combinations: the cost is the number of combinations of cases a reader holds at one line, so conditions tested side by side at one level multiply them and a condition nested inside a branch only adds.**
- **Fork first on the fact that separates the work, handle each case wholly inside its branch, and test a further fact only inside the branch where it matters.**
- **Never write a combination of cases that cannot happen, and keep sibling branches mutually exclusive, so every input takes one path.**
- **Test raw inputs at the branch, and never fold several into a variable for a later condition to read.**
- **Extract a function for work several paths share, parameterized by what differs and called from each path, never hoisted behind a condition that joins theirs.**
- **Extract a function at a clean seam, where the caller needs only inputs and a result.**
- **Return a value from a function on each path rather than reassigning one local along the paths.**
- **A nested test with none of those grounds stays inline.**
- **Where no named pattern fits, ask how many combinations a reader holds at this line and whether another structure holds fewer.**
- **Variable distinction: use descriptive, visually distinct names made of whole words.**
- **Never use a single-letter variable or parameter, and never shadow a variable.**
- **Variable liveness: declare a value close to its use, and do not carry one across a function boundary when it can be recomputed or passed.**
- **Dependency order: logic that depends on other logic in the same file sits below it; declare helpers, constants and types above their first consumer.**

## Neighboring Rules
- **Source text**: `docs/wiki/practices/code-quality/style/source-text.md` sets that no blank line comes before a `return`, and the rest of the text no formatter rewrites.
- **Variable economy**: `docs/wiki/practices/code-quality/variable-economy.md` sets what "fewer variables" means in practice: a collection declared as one expression rather than a push-accumulator, a value read through its owner rather than aliased, a result returned as the expression that produces it, a loop-invariant condition hoisted out of its loop, and when a binding earns its name.
- **Iteration passes**: `docs/wiki/practices/code-quality/iteration-passes.md` sets what "fewer passes" means in practice: work over one source is one pass, and two loops over the same collection are collapsed into one that produces every result.
- **Data transformations**: `docs/wiki/practices/code-quality/data-transformations.md` sets what "fewer transforms" means in practice: the original model travels through a flow unchanged, and a derivation is applied by the last consumer that needs it.
- **Conditional branching**: the decidable TypeScript form of the branching levers is `docs/wiki/practices/code-quality/typescript/conditional-branching.md`.

## Less Code, Not More Abstraction
- **Express a pattern that repeats across many lines in less code.**
- **Inline an abstraction that exists for one caller, unless it carries an explanation the extraction gate in `docs/wiki/practices/code-quality/style/commenting/comments.md` sends to a declaration.**
- **A one-caller function stays where it is a clean seam or returns a value per path.**
- **Remove an operation that a later operation undoes or an earlier one already guarantees**: a value converted to a shape only to be converted back, a check for a case the type or an earlier guard rules out, a default applied to a value that cannot be absent.
- **Write a flow that can be stated directly as the direct statement, never as steps that arrive at it.**
- **Suggest a refactor when it results in less code, and prefer the correct fix over the simplest one.**

## File Size
- **A source file stays under 500 lines; a test file, under 800.**
- **Split a file that cannot grow along its natural seams.**

Full rule: .rule-library/code-quality/readability.md

rule-card code-quality/single-source-of-truth 77d6bbe21eb9
# One Declaration Per Fact

A fact the repository enforces (the members of a set, a mapping between two things, a threshold, a
list of allowed values) is declared **once**, in a form every consumer can read. Every other place
that needs it derives it, imports it, or is generated from it and checked.

## The Declaration Form Decides What Can Read It
- **Never declare a value in a JSON file where literal types are wanted.**
- **Declare a value in the form its widest consumer can read, never the nearest consumer's.**
- **A value read by TypeScript only is declared in a `.mts` module, `as const`, with the type derived.**
- **A value read by TypeScript and by a tool that cannot import it is declared in the same module, with the other form generated.**
- **A value a documentation table restates is declared in the same module, with the table checked against it.**
- **A consumer that can import the module does**, a CommonJS one included, since Node strips a module's types on `require`.
- **Derive the schema and the literal types from the one declaration**, as a workspace-type taxonomy derives its zod schema from its `as const` members.

## Prose Restates and Is Checked, Never Trusted
- **A restated set is held to its declaration by a check that ships in the same change as the table.**

## Deriving From Prose Is Not Deriving From Data
- **Never derive a value by parsing a sentence.**
- **Declare the value as data and read it.**

## Where a Second Copy Is Genuinely Required
- **The generated file carries a header naming its source.**
- **A script regenerates the generated file.**
- **CI fails when the two disagree.**
- **A copy nobody regenerates and nothing compares is disallowed, whatever the reason for it.**

Full rule: .rule-library/code-quality/single-source-of-truth.md

rule-card code-quality/spread-order 34f241d35dcf
# Spread Order

A spread communicates intent twice. Where a member sits against a spread says who wins, because a
later member overwrites an earlier one. What is pulled out of a spread says who uses it, because a
property taken out of an object is one the function keeps for itself. Both are chosen for that
meaning, in an object literal, a JSX element and a function signature alike, and never for
appearance.

## A Member Sits Where Its Precedence Says
- **A default goes before the spread**, where the spread may override it.
- **A value the code owns goes after the spread**, where it visibly wins.
- **Never place a member before a spread it is meant to override, and never after a spread it is meant to yield to.**
- **Order by that intent even where the spread can never carry the key.**

## A Property Is Pulled Out Only Where This Function Alone Uses It
- **Destructure a property out of an object only where this function, method or component uses it for itself and does not pass it on.**
- **A property the child also takes stays in the object, including one this function changes on the way through.**
- **The same holds wherever a function spreads an object into a function it wraps or chains**, not only in a component.

## Two Spreads State Which Source Is Weaker
- **One spread per literal is the norm.**
- **Where two spreads sit in one literal, the later wins on every key they share, and the order states that on purpose**: the weaker source comes first, as in `{ ...defaults, ...options }`.

## A Copy With One Change Is the Spread, Then the Change
- **A copy with one change writes the spread first and the change after**, never the change first.

## A Spread Never Only Restates
- **Remove a spread followed by members that re-assign every key it carries.**
- **Remove a spread of an object into a literal with nothing else in it where the object itself would do.**
- **A deliberate shallow copy that protects an input from mutation stays.**

## An `undefined` Member Still Overwrites
- **A member after a spread overwrites even with `undefined`.**
- **Write a conditional override as the property itself, falling back to the spread's value**, as `label: label ?? button.label`.
- **Where `null` is a value the override carries, test `undefined` alone**, as `note: note === undefined ? button.note : note`.
- **Where a whole object of optional overrides is applied, spread it through `pruneObject`, from `@larder/lib/primitives`**, as `{ ...order, ...pruneObject(overrides) }`, so a key holding `undefined` overwrites nothing.
- **Never write the override as a conditional spread, and never as the bare member after the spread.**

## JSX Props Follow the Same Rule
- **A prop in a JSX element sits against `{...props}` by the same precedence.**

## What the Tooling Checks
- **`perfectionist/sort-objects` and `perfectionist/sort-jsx-props` sort the members between two spreads and never move a member across one**, because each treats a spread as the boundary of a separate group.
- **`react/jsx-props-no-spread-multi` forbids spreading the same expression more than once in one JSX element.**

Full rule: .rule-library/code-quality/spread-order.md

rule-card code-quality/style/destructuring/destructuring-member-reads e6b880253bf1
# Destructuring Member Reads

A member of a call's result that is bound to a name is read by destructuring the call. This holds
for destructuring in general and for a React hook's result in particular.

- **A member bound to a name is destructured from the call, and the pattern nests where the member is nested.**
- **A bound member is never chained off the call, whether the chain feeds a pattern or a plain binding**, apart from the `length` read in "A Bound `length` Read".
- **A member picked by a computed key stops at its parent.**
- **A member used once, directly, may be read off the call**: as the value a `return` hands back, as an argument, or as an operand of a larger expression, where no name is bound to the member and destructuring would add a binding `docs/wiki/practices/code-quality/variable-economy.md` refuses.

## What Counts as a Call's Result
- **What `new`, a tagged template or a dynamic import hands back counts as a call's result.**
- **A member read off an awaited call, as in `await load().detail`, is destructured from the call without the await, and the member is awaited afterwards**, as in `const { detail } = load(); await detail`.

## A Bound Member in a Class Field
- **A member chained off a call never initializes a class field, because a field takes no pattern**, apart from a synchronous `length` read.
- **The constructor assigns the field, either by destructuring the call or by assigning the member straight to the property, which binds no name.**
- **A static field is assigned in a `static {}` block, because it has no constructor.**

## A Bound `length` Read
- **A `length` read chained off a synchronous call is bound as it is written, in a declarator, an assignment or a class field.**
- **A `length` read off an awaited call binds the awaited result to a name first, then reads `length` off that name.**

## Reads Outside the Destructuring Member Rule
- **A member assigned to a property of an object, as in `this.total = load().total`, binds no name and stays as it is.**
- **A value already bound stays as it is**, and `docs/wiki/practices/code-quality/variable-economy.md` still bars destructuring it in a function body.
- **A pass-through prop stays as it is**, and `docs/wiki/practices/code-quality/react/prop-funneling.md` still has it read off `props`.
- **A member read inside an expression off a bound name stays allowed**, because the expression chains nothing off a call.
- **A chained call stays as it is.**
- **A hook call is bound as a statement whatever is read from it**, per `docs/wiki/practices/code-quality/react/custom-hooks/hook-result-binding.md`, so a member is never read directly off a hook call.

## What the Destructuring Member Lint Decides
- **The lint fixes no shape but a declarator rooted in a call or an awaited call.**
- **The writer and the model hold every shape the lint does not decide, and the next six lines name them.**
- **A read behind optional chaining is the writer's and the model's**, as in `load()?.total`.
- **A parameter default is the writer's and the model's**, as in `signal = new AbortController().signal`.
- **A member chain that a TypeScript type wrapper (`as`, `satisfies`, `!`, a type assertion or an instantiation expression) wraps on a link of the chain or on an awaited call is the writer's and the model's**, as in `load().at(-1)!.name` or `(await load() as T).items`.
- **A chain holding a computed link with a numeric or string literal key is the writer's and the model's**, as in `load().rows[0]` or `load()['a-b']`.
- **A declarator whose binding carries a type annotation is the writer's and the model's.**
- **A capitalized module-scope constant whose name differs from the member's is the writer's and the model's**, exported or not.

Full rule: .rule-library/code-quality/style/destructuring/destructuring-member-reads.md

rule-card code-quality/style/destructuring/destructuring-renames 94d4261aadfa
# Destructuring Renames

A destructuring pattern keeps each property under its own name and renames one only to resolve a
name collision.

- **The rule applies to a parameter as well as to a `const`.**
- **A collision is another binding of that name in the same scope, or one a nested scope would shadow where `no-shadow` is at `error`.**
- **A rename to something a reader might prefer is not a collision.**
- **A rename that keeps the names a consumer used before a refactor is not a collision.**
- **A prop takes a different name at the prop, as `state={available}`, and never through a local renamed to match it.**

Full rule: .rule-library/code-quality/style/destructuring/destructuring-renames.md

rule-card code-quality/style/local-binding-names dcb0f657ab6c
# Local Binding Names

A binding declared inside a function or a block (a variable, a parameter, a catch parameter or the
name of a nested function) is camelCase, however it is declared, apart from the bindings that keep
their names, which the last section lists. The rule keys on module scope, not on the `const`
keyword.

- **A local name may open with `_` or `$`, and a name made of those characters alone is allowed.**

## Local Bindings That Keep Their Names
- **A binding that keeps a destructured property's own name through a shorthand property, defaulted or not, keeps its name.**
- **A binding whose initializer is a class expression keeps its name.**
- **A binding used as the callee of `new` keeps its name.**
- **A binding whose name is rendered as a JSX element anywhere in the file keeps its name.**
- **A function that renders JSX or calls a hook keeps its name.**
- **A binding whose name the camelCase conversion leaves unchanged keeps its name**, such as one holding a `$` after its first letter.
- **A PascalCase binding passed as a value under a key that React Router or Testing Library reads as a component keeps its name**, whether the key is a JSX attribute or an object property.
- **A PascalCase binding that is the first argument of `createElement` keeps its name.**
- **A PascalCase binding that is the superclass of a class, or the right side of `instanceof`, keeps its name.**
- **A PascalCase binding that React's `memo`, `forwardRef` or `lazy` wraps or initializes keeps its name.**
- **A PascalCase function whose body is only `null` or `return null` keeps its name.**

Full rule: .rule-library/code-quality/style/local-binding-names.md

rule-card code-quality/typescript/compile-time-errors 4fc89843c199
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

rule-card code-quality/typescript/conditional-branching 608213d00c1d
# Conditional Branching

Conditional logic is minimal, non-redundant, and structured so that no branch exists only because of
how the conditional was written: a state the structure permits but the logic cannot produce. Branch
on the discriminating fact itself, test it once, and let the compiler's narrowing carry the result.
The shape of a whole function or method body that decides is
`.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md`, a value
standing in for a case is
`.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`, a boolean or
a local standing in for a narrowing check is
`.rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md`, when a
branch's work becomes a function is
`.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`, and what that
function takes and returns is
`.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`.

## Mutually Exclusive Branches Form One Structure
- **When conditions exclude each other, write one chain (`if`/`else if`/`else`, or early returns), never a sequence of independent `if` statements accumulating into a mutable local, whose value widens to `| undefined`.**

## A Branch That Exits Is an `if` Block, Never a Ternary
- **Never fold an early exit in front of further work into a ternary; write it as an `if` block with an early `return` (or `throw`).**

## Decisions Are Isolated, Never Interleaved
- **Each branch structure carries one decision.**
- **Never weave two decisions through one conditional, or split one across a precomputed boolean and a later test that partially restates it.**

## Finite Types Have Their Own Rule
- **When the value branched on is a finite type (a literal union, an `enum`, a discriminated union's tag other than a boolean one), the dispatch must additionally be compiler-verified over every member.**
- **This rule still governs every conditional around the dispatch.**

Full rule: .rule-library/code-quality/typescript/conditional-branching.md

rule-card code-quality/typescript/conditional-branching/branch-function-results ecef56fed6d0
# Branch Function Results

A function a branch calls finishes that branch's work. Whether the work becomes a function at all is
`.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`'s.

## What an Extracted Function Takes and Returns
- **An extracted function returns the whole result of its branch**, never a value or a flag its caller tests again to learn which branch ran.
- **Never pass a flag parameter that makes the function decide again which path called it.**

## A Value for Every Case a Function Is Handed
- **A function returns a value on every path for the cases it is handed.**
- **A member whose whole answer is nothing returns `null` from its own `case`**, per `.rule-library/code-quality/typescript/exhaustiveness/finite-dispatch-statements.md`, as a tier that shows no notice does.

## A Case Only the Function Can Learn
- **Where only the function can learn which case happened, it returns a union with one member per case**, per `.rule-library/code-quality/typescript/discriminated-unions.md`, and the caller dispatches over it with a `switch`.
- **The caller that acts on the cases merges the ones it treats alike, never the function that learned them.**
- **A caller that cannot act on a case returns it unchanged, never as a `null` of its own.**
- **`| null` stays for an absence with one meaning that the function is the first to learn**, per `.rule-library/code-quality/error-handling/result-pattern.md`.

## A Caller Tests the Outcome Its Next Step Claims
- **A caller whose next step claims the effect a call reports on tests that report before the step.**
- **A caller that tests one case of an outcome tests each other case its next step is wrong for.**
- **A caller whose next step claims nothing tests nothing**: a best-effort cleanup, an idempotent write, a log line.

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/branch-function-results.md

rule-card code-quality/typescript/conditional-branching/branch-functions b1f9c0564d10
# Branch Functions

The work inside a branch stays inline by default, and a nested test is written in the branch it
matters to. A function is called for on three grounds, each of which keeps the combinations a reader
holds at a line small without joining the paths back together. An extraction on none of them is
allowed and never required.

## Three Grounds for a Function
- **Extract one function where several paths, at any nesting level and not necessarily adjacent, repeat the same logic or the same pattern differing only in a value, a member or a narrowed type.**
- **Extract a function where the caller needs only its inputs and its result and nothing about how the result is produced.**
- **Return a value from each path of a function, in place of a local declared and reassigned along the paths.**
- **A nested test that meets none of the three grounds may stay inline in its branch.**

## What an Extracted Function Takes and Returns
- **What a function a branch calls takes and returns is `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`'s.**

## No Hoisted Shared Step
- **A step several paths share is never written once outside them behind a test that joins their conditions.**

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/branch-functions.md

rule-card code-quality/typescript/conditional-branching/case-stand-in-values 659e37ee5f07
# Case Stand-In Values

A branch tests the fact that tells its cases apart, where the code first has that fact. A case an
earlier test already knew is never written into a value for a later test to read back.

## A Branch Tests the Original Fact
- **A branch tests the fact that tells the cases apart, where the code first has it, never a value computed from that fact that no longer names the case.**
- **Once a test has told the code which case it is in, that case's work is written inside that branch.**
- **A stand-in is banned wherever it travels: a local, a returned value, an argument or a field.**
- **A stand-in is banned whatever else reads the value.**
- **One empty value the code writes never stands for two causes, and two empty values it writes never tell two causes apart**, as a returned `null` beside `undefined` or `null` beside `true` does.

## Code That Stores a Case Is Rewritten
- **Code that stores a case for a later test is rewritten, never patched.**
- **Work the branches share after the rewrite is a function each of them calls**, per `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`.
- **Where the empty value came from a function, the rewrite crosses the call into that function**, per `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`.

## No Folded Condition Local
- **No local has an initializer that joins two or more inputs (`&&`, `||`, `??`, a ternary) and every reader a condition.**
- **A boolean derived from one input by a computation is still allowed.**
- **A local that is a real value on one path and `null`, `undefined` or `false` on the other, whose empty side a later test reads, stands in for a condition and is never written.**

## The Listed Forms Are Instances
- **Every form this rule lists is an instance of one defect: a case a test knew, written into a value that no longer names it and read back by a later test.**

## What Is Not a Stand-In
- **A value that still names every case is not a stand-in: a union with one member per case, which a later `switch` dispatches over.**
- **A derived value that is data, which every reader renders, stores or computes with and none tests to learn a case, is not a stand-in.**
- **An absence that is a fact of the data is not a stand-in: a lookup that found nothing, a filter that matched nothing, an optional field, a nullable column.**
- **An input whose own type tells an absent value from an explicit `null` is data, not two stand-ins**, as an optional parameter that also accepts `null` is.

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A change that would add a case, a cause or a test to a stand-in converts the stand-in instead, with every function the value passes through**, because those are layers the change passes through, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md

rule-card code-quality/typescript/conditional-branching/exclusive-branch-paths 2d85dd3ee77f
# Exclusive Branch Paths

A whole function or method that decides anything is written as a top-down tree of simple, mutually
exclusive paths, whatever it decides with: an `if`, a `switch`, a lookup, a ternary or an early
return. The cost to minimize is the number of combinations of cases a reader holds in mind at one
line. Conditions tested side by side at one level multiply, because each combines with every other,
including combinations that can never happen. A condition tested inside a branch adds, because it
applies to that branch alone and the combinations the outer branch ruled out are never written.

## Nest Before Joining
- **Test a further fact inside the branch it matters to, at any number of levels, before joining conditions at one level.**
- **Never flatten a nested fork into joined tests to save an indentation level.**

## Branches at Each Level
- **Before writing the body, list the facts it decides on and order them as a tree**, forking first on the fact that splits the work the most.
- **Each level chooses between a few simple, mutually exclusive paths on one fact.**
- **Keep the number of combinations open at the top level as small as the tree allows**, so that code inside a branch reads only what that branch left open.
- **Never write a flat run of conditionals that each test a combination of facts**, where one of those facts has already forked the work.

## Sibling Branches Are Exclusive
- **The branching statements of one block are mutually exclusive, and every input takes exactly one of them.**
- **No operand appears in the tests of two sibling statements of one block where either test joins it with another operand (`&&`, `||`).**
- **A run of exits that each test one operand alone is one chain, and is not that violation.**
- **On any one path through the function, the same test of an input, or its negation, occurs at most once.**

## A Value Standing In for a Case
- **A case stored as a value for a later test, in a local, a returned value, an argument or a field, is `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`'s.**

## Functions a Branch Calls
- **Whether a branch's work moves into a function is `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`'s, and nesting inline is the default.**
- **What such a function takes and returns, and what its caller does with the result, is `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`'s.**

## The Listed Patterns Are Instances
- **Every pattern this rule lists is an instance of one defect, structure that makes cases multiply or overlap, and code that fits none of them is still held to the question of how many combinations a reader holds at a line and whether another structure holds fewer.**
- **A record keyed by a finite type is never the pivot**, per `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.

## What Is Not a Violation
- **A guard clause that exits on an original condition (a parameter, a field, or the result of a call that is the first to learn it) is never a violation, however many such guards open the function.**
- **A value computed before a pivot that is real on every path, such as a loaded row, is never a violation.**

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md

rule-card code-quality/typescript/conditional-branching/narrowing-check-stand-ins 3400be1b30e1
# Narrowing Check Stand-Ins

A narrowing check is branched on where it is made. Its result is never held in a boolean for a later
branch, and what it proved is never copied into a second local.

## No Booleans Standing In for a Narrowing Check
- **Do not assign the result of a narrowing check to a boolean and branch on the boolean where the check itself can be branched on.**
- **Take the discriminating fact itself as the parameter and test it once.**
- **A named intermediate value is right where it groups a long computation, or where the name states a fact the expression derives from one input, and never where it joins several inputs for a later condition.**

## No Local Standing In for a Narrowed Binding
- **Do not declare a local only to hold what a guard has already proved about a binding that is still in scope.**
- **Reject the invalid case and let the compiler narrow the original in place.**

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md

rule-card code-quality/typescript/exhaustiveness a342f2ae5ae1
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

rule-card code-quality/typescript/exhaustiveness/finite-dispatch-statements a4fe8937dea2
# Finite Dispatch Statements

This rule governs an `if` chain or a `switch` that dispatches over a finite type, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

A dispatch over a finite type never takes a catch-all form.

A `default` over a finite type exists only to prove exhaustiveness with a `never` assertion, and
never produces a real value.

An `if`/`else if` chain is admissible only where neither a lookup record nor a `switch` can express
the dispatch, and only when it ends in `return assertNever(value)` (the helper under Approach 3).
The assertion is required rather than preferred, because only a `switch` covering the union earns
the compiler's check from its own cases.

- **Never write an `if`/`else if` chain with no `else`, which falls off the end into an implicit `undefined`.**
- **Never write an `if`/`else if` chain ending in an unconditional `return`, or in an `else` producing a real value.**
- **Never write a `switch` whose `default` returns, renders or throws a real value.**
- **List the labels of cases that share one body together and write the body once**, as `case 'active': case 'pending': return 'open';`, never the same body under each case, and leave a body that reads the switched object under its own label, because each label narrows it differently.

## The Gate on the `never` Guard
- **Write a `default` only when the branch structure fails both questions below.**
- **Delete the `default` if every case can `return`, `throw` or `continue` and the function is annotated with a return type excluding `undefined`.**
- **Use a record where the dispatch can be one.**
- **Keep the `default` of a `switch` that pins an earlier guard clause, whatever the two questions answer**, because the guard is unpinned without it, per `.rule-library/code-quality/typescript/exhaustiveness/finite-member-comparisons.md`.

## Approach 2: Annotate a Return Type That Excludes `undefined`
- **Move the conditional into its own function, annotate a return type excluding `undefined`, and dispatch with a `switch` carrying no `default`.**
- **An annotation of `string | undefined` reintroduces the fallthrough.**
- **When a member produces nothing, annotate `| null` and `return null` from that member's own `case`.**
- **Never annotate `| undefined`, and never `return null` from a trailing branch.**
- **Return the assertion and take no `else`, because `no-else-return` is `error` in `tooling/eslint/src/configs/base/core.mjs`.**
- **An inline `const _exhaustive: never = value` belongs only to a `void` switch (Approach 3, form 2).**
- **In React, a choice of what to render by a member is a record of components keyed by the union, never a function that switches on the member and returns a node**, per `.rule-library/code-quality/react/render-functions-are-components.md`.
- **A dispatch in a component that produces a value, such as a class list or a label, takes this approach, and its annotation excludes `undefined` even where the prop it feeds accepts `undefined`.**

## Approach 3: `switch` With a `never` Guard
- **Use this approach only where the gate is met.**
- **Reach for `assertNever` only after extraction has been tried and failed.**
- **Use `assertNever` wherever the enclosing context can call it.**
- **Use an inline `never` binding where the switch produces nothing and there is nothing to throw.**
- **Brace the `default` that holds the inline `never` binding, and give the binding a leading underscore.**
- **Import `assertNever` from `@larder/lib/typeguards` (`packages/library/src/typeguards/assert-never.ts`) and never declare a copy.**
- **A `default` never absorbs future members and never throws a generic error.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness/finite-dispatch-statements.md

rule-card code-quality/typescript/exhaustiveness/finite-member-comparisons 4e3be00d7f81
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

rule-card code-quality/typescript/exhaustiveness/union-keyed-lookup-records f1e4074b10c9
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

rule-card code-quality/typescript/exhaustiveness/union-subset-types 9f75d8b74c88
# Union Subset Types

This rule governs a type that names a subset of a union, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

The form for runtime members, an array constrained with `as const satisfies readonly Parent[]`, and
the ban on declaring the type and the array apart are
`docs/wiki/practices/code-quality/typescript/type-guards.md`.

- **List a type-only subset with `Subset`, or remove members with `Exclude`.**
- **A subset named by listing members is `Subset`, never `Extract` or a bare literal union.**
- **A tooling workspace imports `Subset` from `@tooling/lib/types`, and every other workspace from `@larder/lib/types`, because a tooling package imports no product workspace.**
- **`Extract` stays correct for a subset selected by shape or pattern, which lists no member: `Extract<Event, { type: 'open' }>`.**
- **Where the subset is iterated, rendered, or checked by a guard, derive the type from the array.**
- **`Subset` does not redeem a separate declaration of the type and the array.**
- **A parent union with runtime members of its own is declared the same way, per `docs/wiki/practices/code-quality/typescript/type-guards.md`.**
- **Invert an existing hand-written parent into an array only as a deliberate change made on its own, never as a cleanup.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness/union-subset-types.md

rule-card code-quality/typescript/exhaustiveness/validated-finite-dispatch 3e3fcc10c647
# Validated Finite Dispatch

This rule governs a dispatch on a value that can fall outside the members handled, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

## Untrusted Input: Validate First, Then Dispatch
- **An untrusted value that is supposed to be a member of a finite set (a form field, a query parameter, a route param, an environment value, a webhook event name) is handled in two stages, in this order, never merged.**
- **Validate first, exit early.**
- **Dispatch exhaustively on the narrowed union**, where every branch is compiler-verified.
- **The guard takes the raw value.**
- **The failure exit is the boundary's, before the dispatch and in its own statement.**
- **A route loader throws or returns a response under 400 for a value outside the set.**
- **A route action parses its submission with its form's schema, the field a `z.enum` of the set, and a failed parse answers through `answerInvalidSubmission(parsed.error)` from `@larder/api-contract/client`, as `{ invalid: true }` under 400**, per `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.
- **A controller throws the framework's HTTP exception.**
- **An internal seam reached with a value from outside throws a `TypeError` naming what was expected and what arrived.**
- **Configuration read at boot throws.**
- **Write no `default` and no `assertNever`.**
- **The enum and the guard live in a hyphen-case `lib` module** rather than the route file.
- **A control that sets the value references a member** as `value={OrdersView.Summary}`, never the wire string.

## A Few Members Handled, and One Answer for the Rest
- **A function whose contract is "these members, and one answer for every other member" of a finite union, and whose caller cannot narrow before calling, runs in the two stages of _Untrusted Input: Validate First, Then Dispatch_.**
- **Declare the handled members once, and derive the guard from that declaration.**
- **Exit early for every other member.**
- **Dispatch exhaustively over the handled set**, through a lookup record typed `Record<Handled, T>` (never `Partial`), or a `switch` over the narrowed value with no `default`.
- **A `default` that returns a real value, and a `Partial` record read with `??`, stay disallowed in this form.**
- **The form applies only where any member can arrive and the caller cannot narrow first.**
- **The size of the union is not the test.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness/validated-finite-dispatch.md

rule-card code-quality/typescript/type-coercion d4cfc27f7e71
# Type Coercion

Validate everything; assume nothing. Every value whose type the compiler did not derive from code in
this repository (an API response, parsed JSON, a caught error, a route parameter, an environment
variable, a fixture file) is untrusted until a runtime check has established its shape.

Three requirements, in order:

- **The third requirement is absolute: never "just this once", never behind a comment promising the author checked, and never as `as unknown as T` outside the one boundary cast the `larder/no-unknown-downcasting` entry in `docs/wiki/practices/code-quality/guardrails/eslint.md` catalogues.**

## `unknown`, Never `any`
- **Type an untrusted value `unknown`, never `any`.**
- **Never write `any`, and never disable the rule against it, outside an inference position.**
- **Type a type-guard parameter, a caught error and a generic default `unknown`.**
- **Use `any` only for type inference over function argument or return types.**

## Double and Non-Null Assertions
- **Never write `expr as any as T`, `expr as unknown as T`, `expr as unknown` or an assertion applied to another assertion (`expr as Person as T`).**
- **The one exception is the boundary cast the `larder/no-unknown-downcasting` entry in `docs/wiki/practices/code-quality/guardrails/eslint.md` catalogues: one library's export presented as another library's type for the same runtime value, in the one module that presents it, with an inline directive.**
- **When a double assertion looks necessary, the problem is one of three:**
- **The value was not validated: validate it.**
- **The declared type is wrong: fix it.**
- **The value is optional and the type refuses to say so: add `| null`.**
- **Never write `value!`; narrow with an assertion function instead.**

## A Type Argument the Callee Never Checks
- **A type argument passed to a generic whose implementation does not validate it is an assertion written without `as`, and is held to the same requirement.**
- **Call the generic without the type argument, annotate the result with the widest type the value can really have, and narrow it with a guard or a schema.**
- **A type argument the compiler infers asserts nothing, and neither does one the callee verifies against a schema it is given.**

## Where an Assertion Is Legitimate
- **Write an assertion only where the compiler cannot verify the claim but a reader can, and only with a comment saying why the claim is sound, in the `-- ` form every escape carries (`docs/wiki/practices/code-quality/guardrails/escape-hatches.md`).**
- **Move the coercion into a named function where it can move, so the explanation becomes a doc on that declaration and no inline comment is written.**
- **Write the guard-argument cast, `PipelineStages.includes(value as PipelineStage)`, with no comment, because the expression discharges it.**
- **Every legitimate assertion is a type-level limitation, and none is about runtime data.**
- **An assertion is legitimate on a generic return the compiler cannot prove.**
- **An assertion is legitimate on a conditional return type correlated with a parameter, where narrowing the parameter ought to narrow the return type but does not.**
- **Check first whether an overload set expresses the correlation instead, because overloads are preferred when the argument shapes are a small enumerable set.**
- **An assertion is legitimate at a type inference boundary, where a class or function body cannot see the types inferred at its call sites, so an assertion restates something the surrounding declaration already guarantees.**

### An Assertion Crosses the Smallest Distance It Can
- **Assert from the closest type the compiler can still verify, never from a wide one.**
- **Bind the value to an intermediate with a concrete type (the branch of the conditional the body has already established, with no type parameter in it) and assert from that binding to the generic form.**
- **The measure of closeness is how much of the target the source type already guarantees.**
- **`as const` is a const assertion and is always fine, because it asserts nothing about a value.**

## Prefer `satisfies` Wherever It Compiles
- **Use `satisfies` over `as` wherever both would compile.**
- **Write a lookup table whose literal values matter as `as const satisfies T`.**

## Validating Unknown Data
- **Write a hand-written guard only for a one- or two-property shape whose check reads as one expression.**
- **Use a Zod schema for anything larger: nested shapes, many fields, or any trust boundary, which is the network, the file system, the database, a form submission or a URL.**
- **Add `zod`, a catalog dependency, to a workspace crossing a trust boundary that has not declared it, rather than hand-rolling the checks.**
- **A guard that cannot typecheck without an assertion needs a schema, whatever the field count.**
- **Use `safeParse` whenever the failure is a case the caller handles (a bad request body, an invalid filter, a malformed response), so the failure path is written out and type-checked.**
- **Use `parse` only where an invalid value is a programming or deployment error with no sensible way to continue: a shipped fixture, or configuration read at boot.**
- **Never use `parse` inside a request handler.**
- **Never discard the failure: `safeParse(value).success` as a bare boolean is correct inside a type guard, where the boolean is the answer, and anywhere else `parsed.error` carries the field-level detail the user or the log needs.**
- **Derive the type from the schema with `z.infer`, never declare it alongside.**
- **Where the validation and parsing of a boundary's value live is `.rule-library/code-quality/typescript/type-coercion/schema-owned-validation.md`.**

## HTTP Responses
- **Annotate the awaited `res.json()` result `unknown`, then validate it.**
- **Check `res.ok` first, because `fetch` rejects only on network failure and a non-2xx body is an error payload rather than the success shape.**
- **Wrap the parse in a `try`, because `json()` rejects with a `SyntaxError` on any body that is not JSON.**

Full rule: .rule-library/code-quality/typescript/type-coercion.md

rule-card code-quality/typescript/type-coercion/schema-owned-validation 2a108d6a4cc0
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

rule-card code-quality/typescript/type-widening d8be12ae8b6a
# Type Widening

A declaration is never typed wider than the value it holds. Widening is any move that leaves the
compiler knowing less about a value than it did: an annotation naming a supertype of what is
assigned, `string[]` over a tuple, `Record<string, unknown>` over a known shape, `number` over
`1 | 2 | 3`, `readonly string[]` over the member list of an enum. An annotation over an inference is
at least as narrow as the inference, never wider.

Three neighboring subjects have pages of their own:

## The Rule
- **Put a cast on the value being tested and never on the source of truth, where the exact type refuses a comparison against an arbitrary string.**

## The Shapes It Takes
- **Annotate the return with what the body produces, never a type wider than what is returned.**

## A Parameter Admits Only What the Function Handles
- **Type a function's parameter as the values the function does its work for, and nothing wider.**
- **Never write a signature that accepts a member the body then refuses, by returning without doing anything, by logging and returning, or by throwing.**
- **Move the excluded case to the caller, which narrows before calling and decides what the member means there.**
- **Declare the subset from its parent, never restated.**
- **Accept more than the function handles only at a boundary receiving untrusted input, which validates and refuses before anything dispatches.**

## Code That Forwards a Value Keeps the Type It Was Handed
- **Type a parameter narrowed to what the function decides from.**
- **Give code that passes a value on without branching on it the type of its source, derived from the source's declaration and never narrowed to the members that arrive today.**
- **Derive the forwarded type from the source and never restate it.**

## An Argument Checked Against a Type Parameter Never Infers It
- **Mark an argument meant to be checked against a type parameter, not to define it, `NoInfer<T>`.**
- **Give a default, a selected value, an initial state and a key into a supplied record `NoInfer`, because each is drawn from the type parameter's set rather than defining it.**

## `satisfies` Checks Without Widening
- **Write a table whose literal values matter `as const satisfies`.**

## The One Permitted Widening Is Local, Temporary and Exact
- **Widen a binding only where it has to be wider than its initializer for the lines directly beneath it to compile, the binding is local to the function, nothing outside those lines reads it, and the type is the narrowest one that compiles, which is the exact union the reassignments need and never `string`.**
- **Never make the same move on anything with a longer reach: an exported constant, a member of a type, a parameter, a return type, a field.**

## Applying the Convention
- **A conversion removes the widening annotation and lets the inference stand.**

Full rule: .rule-library/code-quality/typescript/type-widening.md

rule-card code-quality/variable-economy 04de015110de
# Variable Economy

A binding is one more thing between an input and its result, so it earns its place only by doing
work a reader needs:

A binding that computes a new value from another is a step, not a synonym, so the alias ban never
reaches it. Deriving alone does not keep its name: a step read once by the next line is inlined, per
_Inline a Step That Only Feeds the Next Line_.

- **A binding stays only where it is read more than once, names something the expression does not say, carries a narrowing, saves the reader a harder expression, or holds an accumulation that is genuinely imperative.**
- **Every other binding is inlined.**
- **Declare a collection as one expression and return or spread it into place, never building it by seeding an empty accumulator and pushing into it.**
- **Never bind a name that merely renames a value the scope can already reach**, whether the binding is a local, a module-scope constant or a destructured property.
- **Read a property inline where it is used, as `session.title` or `ts.TypeFlags.Object`, and never alias it to a binding**, whether the code reads one property or several.
- **Destructure a value already bound in a function signature or not at all**: a function body never destructures it.
- **Keep the alias or the body destructure only where the local carries a narrowed value into a closure the narrowing cannot cross, or labels a path of three or more members the body reads more than twice.**
- **Return a result as the expression that produces it rather than naming it first.**
- **Decide a condition a loop cannot change before the loop rather than inside it.**

## Build a Collection in One Expression
- **Spread the pieces into a literal in the order they appear.**
- **Write a trailing element as another member of the literal, never appended after the fact.**

## Do Not Alias a Value
- **Read a value through its owner, inline, where it is used, rather than binding a rename or destructuring a value already bound.**
- **Read each property through its owner whatever the property count.**
- **Give a call's result one name and read its members through it, or destructure the call itself, and never bind the result and then destructure it.**
- **A binding that derives is never an alias, and it keeps its name where it is read more than once or where inlining it would produce a harder expression.**
- **Destructure a value already bound in a function signature or not at all.**
- **Use the rest pattern in the signature to separate what the body keeps for itself from what it passes on, so the binding holds only the remainder.**
- **A property the body changes on the way through stays in the remainder**, and its new value is written after the spread and read off the remainder, per `.rule-library/code-quality/spread-order.md`.
- **Keep a local rename that does real work: carrying a narrowed value into a closure the narrowing cannot cross, or labeling a path of three or more members that the body reads more than twice.**

## Return the Expression, Not a Name for It
- **State a result named only to be handed to the `return` on the next line in the `return`.**
- **State a result in the `return` when unrelated work runs between the assembly and the return.**

## Hoist a Loop-Invariant Condition Out of the Loop
- **Hoist a condition that cannot change across iterations out of the loop.**

## Inline a Step That Only Feeds the Next Line
- **Inline an intermediate variable that only holds a step of a transformation for the next line to read into the expression that uses it, unless _When a Variable Earns Its Place_ keeps it.**

## When a Variable Earns Its Place
- **Keep a name that is read more than once.**
- **Never keep a name only because it derives a new value.**
- **Keep a name that names something the expression does not.**
- **Keep a name that carries a narrowing into a closure the narrowing cannot cross**, as _Do Not Alias a Value_ sets out.
- **Keep a name where inlining would nest a multi-line expression inside another, or chain a call onto a parenthesized conditional.**
- **Keep a name where the accumulation is genuinely imperative.**

Full rule: .rule-library/code-quality/variable-economy.md

rule-card write-scope ec17ead8e850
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
