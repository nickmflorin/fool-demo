<!-- Rule-sync: 2d64ee42c8dd -->

# ESLint

<!-- illustrative-paths: packages/common/adapters/src/http/pooled-fetch.ts -->

This page decides when a lint rule may be disabled, at what scope, and what must accompany the
disable.

## Content

A lint rule is a claim about the codebase that a machine can check. A disable directive is the one
place where that claim is withdrawn by hand, and it withdraws it permanently: nothing expires, and
nobody revisits it. So the question a directive has to answer is not "does this violation matter
here?" but "why can this code not be written another way?"

A directive's permanence is why the default is `Never` rather than "use judgment". Judgment is what
produces a codebase where the rule is on and the violations are all annotated. A closed catalog of
disable-able rules means an unfamiliar directive is visible as an anomaly instead of blending in.

The second half of the argument is about severity. A warning is invisible in the place most people
look (a passing CI run), which is why the shared configuration sets none of its own, and why the one
sanctioned exception is a named constant rather than a bare `'warn'`. A grandfathered rule is a rule
with a backlog, not a rule with an opinion, and the backlog only shrinks if new code is held to it
as though it were an error.

### What Belongs Here

This page sets the disable discipline at every scope (inline directives and config-level exemptions)
and how a grandfathered rule is treated while it is worked down.

### What Does Not

Three neighboring subjects have pages of their own:

- **How the configuration is built and where a rule is turned on**:
  [ESLint Configuration Is Shared and Layered](../../monorepo/guardrails/eslint.md)
- **The comment conventions a directive sits alongside**:
  [Comments and Deferred Work](../style/commenting/comments.md)
- **The justification contract for every other escape mechanism, such as a coverage pragma**:
  [Escape Hatches](./escape-hatches.md)

## The Line Between This Page and the Configuration Rule

There are two ESLint pages, and the split is worth stating because both concern one tool. The
monorepo page owns the configuration: how `@tooling/eslint` is composed, which module turns a rule
on, how severity is decided, and which lint script to run. This page owns exactly one question: when
a rule may be turned **off** for particular code, whether by an inline directive or by a
config-level exemption, and how each is written.

The config governing a file is authoritative over both. Where this page and the config disagree, the
config wins and this page is the defect. Naming a rule here does not enable it: a rule the governing
config does not turn on never fires, and a directive against it is dead code.

The same logic rules out hand-formatting around ESLint or Prettier. A disable directive is the one
sanctioned way to withdraw a rule's claim locally, and it is sanctioned precisely because it is
visible and annotated; silently reshaping code to dodge a formatter is the same withdrawal with none
of that. When a rule or a formatting decision is wrong, change the shared configuration, because a
local workaround fixes one file and leaves the next person to rediscover the same disagreement.

Running the linter is a separate question from obeying it, and
[Verification Commands](../../workflow/verification-commands.md) answers it.

## A Grandfathered Rule Is a Backlog, Not an Opinion

The shared configuration sets no warnings of its own: every rule it enables by name is an `error`.
That is deliberate, and it is what makes the one exception legible: `GrandfatherRuleSeverity`,
applied in a **workspace** config through the `withGrandfatheredRules` transform, holds a
pre-existing backlog off CI while it is worked down.

Making `GrandfatherRuleSeverity` a named constant rather than a bare `'warn'` is the whole point. A
bare warning is indistinguishable from an ordinary one, so nobody can tell a deliberate migration
from a rule somebody softened and forgot; the named constant makes the entire migration surface one
query.

One warning arrives through a preset the configuration spreads, and the module that spreads it
raises it. `tooling/eslint/src/configs/base/react.mjs` takes `eslint-plugin-testing-library`'s
`flat/react` rules for test files, whose preset carries `testing-library/no-debugging-utils` at
`warn`, and sets that rule to `error` beside the spread.

Four terms keep a grandfathered rule honest:

1. **New and modified code satisfies the rule as though it were an error.**
2. **A violation on code already being touched is fixed as part of that change.**
3. **Violations elsewhere are not swept** as a side effect of unrelated work.
4. **Every use is temporary**: a rule left grandfathered indefinitely is a failed adoption rather
   than a standing exemption.

Setting the rule to `off`, adding a directive, or writing the violating form and leaving it each
defeat the only purpose the lowered severity has.

### A Warning Is Never Suppressed

The severity says nothing about the bar. Everything demanded of an error is demanded of a warning,
because a warning is a violation that has been **scheduled**, not one that has been forgiven, and it
is satisfied the same way, by writing code that works, does the same thing, and does not violate the
rule. "It's only a warning" is the one inference the severity does not license, and it is the
inference most people draw from it.

The second reason is what the reports are **for**. A rule that fires on pre-existing code the
current task is not there to fix (a violation that predates the rule and has not yet been
grandfathered) is carrying information: it is one entry in the inventory of what still has to be
addressed before the rule can move to `error`. That inventory is how the remaining surface gets
found and grandfathered deliberately, rather than discovered later by whoever tries to turn the rule
on.

A directive written to quiet such a report is therefore worse than the report it replaces. The code
is unchanged, the violation is unchanged, and the one thing that did change is that the site has
been removed from the inventory permanently, and `reportUnusedDisableDirectives` will not flag it,
because the directive is doing exactly what it says. The warning was the useful artifact; the
directive is the same defect with the signal deleted. Leave it reported.

### Documents Cite Rules at `error`, Always

Every document in this repository names a lint rule at `error`, including one currently sitting at
`GrandfatherRuleSeverity`. That is not a convenient fiction; it is the accurate statement of the
requirement. `error` is the only steady state the configuration has; every `warn` is a migration
underway, and all of them are being driven to `error`.

Writing the transient severity into prose fails twice over. It goes stale the moment the backlog
clears, so the document has to be revisited for a reason that has nothing to do with its subject.
And it reads to whoever finds it as permission: a reader who learns a rule "only warns" has been
told, in effect, that the codebase does not really mean it.

Where the grandfathering lives is the workspace config, which is also where it is being worked down
and where `grep -rln 'withGrandfatheredRules' packages` finds the whole remaining surface. Prose is
the wrong register for a fact that is deliberately temporary.

## The Bar

A directive meets the bar [Escape Hatches](./escape-hatches.md) sets for every escape, and this page
does not restate it: a third admissible reason, or any change to the bar, is then made once, and a
directive can never be held to a different test than a coverage pragma. Anything resolvable by
writing the code differently is resolved that way instead.

The bar is easiest to see in two reports that look alike and are not. `no-console` fires in a seed
script, and the constraint is genuinely external: the seed runs outside the Nest application
context, so no structured logger exists to route the line through, and the script's own progress
report is its interface. Nothing about the code can be rewritten to satisfy the rule, and the
directive says so.

```typescript
// Correct: the constraint is external to the code's shape, and the directive names it.
/* eslint-disable-next-line no-console -- the seed runs outside the application context, so no
   logger is constructed to route this through. */
console.log(`Seeded ${larder.length} larder.`);
```

Coercing an `any` to a string with `String(...)` looks like the same move and is its opposite. The
rule is reporting correctly, the constraint is not external, and the directive is load-bearing for
the defect: `String(...)` accepts anything, so an object arrives as `'[object Object]'` and flows on
as a plausible-looking key.

```typescript
// Disallowed: the directive silences a true report, and the coercion it protects is the bug.
// eslint-disable-next-line @typescript-eslint/no-unsafe-argument
const key = String(payload.itemKey);

// Correct: narrow it, so a non-string is a rejected input rather than a plausible-looking string.
if (typeof payload.itemKey !== 'string') {
  throw new TypeError(`Expected a string item key, received ${typeof payload.itemKey}.`);
}
const key = payload.itemKey;
```

Even the guard is the second-best answer. It repairs the symptom at one call site, and the value is
still `any` everywhere else it travels. Typing the payload at the boundary it enters through removes
the coercion, the guard and the report at once. That is the general shape of the right fix for this
family of reports, and the reason the bar asks whether the code can be written differently rather
than whether the violation matters here. Where the report is a warning and that repair is genuinely
out of scope, the answer is the one _A Warning Is Never Suppressed_ gives: leave it reported.
Coercion itself is [Type Coercion](../typescript/type-coercion.md).

## The Catalog

<!-- forward-ref: #2082 — the lint rule that rejects a directive the catalog does not admit -->

The catalog is data as well as prose: `@tooling/eslint/disable-catalog` exports it as a frozen map
with a `disableCategoryOf` helper whose absent-means-Never default discharges the closed-catalog
guarantee in a single expression, and
`tooling/docs/src/wiki/validation/validate-disable-catalog/exec.mts` (run as `@tooling/docs`'s
`disable-catalog:check` script) parses the catalog's lists out of all three copies of this page and
fails when they and the module disagree, in either direction. What does not exist yet is the lint
rule that mechanically rejects an off-catalog directive; it consumes the artifact when it lands.

Every rule is `Never` by default. Only the rules in the following catalog may be disabled at all,
and only when a directive meets the bar set under _The Bar_.

<!-- disable-catalog:begin -->

**Limited**: either test or non-test files, only when absolutely necessary:

- `camelcase`
- `no-await-in-loop`
- `no-console`
- `no-restricted-imports`
- `@typescript-eslint/no-require-imports`
- `@typescript-eslint/no-unnecessary-condition`
- `react-hooks/refs`
- `react/hook-use-state`
- `@eslint-react/no-use-context`
- `import-x/order`
- `import-x/no-useless-path-segments`
- `max-lines`
- `larder/no-process-env`
- `larder/no-unknown-downcasting`
- `larder/no-finite-set-branching`
- `larder/finite-set-switch-default`

**Limited (test only)**: never in non-test files; in test files only when absolutely necessary:

- `@typescript-eslint/no-unsafe-member-access`
- `@typescript-eslint/require-await`
- `larder/no-unsafe-api-client-call`
- `larder/no-wholesale-module-mocks`

<!-- disable-catalog:end -->

The category decides _where_ the bar can be met; it never lowers the bar. Three entries are
catalogued ahead of their enablement: `camelcase`, `max-lines` and `no-await-in-loop` are `off` in
`tooling/eslint/src/configs/base/core.mjs` today, so a directive against any of them is dead code
that itself fails as an unused directive. Their entries record the sanctioned candidates for when
the rules are enabled, not permission to write a directive now. `@typescript-eslint/require-await`
is catalogued on the same terms: `tooling/eslint/src/configs/base/vitest.mjs` sets it `off` for
every test and setup file, so its test-only entry licenses nothing today and stands ahead of any
test-file class that turns the rule on.

Auto-fixable formatting rules are `Never` (fix the formatting), with the single exception of
`import-x/order` (the plugin registers under `import-x` with no legacy `import` alias, so a
directive naming `import/order` suppresses nothing and itself fails as an unused directive). Its
entry exists for exactly two cases. The first is an import that must genuinely hold a position the
rule would rewrite. The second is the disable-comment cascade: an `eslint-disable-next-line` on an
import (typically for `no-restricted-imports`) introduces whitespace around the comment through
other ESLint and Prettier rules, which breaks the ordering, so `import-x/order` has to be disabled
on a subsequent line to keep the original, justified directive in place.

`import-x/no-useless-path-segments` is the second such exception, and its entry is narrower than it
looks: it covers a module Node runs directly, importing a directory's `index` barrel, and nothing
else. Node's ESM resolver performs no directory-index resolution, so `./thing` simply does not
resolve at runtime; `./thing/index.mts` is the only specifier that does, and it is the one the rule
calls useless. What earns the entry is that the report is false about the resolver rather than about
the code, and that taking the auto-fix breaks the import outright. The narrowness matters as much as
the entry: a bundled or transpiled module resolves `./thing` perfectly well, so a directive there is
suppressing a true report and the shorter specifier is the fix.

`@typescript-eslint/ban-tslint-comment` is never disabled anywhere: a TSLint directive has no place
in this repository.

### Rules That Need Their Own Note

The rules below need a note beyond what their catalog category says, because each one's bar turns on
a fact about the rule itself:

1. **`no-console`**: carries a more lenient bar than its category implies
2. **`no-restricted-imports`**: is disabled only in the wrapper a routing restriction points at
3. **`larder/no-process-env`**: is disabled only at the entry point's one read of the environment,
   and at a function that reads variables whose names are built at runtime
4. **`larder/no-unknown-downcasting`**: is disabled only at the module that presents a boundary
   between two libraries' types
5. **`@typescript-eslint/no-unnecessary-condition`**: is answered by fixing the type, never the
   check
6. **`react-hooks/refs`**: is disabled only for a cross-module false positive
7. **`react/hook-use-state`**: is disabled only for a value pinned on the first render
8. **`@typescript-eslint/no-explicit-any`**: is never disabled, and its one inference exception
   needs no directive
9. **`larder/no-finite-set-branching`**: is enabled at `error`, with no sanctioned disable yet
10. **`larder/finite-set-switch-default`**: is enabled at `error`, with no sanctioned disable yet
11. **`larder/no-interpolated-class-names`**: is enabled at `error`, is off for files that ship no
    markup, and has no sanctioned disable
12. **`larder/no-wholesale-module-mocks`**: is disabled only on a spec's mock of a module whose real
    code must never load
13. **`larder/no-unsafe-api-client-call`**: is disabled only around the spec blocks that test the
    unsafe methods themselves
14. **`@eslint-react/no-use-context`**: is disabled only at a context read in a module the Themekit
    theme compiles under React 18

#### `no-console`

`no-console` carries a more lenient bar than its category implies. Structured logging is preferred
for all output and cannot always be reached: early bootstrap and environment modules the logger
depends on, build and seed scripts, standalone CLI tooling, and a workspace with no structured
logger at all, where the line goes to the console at the level the surfacing table in
[Surfacing](../error-handling/surfacing.md) gives. In those contexts the strict bar does not have to
be met.

#### `no-restricted-imports`

`no-restricted-imports` is catalogued for one arrangement: a restriction that **routes** an import
rather than forbidding it. A workspace bans a reusable package's export so that its own wrapper (the
module applying the defaults every surface there is meant to get) becomes the only way in, and the
ban is what makes that wrapper load-bearing instead of optional. The wrapper then has to import the
very thing the ban names, so the arrangement produces exactly one directive by construction, in the
module the ban exists to point at:

```tsx
/* eslint-disable-next-line no-restricted-imports -- every other module here reaches the shared
   toast through this component, which is the restriction's whole point. */
import { Toast as SharedToast } from '@acme/notifications/toast';
```

The routing is what keeps the entry narrow, and four things hold wherever the directive is written:
the banned import has a sanctioned replacement in this workspace, the replacement wraps it rather
than reimplementing it, the directive sits in that replacement and in no other module, and the
restriction and the replacement are declared together so a reader of either finds the other. A
directive written because the banned import is inconvenient at one call site, or because the
replacement has not been built yet, is the restriction being defeated rather than served: import the
replacement, or build it.

#### `larder/no-process-env`

This rule is catalogued for two sites. The first is the read of `process.env` that a workspace's
entry point initializes its environment with, per
[Environment Variables](../environment-variables.md). That read is the workspace's one for every
variable a declaration can name, which every other module reads through the environment, so it is
the rule's own exception rather than a violation of it.

The second is the read of a variable whose name is built at runtime from configuration, such as a
per-realm client id named from the configured list of realms. A declaration names every variable
statically, so no declaration can name it, and moving the read onto one is not possible. The read is
gathered in one small function in the workspace that needs it, and the list the names are built from
is itself declared and read through the environment. The directive's `--` reason states that the
names are built at runtime from configuration, so no declaration can name them, which is what
separates it from a read that merely skipped the declaration.

Both are disabled inline rather than in the workspace's config so that a second read added to the
same file still reports. A directive anywhere else is a second read of the environment around its
declaration, and the read moves onto the declaration instead.

#### `larder/no-unknown-downcasting`

`larder/no-unknown-downcasting` is catalogued for one arrangement: a boundary cast, where one
library's export is presented as another library's type for the same runtime value.
`packages/common/adapters/src/http/pooled-fetch.ts` is such a module. It presents undici's `fetch`
as the DOM `typeof fetch`, which ollama's SDK accepts, and undici and `lib.dom.d.ts` declare
different `Response` types for what is, at runtime, the same object. The two types do not overlap
enough for a single assertion, so the cast has to pass through `unknown`, which is exactly the form
the rule reports.

What earns the entry is that nothing the rule would otherwise send the author to can work. The
difference lies between two type packages rather than in the value, so a schema or a guard has
nothing to check: every field it could read is already there. Neither declaration ships from this
repository, so neither can be retyped. The cast is a type-level claim, the same kind
[Type Coercion](../typescript/type-coercion.md) admits elsewhere, and the double assertion is the
only form the compiler accepts for it.

```typescript
// src/http/pooled-fetch.ts
// Correct: one directive on the one cast, and the reason names both type packages.
/* eslint-disable-next-line larder/no-unknown-downcasting -- @acme/http and lib.dom declare
   different `Response` types for the same runtime value, and both declarations ship from outside
   this repository, so neither can be retyped and no runtime check can tell them apart. */
export const pooledFetch = acmeFetch as unknown as typeof fetch;

// Disallowed: a file-wide disable, so a second cast added to this module never reports.
/* eslint-disable larder/no-unknown-downcasting -- the HTTP types differ. */
export const pooledFetch = acmeFetch as unknown as typeof fetch;
```

Four things keep the entry narrow. The cast sits in the one module that presents the boundary, so
every caller imports the presented value and none repeats the claim. The directive is inline at that
cast, with a `--` reason naming both type packages and why neither can be retyped, and never a
config-level `off` or a `files` override, so a second cast added to the same file still reports. A
value whose shape is checkable at runtime takes a schema or a guard instead, because there the
difference is in the value and a check can find it. And a cast written at a call site because the
types are inconvenient there, or over a declaration that has gone stale, is the rule being defeated
rather than served: fix the declaration, or validate the value.

```typescript
// Correct: the caller takes the presented value, so it writes no cast.
const client = new LlmClient({ fetch: pooledFetch });

// Disallowed: the caller repeats the boundary because the types are inconvenient here.
/* eslint-disable-next-line larder/no-unknown-downcasting -- the client wants the DOM type. */
const client = new LlmClient({ fetch: acmeFetch as unknown as typeof fetch });
```

#### `@typescript-eslint/no-unnecessary-condition`

`@typescript-eslint/no-unnecessary-condition` is almost never a false positive, because it is
type-driven: it fires precisely because the declared type says the check cannot matter. When the
check does matter at runtime, the type is wrong, and the type is what gets fixed. A disable freezes
the wrong type in place and blinds the site to every future violation; deleting the condition
removes a guard the runtime still needs.

The recurring shape is index access. `noUncheckedIndexedAccess` is off in
`tooling/tsconfig/src/tsconfig.base.json`, and a workspace turns it on in its own tsconfig, so
`rows[0]` types as the element rather than `element | undefined`, and the guard reads as
unnecessary. Widen through the reference type instead:

```typescript
const first: (typeof rows)[number] | undefined = rows[0];
if (first) {
  return first.id;
}
```

The other recurring shapes of the report are answered the same way, by correcting the type or the
code:

- **A value the type claims is always defined** that actually arrives from an HTTP response or a
  database query gets a guard or a schema at the boundary
- **A redundant `?.` or `??`** either comes out, or the type learns the value is optional
- **A comparison against a value the union does not contain** means the union is wrong or the branch
  is dead

A disable survives only where the type cannot be corrected from inside this repository, and the
explanation says which case it is.

#### `react-hooks/refs`

`react-hooks/refs` may be disabled only for a genuine cross-module false positive: the rule cannot
see into another module, so it reports whenever a ref or a closure over one is handed to a function
it cannot analyze (a third-party middleware that stores the ref and dereferences it later, or a
local helper that gates a ref-capturing callback and never invokes it during render). Establish that
the ref is not dereferenced until an event handler, effect or layout effect runs, and say where. A
ref really read during render is fixed, not annotated, by moving the read into an effect or holding
the value in state.

#### `react/hook-use-state`

`react/hook-use-state` reports a `useState` call that is not destructured into a value and a setter,
and it is right for any state that changes. It is catalogued for one pattern: a value pinned on a
component's first render and held without a setter because it must never change, as in a provider
that keeps the first component or logger it was given so that an implementation declared inline does
not become a new type on every render and remount everything beneath it. The rule's own suggestions
fall short of that pattern. A setter would sit unused and fail `@typescript-eslint/no-unused-vars`,
and `useMemo` is a performance hint React may recompute rather than a guarantee that the value stays
pinned. The explanation says what makes the value fixed, because a value meant to follow a prop is
derived during render and a directive on it hides state that should not exist:

```tsx
// Correct: the setter is absent by design, and the explanation says why the value must not change.
const LinkProvider: FC<LinkProviderProps> = ({ children, component }) => {
  /* eslint-disable-next-line react/hook-use-state -- the value is pinned on the first render and
     has no setter by design: a new component type on a later render would remount every link
     below. */
  const [pinnedComponent] = useState(() => component);
  return <LinkContext value={pinnedComponent}>{children}</LinkContext>;
};

// Disallowed: the heading is meant to follow the prop, so the missing setter is state that should
// have been derived during render, and the directive hides it.
const Heading: FC<HeadingProps> = ({ title }) => {
  /* eslint-disable-next-line react/hook-use-state -- the setter is not needed. */
  const [heading] = useState(title);
  return <h2>{heading}</h2>;
};
```

#### `@typescript-eslint/no-explicit-any`

`@typescript-eslint/no-explicit-any` is `Never`. The requirement, `unknown` with a guard, and its
one inference exception, which `ignoreRestArgs` in `tooling/eslint/src/configs/base/typescript.mjs`
exempts by configuration so that it needs no directive, are argued in
[Type Coercion](../typescript/type-coercion.md). They are stated there once, so a change to the
option changes one page. No directive against the rule is ever written; the catalog is the
authority, and the rule is not in it.

#### `larder/no-finite-set-branching`

`larder/no-finite-set-branching` reports choosing on a value drawn from a finite set (an enum, a
literal union, or the value union of an `as const` object) by a comparison (`===`, `!==`, `==`,
`!=`) or by a membership test (`.includes` or `.has` on a fixed member list, an array literal, a
`new Set` over one or a tuple, judged by the argument's type). The fix is a `Record<Union, T>`
lookup declared `as const satisfies Record<Union, T>` where the value is the result, or a `switch`
that groups the members sharing a result where the answer steers a branch, never a
`Record<Union, boolean>` read as the test of a branch. Either one goes where the answer is used,
never inside a function that only returns it, as
[A Function That Only Answers Membership](../typescript/exhaustiveness.md#a-function-that-only-answers-membership)
argues.

The rule does not report these cases:

- **An `if` whose test is the comparison**, whose consequent exits (`return`, `throw`, `continue` or
  `break`) and which has no `else`, where a later statement of the same block pins what is left of
  the set: a `satisfies` statement over the compared value naming each remaining member explicitly
  (a literal type, `null`, `undefined`, an enum or frozen-object member, or `typeof X.Member`, never
  the whole set as in `role satisfies Role`), an `assertNever` call or a `never`-typed `const` over
  it, or a `switch` over it whose `default` holds a `never` pin over the same value. That covers the
  `if (x === A) return ...; return assertNever(x)` chain form that
  [Exhaustiveness](../typescript/exhaustiveness.md) admits
- **A comparison of two non-literal values**
- **A comparison against `null` or `undefined`**, unless the compared value's set has exactly one
  literal member beside its nullish ones
- **A discriminated-union property**, as in `event.type === 'click'` where `event` is a union of
  object types
- **A `boolean`**, which is not a finite set
- **A membership test on a list whose members are not written in the source**, such as an array or a
  set built from values that arrive at runtime, as in `this.codes.includes(code)`
- **A membership test whose argument is a type assertion**, as in
  `SizeUnits.includes(value as SizeUnit)`, the guard-argument cast that
  [Type Coercion](../typescript/type-coercion.md) writes without a comment
- **A strict `===` or `!==` comparison that is the whole expression body of the arrow function
  passed as the first argument to `.filter`, `.find`, `.findLast`, `.findIndex`, `.findLastIndex`,
  `.some` or `.every` on a collection**, where the union-typed operand is read off the callback's
  own first parameter (a member of it, or a name its object pattern declares), as in
  `rows.filter(row => row.status === 'open')`. A callback that selects, skips, or asks whether some
  or every element is one named member is selecting rather than dispatching, so a member added later
  is not silently absorbed into a catch-all. `==` and `!=`, comparisons joined with `&&`, `||` or
  `!`, a membership test, a block-bodied callback and a comparison against an outer variable are
  still reported.
- **A strict `===` or `!==` comparison against one member that names a boolean**: the initializer of
  a `const`, the value of an object-literal property or a class field, or the whole body of a
  function declaration, a method, a getter or a function bound to a `const`, a property or a field,
  as a sole `return` or an arrow's expression body. A comparison in an `if` or ternary test, one
  joined with `&&`, `||` or `!`, a `let` or `var` initializer and a function passed straight to a
  call are still reported. The function, method and getter bodies pass this lint rule alone:
  [Exhaustiveness](../typescript/exhaustiveness.md#a-function-that-only-answers-membership) bans a
  function that only answers membership, which review holds.

The rule reads type information, so it does nothing in a workspace without a type program. It is
enabled at `error` in `tooling/eslint/src/configs/base/typescript.mjs`, and each workspace that
still violates it grandfathers it through `withGrandfatheredRules`. Its `Limited` category names no
sanctioned case for a disable.

#### `larder/finite-set-switch-default`

`larder/finite-set-switch-default` reports the `default` of a `switch` over a finite-set
discriminant unless the `default` only asserts that the discriminant is `never`, in one of two
forms. The first is a call whose single argument is the discriminant and whose own type is `never`,
as in `return assertNever(x)`, which the rule recognizes by type and not by name. The second is a
single `const _name: never = x` declaration.

A `default` in either form is reported with a distinct message when the discriminant is not `never`
there, which means a case is missing. A `switch` with no `default` is not reported by this rule.

The rule reads type information, so it does nothing in a workspace without a type program. It is
enabled at `error` in `tooling/eslint/src/configs/base/typescript.mjs`, and each workspace that
still violates it grandfathers it through `withGrandfatheredRules`. Its `Limited` category names no
sanctioned case for a disable.

#### `larder/no-interpolated-class-names`

`larder/no-interpolated-class-names` reports a template literal that splices a value into part of a
class token, such as `bg-${color}` or `${size}-4`, where the template sits in a place that holds
class names. Tailwind generates a class only from a complete string in the source, so a spliced
class matches nothing it can read and produces no rule: the element renders without the style and
nothing fails. The fix is to write each class out whole and choose between them with a
`Record<Union, string>` lookup or a conditional.

The rule reads a template as holding class names in these places:

- **An argument of a class-merging helper** such as `cn` or `cva`, reached through a conditional
  branch, an operand that is more than a truthiness test, an array or a `.join` call, and every
  template nested in the variant maps of `cva` and `tv`
- **A `class` or `className` attribute, property or default value**, and any name that ends in
  `className`, `classNames` or `Classes`
- **A record that initializes such a name**, whatever its keys are called
- **A computed key in an object passed to a class-merging helper**

A template that only joins whole class names, as in `` `${base} flex` ``, is not reported, because
every class in it is a complete string elsewhere in the source. The test is whether an interpolation
touches non-space text or another interpolation.

The rule is enabled at `error` in `tooling/eslint/src/configs/base/core.mjs` and is off for specs,
scripts and tool configs, which ship no markup. It is not in the disable catalog, so no directive
disables it.

#### `larder/no-wholesale-module-mocks`

`larder/no-wholesale-module-mocks` is test-only because it only ever reports a spec's `vi.mock`
factory, and its entry covers one case: a module only the unit under test imports, whose real code
must never load, such as an SDK that opens connections on import. A partial mock reaches the real
module through `importOriginal()`, which runs exactly the code the mock exists to keep out, so
[Partial Module Mocks](../testing/partial-module-mocks.md) prescribes a wholesale factory with an
inline disable there.

Without the entry, the catalog's `Never` default would forbid the one directive that rule requires,
and the two rules would disagree on whether the exception exists.

#### `larder/no-unsafe-api-client-call`

`larder/no-unsafe-api-client-call` reports a call to `__unsafeQuery__` or `__unsafeMutate__`, which
[API Client Calls](../api-client-calls.md) disallows. The GraphQL client's own spec is the one place
that must call them, because it pins what the deprecated methods do. Its entry is test-only and
covers those blocks alone: an `eslint-disable` and `eslint-enable` pair wraps the `describe` blocks
that test the two methods, so a call written anywhere else in the spec still reports.

```typescript
// Correct: the directive spans only the blocks that test the unsafe methods.
/* eslint-disable larder/no-unsafe-api-client-call -- they test the unsafe methods */
describe('__unsafeQuery__', () => {
  /* ... */
});
/* eslint-enable larder/no-unsafe-api-client-call */

// Disallowed: the workspace config turns the rule off for the whole spec, so a call in any other
// block of the file goes unreported.
const ClientSpecExemption = {
  files: ['tests/client.test.ts'],
  rules: { 'larder/no-unsafe-api-client-call': 'off' },
};
```

#### `@eslint-react/no-use-context`

`@eslint-react/no-use-context` reports a `useContext` call, because React 19 reads a context with
`use`. `@ui/base` is written to React 19, but the Themekit theme compiles the primitives it renders
under React 18, which does not export `use`, so a module the theme compiles reads its context with
`useContext`, per [React Versions](../../workspaces/ui/base/react-versions.md). The entry covers
that read alone: one `eslint-disable-next-line` directive sits on each `useContext` call in such a
module, so a second read added to the same file still reports until it carries a directive of its
own. A config-level entry turning the rule off for the module would hide every later read in it, and
would never report as stale once the read is gone, where an unused inline directive does.

```tsx
// src/components/feedback/StatusIcon.tsx, compiled by the theme under React 18.

const NoticeToneContext = createContext<NoticeTone>('info');

// Correct: the directive covers the one read, and its explanation names why `use` cannot run here.
export const StatusIcon: FC<StatusIconProps> = ({ label }) => {
  /* eslint-disable-next-line @eslint-react/no-use-context -- the theme compiles this module under
     React 18, which does not export `use`. */
  const tone = useContext(NoticeToneContext);
  return <span aria-label={label} data-tone={tone} />;
};

// Disallowed: the read carries no directive, and the workspace config turns the rule off for the
// whole module, so a later read added to it goes unreported.
export const StatusIcon: FC<StatusIconProps> = ({ label }) => {
  const tone = useContext(NoticeToneContext);
  return <span aria-label={label} data-tone={tone} />;
};

const ThemeContextReadExemption = {
  files: ['src/components/feedback/StatusIcon.tsx'],
  rules: { '@eslint-react/no-use-context': 'off' },
};
```

## Writing the Directive

A directive names its rule, targets the narrowest span it can, and explains itself after `--`:

```typescript
/* eslint-disable-next-line no-console -- The logger is not in context during seeding. */
```

Target a single line with `eslint-disable-next-line`, in block form, on its own line above the code.
Prefer it to the trailing `eslint-disable-line` form. A block exemption opens with `eslint-disable`
and closes with a matching `eslint-enable` shortly after, and is never left open across unrelated
code.

A bare `eslint-disable` turns off everything and breaks the contract every escape shares: name the
rule and give the reason after `--`, as [Escape Hatches](./escape-hatches.md) requires, with no
exception for any rule. A `max-lines` directive needs its reason most of all, because without one
the file ceiling is waived and nothing says why the file could not split.

The shared configuration sets `reportUnusedDisableDirectives` to `error` in
`tooling/eslint/src/configs/base/core.mjs`, so a directive that outlives its violation is itself a
lint failure. Delete it once the code stops violating the rule.

## Reviewing a Directive a Diff Adds

A directive claims either that the rule was falsely reporting or that there was no other way to
write the code, and a reviewer has to be able to read the reason and agree. A review therefore rules
on every disable directive the diff adds, by five checks in order of how much each failure hides:

1. **The directive names a rule**: a bare `eslint-disable` turns off every rule for everything it
   covers, the `no-unsafe-*` family included. A review rates it `blocking`, because what it
   suppresses is unbounded and nothing downstream reports it.
2. **The directive is scoped to a line, or to a block that closes shortly after**: a line directive
   fails as unused once the code stops violating the rule, while an open block keeps covering
   whatever moves under it, code nobody has written yet included. A review rates a disable that is
   never re-enabled `blocking` for that reason.
3. **The catalog admits the rule for that file**: [The Catalog](#the-catalog) decides which rules
   may be disabled, and a directive it does not admit is not the author's call.
4. **The code could not be written to avoid the report**: [The Bar](#the-bar) sets that test, and
   where the code obviously could avoid the report, the fix is the code.
5. **The directive carries its reason after `--`**: the reason is what the reviewer agrees with.

A directive the diff only moved is never raised, since the change did not add it.

## Config-Level Exemptions

The directive discipline has a side door. The same exemption a directive would make at a call site
can be made in an `eslint.config.mjs` instead, as a `files` or `ignores` entry, and at config level
none of the discipline applies on its own. Nothing in a reviewed diff shows which files were
exempted, no per-site justification is demanded, and `reportUnusedDisableDirectives` cannot see the
entry, so it never expires: a config block survives the reason it was added, and no mechanism
notices. Under deadline that makes it the cheaper path, which is exactly why it carries its own bar.

The asymmetry that matters most is reach over time. A glob-scoped entry does not merely relax the
rule for the files that needed it; it relaxes it for **every file the glob will ever match**,
including files that do not exist yet. The inline form has the opposite property: once the code
stops violating the rule, the unused-directive reporting flags it and it gets deleted. That
difference is what decides which route is right, and it is the second question, never the first.

### The First Question Is Whether the Rule Can Be Satisfied

Both routes are last resorts. Before either is on the table, the code is examined for a form that
works and does not violate the rule at all, and where one exists, that is the answer. A rule felt to
be annoying, or judged unnecessary in this instance, is not a reason to disable it. Those are
arguments about whether the rule should be configured as it is, which is a decision made once, in
the open, for the whole repository; reaching for a disable instead settles that argument silently
and locally, in the one place least visible to anyone who would disagree.

Whether the rule can be satisfied is the gate both routes sit behind, and it rejects most of what
reaches it. A disable becomes admissible only when satisfying the rule is genuinely not possible:
the API forces the shape, the framework reads what the fix would erase, or the value legitimately
crosses a boundary the rule cannot see.

### Systemic Need Decides the Route

Once a disable is warranted, the question is what the reason belongs to. A **config-level entry is
correct only where the target needs the rule off systemically**, where every file the entry matches
violates the rule for one structural reason that is a property of the directory, module or file
itself, rather than of the code someone happened to write in it.

A service's `src/seed/` and `no-console` is the canonical shape. Those modules run once from a
terminal, outside any logger, so console output is their interface. The reason is not about any
particular script; it is about what that directory is for, which is why it holds for a file added
tomorrow and why the glob is the accurate description of its reach rather than an overreach.

```js
// Correct: the reason is a property of the directory, so it covers files not yet written.
/**
 * Defines the exemption that lets the seed scripts write to stdout and stderr.
 *
 * These modules run once from a terminal, so stdout and stderr are their interface rather than a
 * debugging leftover. Permanent by design: it holds for every file the directory will ever hold.
 */
const SeedConsole = { files: ['src/seed/*.ts'], rules: { 'no-console': 'off' } };

export default [...config, SeedConsole];
```

Where the need is **not** systemic (one file, or a handful of sites, violating for reasons of their
own), the inline directive is the route, and a config entry is the mistake this section exists to
prevent. Adding one per awkward case accumulates blocks that each widen silently to every file they
match and never expire, for reasons that were never about the files in the first place.

```js
// Disallowed: two files happened to need it, which is not a property of `src/seed/`. The entry
// exempts every file the directory will ever hold, for a reason that was never about the directory.
export default [
  ...config,
  {
    files: ['src/seed/**'],
    rules: { '@typescript-eslint/no-unnecessary-condition': 'off' },
  },
];
```

The two sites the `src/seed/` entry was written for take
`eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- ...` instead, each carrying
the reason it is there (the third-party declaration whose guarantee the type overstates), and each
disappearing when the code stops needing it.

### The Catalog Gates the Inline Route

The inline route is open only where the disable catalog allows it. Every rule carries a category in
`tooling/eslint/src/support/rules/disable-catalog.mjs`: `Limited`, `LimitedTestOnly`, or `Never`,
which is the implicit category of every rule the catalog does not name. Where the catalog says
`Never`, neither route is available: the code changes to satisfy the rule, and a config-level entry
is not the way around that answer.

### Every Entry Carries Its Explanation and Its Removal Condition

Every config-level entry carries its explanation and its removal condition, as a doc on a named
constant that holds the entry, declared above the exported array: the same content the inline `--`
explanation carries, plus what would have to be true to remove it. The form follows from
[Comments and Deferred Work](../style/commenting/comments.md), which admits no comment in a node
file outside three exemptions, none of them this one. That ban rests on a node file having a
declaration to hang a doc on, and an exemption entry is a value that can carry a name, so the
extraction the ban asks for always succeeds here, and the exemptions read as a list at the top of
the file:

```js
// Correct: the explanation and the removal condition are a doc on the constant holding the entry.
/**
 * Defines the exemption that lets the seed scripts print their progress.
 *
 * The scripts run outside the Nest application context, so no logger exists to route a line
 * through. Removed once the seed runs inside the application.
 */
const SeedScriptConsole = { files: ['src/seed/**/*.ts'], rules: { 'no-console': 'off' } };

export default [...config, SeedScriptConsole];
```

```js
// Disallowed: the same explanation as a comment inside the entry, which a node file never holds.
export default [
  ...config,
  {
    /* The scripts run outside the Nest application context, so no logger exists to route a line
       through. Removed once the seed runs inside the application. */
    files: ['src/seed/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
];
```

"Permanent by design" is a valid removal condition only when it is stated with its reason: a
service's `eslint.config.mjs` entry turning `no-console` off for `src/seed/*.ts` says the modules
run once from a terminal and report on it, which is why the rule is off rather than grandfathered.
The requirement covers every scoping shape (a `files` override, an `ignores` entry, and the inverted
`ignores`-plus-`rules` form), because each withdraws a check for a set of files.

### Where a Systemic Exemption Belongs

Where a systemic exemption belongs depends on how far its file class reaches. Generated output,
build artifacts and the test-file relaxations are the same shape as a service's `src/seed/`: the
reason belongs to the target, and it is stated where it sits. A class every workspace shares belongs
in the shared configuration's own modules, per
[ESLint Configuration Is Shared and Layered](../../monorepo/guardrails/eslint.md), which is where
the test-file and config-file classes are already defined, rather than repeated in every workspace
config that then drifts. A rule wrong for an entire workspace is turned off in that workspace's own
`rules` block with its reasoning recorded. A service whose dependency injection reads decorator
metadata at runtime turns off a rule whose fixer would erase that metadata, and the exemption is
systemic in the same sense: the reason is a property of how that workspace is built.

### No Exemption Is a Backlog

No exemption is a backlog. A set of existing violations of a rule that should stay on is
grandfathered, never scoped away. The two look similar and age in opposite directions: a
grandfathered list shrinks under `reportUnusedDisableDirectives` and reads as debt somebody owes,
while an exemption reads as a settled decision and never expires. Using the second to hold the first
is how a configuration quietly stops describing the codebase it governs.
