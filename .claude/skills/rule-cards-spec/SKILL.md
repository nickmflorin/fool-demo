---
name: rule-cards-spec
description: Holds the requirements cards of the rules held on every tracked spec file and of the rules its agents are most often held on, preloaded by agents through their skills list.
user-invocable: false
---

rule-card architecture/data-exchange/set-redeclaration c30931666419
# Set Redeclaration

A set is declared once, and no workspace declares it again. Where a set's one declaration sits is
`docs/wiki/practices/architecture/data-exchange/generated-enums.md`.

## What Counts as a Redeclaration
- **No workspace redeclares a set.**
- **A subset is declared from the members, the one form in which another declaration lists a set's members**: `[X.A, X.B] as const satisfies readonly X[]`.
- **A display label, an icon or a sort order is a field of a record keyed by the set (`Record<X, …>`), never a second set**, per `docs/wiki/practices/code-quality/typescript/identifier-sets.md`.
- **An icon's record holds components, so it sits unexported in the file of the component that renders the member**, per `.rule-library/code-quality/code-organization/component-files.md`.

## Applying the Convention
- **An existing redeclaration converts when a change edits it**, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/architecture/data-exchange/set-redeclaration.md

rule-card code-quality/async-concurrency e1d1ceb4063c
# Async Concurrency

Every `await` pays a full round trip before the code after it runs. These requirements bind every
asynchronous function: a React Router loader or action, a NestJS service, controller or resolver,
and any script:

- **Requests that do not depend on one another start together and are awaited together.**
- **A request that depends on another chains off that request's own promise**, inside the same `Promise.all`, never after an `await` of it.
- **A started promise is never left waiting behind another `await`.**
- **A request that only one branch needs starts inside that branch.**
- **A cheap synchronous condition is checked before the `await` it can make unnecessary.**
- **The combinator over a set of promises is chosen by what one failure means for the whole.**
- **A promise nobody awaits is written `void` with its rejection handled where it starts.**
- **A fan-out over input the code does not control runs under a concurrency cap.**
- **Work repeated once per item of a set is done once over the set**, and a value one request needs in several places is fetched once.

## Independent Awaits Run Together
- **Two requests where neither reads the other's result go in one `Promise.all`.**

## A Dependent Request Chains Off the Promise It Needs
- **Start every request before the first `await`, and await them in one `Promise.all`.**
- **Chain a dependent request with `.then` on the promise it reads**, inside that `Promise.all`.
- **Never await the request a chain depends on and then start the rest**: everything started after that `await` also waits on it, whether it reads its result or not.
- **Never leave a started promise waiting behind another `await`**: a rejection landing while it waits has no handler, and Node exits the process.
- **The one exception is a promise a loader returns unresolved for a boundary to await.**
- **A library that schedules a dependency graph is a new dependency**, and goes through the `package-vetting` skill before any code uses it.
- **A request started early and awaited late is held to the same `Promise.all`.**

### A Promise Returned Unresolved Carries a Handler Before the First Await
- **The loader attaches a handler on a branch before its first `await`.**

### Each Item Chains Its Own Dependent Request
- **Over a list, each item's dependent request chains off that item's promise**, so a slow item delays only itself.
- **Two `Promise.all` passes, the second over the first's results, are disallowed.**

## A Request Only One Branch Needs Starts in That Branch
- **A request whose value one branch uses is started inside that branch, never above it.**
- **Starting it above the branch and awaiting it inside is disallowed too**: on the path that returns early, the promise is never awaited, so its rejection has no handler.
- **A request every path reads is never deferred**: it starts before the first `await`, in one `Promise.all`.

### A Cheap Synchronous Condition Runs Before the Await
- **A condition built from values already in hand** (a parameter, a field of a loaded record, a request header) **that can make an `await` unnecessary is checked above that `await`.**
- **The original order stays where the condition is itself expensive**, where it reads the awaited value, or where side effects must run in a fixed order.

## Choose the Combinator by What a Failure Means
- **Use `Promise.all` where one failure should fail the whole**, because the caller needs every value.
- **Use `Promise.allSettled` where partial results are useful**, and report each rejected entry, never dropping one.
- **Use `Promise.race` where the first promise to settle decides the result**, as a timeout or a first answer.
- **Use `Promise.any` where the first success among redundant sources is enough**, and only all failing fails.

## Fire and Forget Is `void` With a Handled Rejection
- **A promise is left unawaited only where the caller needs neither its value nor its completion.**
- **An unawaited promise handles its rejection where it starts**, with a `.catch` that logs or records the failure, and is written `void promise.catch(...)`.
- **A bare floating promise is disallowed.**
- **A `.catch` that discards the error is correct only on a promise a loader returns unresolved**, whose boundary still sees the rejection.

## Cap a Fan-Out Over Unbounded Input
- **A `Promise.all` over a list the code does not control** (a request body, a query result, a subscriber list) **runs under a concurrency cap**, never as one fan-out of the list's whole length.
- **A fan-out of database queries is capped at or below the connection pool's size**: queries past the pool queue for a free connection rather than running in parallel.
- **A library that limits concurrency is a new dependency**, and goes through the `package-vetting` skill before any code uses it.

## Work Over a Set Is Done Once for the Set
- **Work repeated once per item of a set** (a query, an API call, a read of a file) **is done once over the whole set**, so the number of round trips no longer grows with the set.
- **A query issued once per item, the N+1 shape, becomes one query over the set**, such as an `In(ids)` filter, with its rows grouped by item in memory.
- **An API call issued once per item becomes one call to the API's batch form where it has one**, and otherwise runs under the cap in "Cap a Fan-Out Over Unbounded Input".
- **A value one request needs in several places** (a row, an API response, a parsed file) **is fetched once** and handed to every consumer that needs it, never fetched again by each.

## Where Sequential Awaits Are Correct
- **The second request reads the first's result and nothing else could start meanwhile.**
- **The order of the writes is the contract**, such as appending turns to a transcript.
- **The requests run inside one database transaction**, which holds a single connection.
- **A rate limit, a connection pool or another bounded resource caps how many may run at once.**

Full rule: .rule-library/code-quality/async-concurrency.md

rule-card code-quality/collections e5313d365560
# Collections

This rule covers reordering an array, searching one repeatedly, and holding a regular expression.
Nothing lints any of them: `unicorn/no-array-sort`, `unicorn/no-array-reverse` and
`unicorn/prefer-set-has` are installed and not enabled in
`tooling/eslint/src/configs/base/unicorn.mjs`.

## Reordering an Array Copies It
- **An array the function did not create (a parameter, a prop, state, loader data, a cached or module-scope array) is never reordered with `sort`, `reverse` or `splice`, and never written through an index.**
- **The copying methods replace them: `toSorted`, `toReversed`, `toSpliced`, and `with` for one element.**
- **An in-place `sort` or `reverse` stays correct on an array the same function built, written as a statement of its own.**

## A Repeated Lookup Goes Through a Set or a Map
- **A membership test repeated for each element of another collection goes through a `Set` built once, before the iteration, and is tested with `has`, never with `includes` on an array.**
- **A lookup by key repeated for each element of another collection goes through a `Map` built once, before the iteration, keyed on what is looked up, and is read with `get`, never with `find`.**
- **Building the `Set` or the `Map` inside the callback is the same defect.**
- **The `Set` or the `Map` is declared as one expression: `new Set(ids)`, `new Map(larder.map(item => [item.id, item]))`.**
- **A single test or lookup stays `includes` or `find`, and so does a test against a fixed literal of a few members, such as a tuple of units declared `as const`.**
- **A `get` that misses is handled as `docs/wiki/practices/code-quality/style/lookup-misses.md` requires: thrown, logged with the dropped ids, or a documented silent fallback.**

## A Constant Pattern Is Declared Once and Holds No State
- **A regular expression built from no runtime value is a module-scope constant, named for what it matches (`style/variable-naming.md`), never a literal inside a function body or a callback, where it is built again on every call.**
- **A module-scope pattern carrying the `g` or `y` flag is never passed to `test` or `exec`, which advance its `lastIndex` on a match, so the next call from any caller, `matchAll` included, starts searching from there.**
- **A module-scope pattern that needs `g` is used only through the `String` methods: `replace`, `replaceAll`, `match`, `matchAll`, `split` and `search`.**

Full rule: .rule-library/code-quality/collections.md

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

rule-card code-quality/style/strings 76f05e3d51ce
# Strings

## Quoting
- **String literals and JSX attributes use single quotes** (`.prettierrc.yaml`: `singleQuote`, `jsxSingleQuote`).
- **Prettier switches a literal to double quotes only to avoid escaping an inner quote, so the form is `"it's required"`, never `'it\'s required'`.**
- **Never hand-quote against the formatter; take Prettier's output.**

## An Apostrophe Is ASCII
- **A string literal carries the ASCII apostrophe, `'`, never the typographic `’`, and the literal then takes the double quotes Prettier chooses to avoid the escape.**

## Interpolation
- **Build an interpolated string with a template literal, never by concatenating values with `+`.**
- **`+` has one job in this repository: splitting a long static literal across lines**, per _The 100-Character Limit Applies to Strings_.

## The 100-Character Limit Applies to Strings
- **Wrap a literal that would push its line past 100 characters by hand, while it is written.**
- **Split the literal across lines and join the segments with `+`.**
- **Never use a backslash line continuation.**
- **Pack each segment as close to 100 characters as it goes before breaking to the next.**
- **Keep the separating space at the end of a segment, before the closing quote**, so the words stay separated once the segments are concatenated.
- **A template literal is subject to the same limit and cannot be split with `+` without losing its interpolation, so break the surrounding expression, extract the interpolated values into named constants above it, or pull the static prose into a named constant and interpolate that.**
- **A URL is left whole.**

## Tailwind Class Lists
- **A `className` value is a string literal and obeys the same limit.**
- **Split a long class list with `cn()` (from `@ui/base/lib`, or from its own `lib/` inside `@ui/base`), one line per logical group.**
- **Never split a class list with `+` concatenation or a backslash continuation, and never let the line run long.**
- **A conditional class is an object entry keyed by the class string, in its own `cn()` argument, never `condition && 'classes'` and never interpolated into a group; several conditionals share one object.**
- **Group classes by what they apply to, in this order where each is present: layout and positioning, sizing and spacing, color and typography, interactive states (`hover:`, `focus-visible:`, `disabled:`), validity and `data-*` state variants, dark mode, then responsive prefixes.**

## Test Titles Are Strings
- **A `describe` or `it` title obeys the same limit and is split the same way.**
- **Put the title on its own argument lines rather than letting it overflow beside the opening parenthesis.**

## Apply It While Writing
- **Wrap strings to fit while generating or editing the code, and again when preparing a pull request.**

Full rule: .rule-library/code-quality/style/strings.md

rule-card code-quality/testing/assertion-style 0ae09b2c7c2c
# Assertion Style

## toStrictEqual, Never toEqual
- **Assert deep equality with `toStrictEqual`, never `toEqual`.**
- **`toStrictEqual` stays the only deep-equality spelling when the expected value is a containment matcher.**
- **New and modified code in a workspace with a recorded `toEqual` backlog satisfies `vitest/prefer-strict-equal` as though it were an error.**

## Assert the Shape Once, Not Field by Field
- **When only part of a value is the subject, make one assertion carrying exactly the fields under test, never a run of per-field `expect` lines.**
- **Use `expect.objectContaining` for a partial object and `expect.arrayContaining` for membership without order.**
- **Use the same shapes inside call assertions, keeping a mock expectation to the arguments that matter.**

## When the Full Value Is the Subject
- **Where a field outside the assertion is legitimate, use containment.**
- **Where an extra field is a defect, assert the full literal with `toStrictEqual` and no containment wrapper.**
- **A projection's spec pairs the full literal with a key-set assertion against the projection's declared key list.**

## Bind a Nested Matcher to `unknown`
- **Bind the matcher to a binding annotated `unknown`, and put the binding in the object.**
- **Declare the binding in the test that uses it, or once at module scope where several tests in a file expect the same matcher, named per `docs/wiki/practices/code-quality/style/variable-naming.md`.**
- **A matcher that is itself the expected value or an argument, as in `toStrictEqual(expect.objectContaining({ ... }))`, assigns nothing and needs no binding.**
- **A matcher nested in an object literal needs the binding, including one inside another matcher's object.**
- **Never cast the matcher or disable the rule to avoid the binding, per `docs/wiki/practices/code-quality/testing/safety-standards.md`.**
- **Workspaces with a recorded `no-unsafe-assignment` backlog grandfather the rule, and new and modified code satisfies it as though it were an error.**

## An Async Test Declares That It Asserts, Not How Many Times
- **Every `async` test body opens by declaring that assertions will run**, because `vitest/prefer-expect-assertions` sits at `error` in the shared config with `onlyFunctionsWithAsyncKeyword: true`.
- **Write `expect.hasAssertions()` unless the count is itself what the test is driving.**
- **Write `expect.assertions(n)` only where the number is the claim: a handler that must run exactly once per rejection, a callback that must fire for every item and for nothing else.**
- **The rule governs new and modified `async` tests.**

Full rule: .rule-library/code-quality/testing/assertion-style.md

rule-card code-quality/testing/safety-standards ff0939f0e8ea
# Safety Standards in Tests

Every safety standard that governs source governs specs, unrelaxed: TypeScript at full strictness,
the no-type-assertions rule (`docs/wiki/practices/code-quality/typescript/type-coercion.md`), the
unsafe-type and promise-correctness lint families, the disable policy, and the coverage thresholds.
What the compiler lets callers pass is part of the behavior under test, and a cast manufactures a
caller that cannot exist.

A spec contains none of the following, exactly as source does:

Simulating an environment is not forcing an input. A spec that removes a global the types assume is
present (`vi.stubGlobal('BroadcastChannel', undefined)`, to exercise the guard that runs when a
browser lacks the API) changes the world the unit runs in, not the value handed to it.

- **Never write `as T`, `as any` or `as unknown as T`, including to build a mock or reach a private member.**
- **Never write a TypeScript suppression comment (`@ts-expect-error`, `@ts-ignore` or `@ts-nocheck`), which `@typescript-eslint/ban-ts-comment` bans outright.**
- **Never disable a safety lint rule for a test file or block.**
- **A type-level expectation in a spec is written with Vitest's `expectTypeOf`**, such as `expectTypeOf<() => Order>().not.toExtend<Handler>()`, per `docs/wiki/practices/code-quality/guardrails/escape-hatches.md`.

## An Exhaustiveness Guard Is Never Reached With a Contrived Value
- **Never reach a `never` guard by passing an out-of-union value.**
- **Pay for the guard's uncovered branch with an attributed `/* istanbul ignore next -- ... */` or a threshold miss, per `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.**

## The Only Relaxations
- **The only test-file relaxations are `@typescript-eslint/consistent-type-imports`, `require-await` and `unbound-method`.**
- **Adjust a relaxation in the shared ESLint config with the reasoning beside it, never in a disable comment.**
- **No safety rule is a test-file relaxation.**

Full rule: .rule-library/code-quality/testing/safety-standards.md

rule-card code-quality/testing/spec-placement 8b43cdbd335d
# Spec Placement

## A New Spec Goes in a `tests/` Folder
- **A package's suite is the one `tests/` beside `src/`**, whatever modules the package holds.
- **An app's suite is the outermost module's `tests/`**: flat where there are a couple of specs, and in a sub-folder named for the source folder they cover where there are many.
- **In the api, that module is the domain folder under `src/`**: `src/room/`, never `src/room/services/`.
- **In a frontend, that module is the feature domain**: the domain's whole suite is `features/<domain>/tests/`, beside `components/` rather than inside it.

Full rule: .rule-library/code-quality/testing/spec-placement.md

rule-card code-quality/testing/spec-structure b17c355ff662
# Spec Structure

## Parameterized Tests
- **Cases exercising the same behavior over varying inputs are ONE parameterized test: `it.each` or `test.each`, and `describe.each` when the variation spans setup.**
- **Never write a run of near-identical explicit `it` blocks.**
- **Each row's first tuple element is a human-readable label, interpolated into the title (`'degrades %s to a null bound'`), so a failure names the case, not an index.**
- **Type the rows (`it.each<[string, unknown]>([...])`).**
- **A case earns its own `it` block only when it asserts something structurally different (a different set of expectations, not just different values) and would otherwise force the table body into conditionals.**
- **A table whose body branches on the row is two tests wearing one title.**

## One Spec File Per Tested Thing
- **A spec file covers ONE unit under test.**
- **A module exporting several independent functions (a `util.ts`) gets one hyphen-case spec file per function, named after the function and not the module: `subscriptions-differ.spec.ts`, `require-stripe-client.spec.ts`, `is-unique-constraint-error.spec.ts`.**
- **Never write a `util.spec.ts` stacking unrelated describes.**
- **A class or component keeps one file named after it: `stripe-checkout.service.spec.ts`, `period-bounds-schema.spec.ts`.**
- **Shared fixtures duplicate into the files that need them or move to a fixture module.**
- **A split spec file never imports from another spec file.**

## Test Components Over Render Helpers
- **Where a component under test needs a wrapper (a provider, a required structural parent such as the `ul` an `li` needs) or several cases hold the same props constant, declare a TEST COMPONENT beside the tests and call `render(...)` directly with JSX in every case.**
- **Never write a custom render-helper function (`renderRow(invoice)`, `renderWithProviders(ui, opts)`).**
- **Mock-setup helpers that do not render (`withInvoices(...)` pointing a mocked hook at data) are fine: the rule governs rendering only.**

## No Blank Line Before the First Expect
- **Inside a test body, the arrange and act lines and the first `expect` run together, with no blank line before the first `expect` block.**

Full rule: .rule-library/code-quality/testing/spec-structure.md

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

rule-card code-quality/typescript/indexed-access d4f03d7882d4
# Indexed Access

Every workspace extends `tooling/tsconfig/src/tsconfig.base.json`, which sets `strict: true`.
`strict` does **not** include `noUncheckedIndexedAccess`, so an index access into an array or a
string-index signature is typed `T`, not `T | undefined`:

A few workspaces turn it on for themselves, each in its own `tsconfig.json`, and inside those the
compiler does this rule's work; `git grep -l noUncheckedIndexedAccess -- '*tsconfig*.json'` lists
them. Everywhere else an index access is an unchecked assertion that the index is in bounds, as
unsafe as `as Row` and less visible. Write one **only** where the index is guaranteed to exist by
the structure of the code around it, visibly:

A loop bounded by the length is the third case that qualifies, and it is the one to stop writing:
`for...of` iterates without an index, and `entries()` supplies one where the body needs the
position.

An access is **not** justified when the collection comes from a query, a parse, a `filter`, a
`split`, a regular expression, or any other source whose size is not established at the access site,
and the forms it takes are more varied than `rows[0]`:

The destructuring form is an index access in pattern syntax: `itemId` and `sessionId` are `parts[0]`
and `parts[1]`, typed `string` in any workspace that does not opt into `noUncheckedIndexedAccess`.
For each of these, produce a value that is explicitly `T | undefined` and handle the absence.

## Preferred Forms
- **Prefer `Array.prototype.at` for any access whose index is not already bounded.**
- **Destructure an array only where its type is a tuple.**
- **Take a `split` result position by position through `at()`, or validate it into a tuple first.**
- **Use `array.find(fn)` in place of `array.filter(fn)[0]`.**

### Records: `Partial<Record>` for Every Non-Finite Key
- **Declare a `Record` whose key type is not a finite union as `Partial<Record<K, V>>`, wherever it is declared (a parameter, a return type, a field, a local).**
- **Declare a `Record` keyed by a literal union, an enum or a discriminant without `Partial`.**
- **Annotate the receiving binding of a record that is not yours to declare with `(typeof record)[string] | undefined`.**
- **Where a function requires a non-empty collection, say so in the signature and let the caller narrow.**

## Widen Through the Reference Type
- **Never delete a truthiness check on an index access, because the gap is in the type.**
- **Give the value a type that includes `undefined`, derived from the collection being indexed and never restated.**

## Common Unchecked Sources
- **Never index the result of `split`, `exec`, `filter`, `Object.keys`, an awaited query or `JSON.parse` without handling the absent case.**

Full rule: .rule-library/code-quality/typescript/indexed-access.md

rule-card code-quality/typescript/object-mapping 0da6fec95c28
# Object Mapping

When an object literal is derived from another object, do not restate the properties that pass
through unchanged. Destructure out what is excluded or repurposed, spread the rest, and write only
what the mapping adds, overrides or transforms.

## Exclusions Are Explicit, Because Spread Is Not Checked
- **Name in the destructuring every field that must not reach the output, because the excess-property check does not apply to spread members.**

## Transforms and Additions Come After the Spread
- **Write a field that changes shape in the literal, after the spread so it wins.**
- **Keep the spread and add an override for a field that later needs a transformation, never a full restatement.**

## Deliberate Subsets and Recurring Exclusions
- **Take the subset with `pick` from `@larder/lib/primitives`, never a local copy of it.**
- **Put the subset in a named function whose doc says why it is deliberate.**
- **Never put a comment above an inline subset, because a node file allows no comment outside its three exemptions.**
- **Put keys excluded across many mappings in a module into one helper, generic over its input, whose return type is derived with `Omit` so the result stays exact.**
- **Give the helper an `extra` parameter that keeps the site-specific exclusions visible at the mapping.**

## When Restatement Is Right
- **Write a full property-by-property literal where fewer than half the properties pass through unchanged.**
- **Convert an existing literal only when a change already adds, moves or rewrites it, never in a sweep.**

Full rule: .rule-library/code-quality/typescript/object-mapping.md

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

rule-card code-quality/typescript/types-interfaces 5f40f8c99488
# Types and Interfaces

Every property declared on a type or an interface carries the `readonly` modifier:

The modifier applies to every named object type declaration (props interfaces, model types, options
objects, action results and configuration shapes) and to generated code.

## Choosing Between Them
- **Declare an `interface` for every component props declaration.**
- **Declare an `interface` for the contract a class declares with `implements`.**
- **Declare an `interface` for the shape a function destructures from a single options argument.**
- **Declare a `type` when the shape needs an index signature, written or inferred.**
- **Switch an interface to a type alias to satisfy a `Record` constraint.**
- **Declare a `type` where an interface cannot express the shape at all: a union, a tuple, a mapped or conditional type, or an alias of a primitive or function type.**

## A Class's Contract Is Named `I` Plus the Class
- **Name an interface written as the contract a class implements with an `I` in front of the class's name.**
- **Keep the plain name on the class, and have the consumer's field, parameter or property name the contract.**
- **Name a contract several classes implement, none of them named for it, `I` plus the role they share.**
- **Use the `I` prefix only on a contract a class implements; a props interface, a data shape, an options object and every other interface no class `implements` keeps its plain name.**

## The Modifier Governs the Key, Not the Value
- **Put `readonly` on the property, and never make the value readonly in place of the key.**

## Omitting `readonly`
- **Omit `readonly` only for a property genuinely assigned after construction (an accumulator, a builder assembled across several statements).**
- **Omit `readonly` on exactly those properties, never across the whole type.**
- **Never remove an existing `readonly` to make code compile or to silence a type error.**

## No Blank Line Between Members
- **Never separate the members of an interface, a type literal or an object literal with blank lines, including when each carries its own JSDoc block.**

Full rule: .rule-library/code-quality/typescript/types-interfaces.md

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

rule-card testing/unit-test-scope 26ed2f1a259f
# Unit Test Scope

A unit test exercises the code under test and its code-only dependencies, and nothing else. It is
simple input to output: it does no expensive setup and waits on nothing. This binds every language
the repository tests in: TypeScript and JavaScript, Python and Rust.

## What Makes a Test an Integration Test
- **It reaches the network, or any external or internal service or API**: a real `fetch` or HTTP client call, an SDK client, or a socket.
- **It needs a running database, or connects to a live one**: Postgres, Redis, a queue or any other store reached over a connection, whether it is already running or the test starts it.
- **It starts a server, a room or a container**: an in-process server on `127.0.0.1` included, and a Scanner room.
- **It runs a real tool, spawned or loaded as a library**: a spawned `gh`, `gcloud`, `kubectl`, cspell or `node` on a script, and ESLint's `ESLint` class, the TypeScript compiler API, `tsc -b`'s builder, or cspell's or Prettier's API called inside the test.
- **It runs any other real process**: a spawned binary or script of any kind, `git` included, whether against a scratch repository or anywhere else.
- **It does heavy work to exercise the code, even inside the process**: a real training run or training loop, a model fit, a model load, a real render, or any other heavy computation, though it touches no network and spawns nothing.
- **It needs expensive setup or a long wait**: a fixture that takes measurable time to build, or a real sleep, timer or poll the case waits out.
- **It needs more than a couple of seconds, or measurable setup, on a hosted runner**: that is a sign it does one of the above, and never an acceptable cost.

## Mocking Comes First
- **The module under test takes the tool, the client or the heavy call as an injected function or parameter**, and the unit test passes a fake.
- **Mocking the call, the request, the process or the library is always the first choice.**
- **Git is faked at its runner**: `FakeGit`, from `@tooling/github/testing/fake-git`, replaces `@tooling/github/git/runner` through one `vi.mock`, and its `runCommand()` is handed to `Repository.at(root, { run })`.
- **A stubbed `fetch` answers with a real `Response`**, built through `@larder/api-contract/testing` (`jsonResponse`, `gqlResponse`, `answering`) where the workspace may import it.
- **Heavy work is faked at its seam, or the pure logic around it is tested apart from it**: the unit test hands the code a fake training step, model or renderer, or calls the logic that prepares the input and reads the result without running the heavy call.
- **A case moves to an integration suite only as the last resort**: where the tool's, the service's or the heavy computation's own behavior is the subject of the test and neither a mock nor a test of the logic apart from it can stand in.
- **A case whose assertion is git's own answer is a real-git spec in a `*.integration.test.mts` file**: what a pathspec matches, what the ignore rules or the index say, or what a revision holds.
- **Raising a per-test timeout is never a treatment** for a test that reaches past its code.

## Where the Rule Does Not Reach
- **This rule does not reach an integration suite**: a `*.integration.test.*` file run by its workspace's `test:integration` script through `vitest.integration.config.mts`, and each other language's equivalent, such as a Rust test file behind the crate's `integration` cargo feature or a Python integration test directory.
- **This rule does not reach the Playwright suite** in `packages/e2e`.
- **Local verification** never runs an integration suite or the Playwright suite.
- **Integration suites run in CI in a job apart from the jobs that run unit suites**, never as a step of one of them, so a slow integration case never holds a unit job.
- **Integration suites may share that job, and the job may wait for the repository checks.**

## Console Errors and Warnings in a Unit Test
- **A unit test prints no `console.error` or `console.warn` it does not assert.**
- **A spec opts a call in by replacing the console method or the logger for the case and asserting the call.**
- **No config, setup file or spec silences a console method or the logger for a whole suite, or filters output by its text.**

## What Enforces the Rule
- **A Rust integration test file opens with `#![cfg(feature = "integration")]`**, so the crate's `integration` cargo feature keeps it out of a default `cargo test`, and CI runs it in a job of its own.

Full rule: .rule-library/testing/unit-test-scope.md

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
