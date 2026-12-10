<!-- Rule-sync: e7a581c9d0e7 -->

# Escape Hatches

<!-- illustrative-paths: packages/auth -->

This page names every mechanism that withdraws a machine check by hand (the ESLint disable directive
and the coverage pragma), sets the one contract they answer to, and records that the TypeScript
suppression comment is banned.

## Content

A machine check is a standing claim about the codebase, verified on every run. An escape hatch is a
hand-written counter-claim: _this check is wrong here, or this code cannot satisfy it_. The
mechanisms differ in syntax, but not in what they assert: each one trades a verified guarantee for
an author's word. That is why one contract covers all of them: the counter-claim names what it
suppresses, says why, and can be traced to whoever made it.

A `cspell:` directive is not one of them. It carries nothing beside it, and
[Spelling](./spelling.md) fixes its form: the word it suppresses sits on the next line where a
reviewer reads it, the cases that may use it are already fixed there, and a reason after it would be
the one prose in the file that nothing spell-checks.

The contract has three parts, and the third is the one that varies by mechanism:

1. **Name the target** at the narrowest scope the syntax allows.
2. **Carry the reason after a `--` separator**, the same separator in every mechanism, so every
   escape in the repository reads the same way and is held to the same bar.
3. **State the removal condition when nothing will ever flag the escape as stale**, which depends on
   whether the mechanism expires on its own.

### What Belongs Here

This page sets the contract common to every escape mechanism (naming, justification, expiry and
ownership), the form of the coverage pragma, and the ban on TypeScript suppression comments.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                             | It goes here instead                                          |
| ---------------------------------------------------- | ------------------------------------------------------------- |
| When an ESLint rule may be disabled, and the catalog | [ESLint](./eslint.md)                                         |
| The coercion discipline a type assertion sits under  | [Type Coercion](../typescript/type-coercion.md)               |
| When a comment is justified, and what it may say     | [Comments and Deferred Work](../style/commenting/comments.md) |
| Comment block shape, and the JSDoc doctrine          | [JSDoc](../style/commenting/jsdoc/index.md)                   |

## Self-Expiring and Silent Escapes

The mechanisms split by what happens once the escape outlives its reason, and the split decides how
much the annotation must carry.

An inline ESLint directive expires: the shared configuration sets `reportUnusedDisableDirectives` to
`error` in `tooling/eslint/src/configs/base/core.mjs`, so a directive whose violation is gone fails
the lint until someone deletes it. For it, the reason is enough; the toolchain owns the expiry.

A coverage pragma and a config-level lint exemption are silent. Nothing reports either as stale;
each survives its reason indefinitely, invisible in every diff after the one that added it. A silent
escape therefore carries what the tooling cannot supply: its removal condition (what would have to
become true for it to come out) or the statement that it is permanent by design, and why.
"Permanent" is a legitimate answer only when it is written down; an escape that is permanent by
omission is just one nobody has questioned yet.

## Every Escape Has an Owner

An escape is a claim, and a claim needs someone answerable for it. The owner is the author of the
commit that introduces the escape, and `git blame` is the registry that connects the two.

The annotation itself never names a person. Withholding the name is a deliberate resolution of a
real tension: an inline owner tag would make the attribution visible at the site, but a name in a
comment is information whose correctness lives outside the file (people leave, and nothing in the
code changes when they do), which is exactly the class of content
[Comments and Deferred Work](../style/commenting/comments.md) bans. Blame survives refactors,
follows the file through renames with `git log --follow`, and is never stale, because it is derived
from history rather than restated in it. What the annotation carries instead is the thing a future
reader can act on without finding the author: the reason and, for a silent escape, the removal
condition.

Ownership is what makes copying an escape forward a defect. A directive pasted into new code, or
carried through a refactor without re-verifying its claim against the new site, is a counter-claim
nobody actually made: the original author never saw this site, and the new author never checked the
claim. Re-verify the claim and re-sign it by committing it, or delete it and let the check speak.

## ESLint Directives

The ESLint disable directive is the strictest mechanism, and the one the others are measured
against. [ESLint](./eslint.md) governs it in full: every rule `Never` by default, a closed catalog
of disable-able rules, the false-positive-or-no-other-way bar, the `--` explanation on the
directive, and the config-level exemption discipline for escapes that live in configuration rather
than beside code. Nothing on this page loosens any of it.

## TypeScript Suppression Comments

`@ts-expect-error`, `@ts-ignore` and `@ts-nocheck` are banned outright, because each withdraws the
compiler's check by a mechanism a description cannot make safe. `@ts-ignore` suppresses whether or
not anything is wrong, `@ts-nocheck` un-types an entire file, and `@ts-expect-error` swallows
**every** error the next line reports, so a line with two errors hides both behind one directive.
The shared configuration reports each at `error` through `@typescript-eslint/ban-ts-comment`
(`tooling/eslint/src/configs/base/typescript.mjs`), with no description that makes one acceptable.

The configuration carries three grandfather lists (`TsCommentGrandfathered`, `TsIgnoreGrandfathered`
and `TsNocheckGrandfathered`) naming the existing files outside the API that still hold one. A list
only shrinks: a file leaves it in the change that removes the comment, and no file is added.

The cases the directive once served have other forms. A type-level expectation in a spec, such as
that a function type is not accepted where a handler is wanted, is written with Vitest's
`expectTypeOf`. A test simulating an environment the types assume is present, to exercise a runtime
guard (a spec removing a browser global to reach the branch that runs without it), stubs the global
with `vi.stubGlobal`. Neither forces an ill-typed **input** into the unit, which
[Safety Standards in Tests](../testing/safety-standards.md) bans:

```typescript
// Correct: a type-level expectation the test runner checks, and a deliberately incomplete
// environment stubbed through Vitest.
expectTypeOf<() => Order>().not.toExtend<Handler>();
vi.stubGlobal('BroadcastChannel', undefined);
```

```typescript
// Disallowed: a suppression comment, which `@typescript-eslint/ban-ts-comment` reports.
// @ts-expect-error -- a function returning an order is not a handler
const handler: Handler = (): Order => order;
```

A suppression must never silence a report that is telling the truth about runtime data. A value
whose shape the compiler doubts is validated, not suppressed: that is the coercion discipline,
[Type Coercion](../typescript/type-coercion.md), and its answer is a guard or a schema.

## Coverage Pragmas

The form is `/* istanbul ignore next -- reason */`, with `else`, `if` and `file` variants scoped the
same way. The workspaces that measure coverage pin every threshold at 100, which gives the pragma
its meaning: it is the deliberate, visible, per-span alternative to lowering a number that covers
the whole workspace. A pragma is justified only for a span that is unreachable by construction, or
reachable only in an environment the suite cannot produce. Untested logic never gets a pragma; it
gets a test, because a pragma over reachable logic converts "100% covered" from a fact into a
fiction while leaving the number intact.

A pragma reaches the instrumenter only where the workspace's build preserves it. Under Vitest the
coverage provider instruments after Vite's TypeScript transform, which is oxc under Vite 8, and
esbuild in `packages/auth`, which stays on Vite 5, so a hint the transform drops is gone before
anything reads it, and nothing reports why the span stays uncovered. The workspace's
`vitest.config.ts` therefore carries a plugin marking each hint `@preserve` before the transform
sees the file, and adding a hint to a workspace without that plugin means adding the plugin too. The
measured behavior, including which comment forms survive each transform, is in
[Coverage Instrumentation](../../../reference/testing/coverage-instrumentation.md).

The marker does not protect a hint in every position. Under Vite's oxc transform, put a coverage
hint on its own line before a statement (an `if` included) or a class member; oxc can drop one
placed inside an expression or at an `else`, even when it is marked `@preserve`, so move a fallback
into its own `if` first:

```typescript
// Correct: the fallback sits in an `if` of its own, and the hint is on its own line before it.
let label = order.label;
/* istanbul ignore if -- every stored order carries a label; only the type allows its absence. */
if (label === undefined) {
  label = 'untitled';
}
```

```typescript
// Disallowed: the hint sits after `??`, where oxc can drop it, marked `@preserve` or not.
const label =
  order.label ??
  /* istanbul ignore next -- every stored order carries a label; only the type allows its absence. */
  'untitled';
```

Coverage pragmas are the silent kind, so the reason must be durable: it states what makes the span
uncoverable, in terms a reader can re-check when the surrounding code changes. The canonical case is
the `never` guard whose unreachability is the point, argued in
[Exhaustiveness](../typescript/exhaustiveness.md):

```typescript
/* istanbul ignore next -- unreachable for every type-correct caller, which is the point: the
   compiler proves the switch exhausted its union before this can be called. */
```

That pragma also shows what "durable" means: covering the guard would take a value built by type
assertion, which the rules disallow, so the span stays uncoverable for as long as the coercion rules
stand, which is a removal condition a reader can evaluate without asking anyone.

## What Is Never an Escape

Two things look like escape hatches and are banned precisely because they are not. Each withdraws a
check with no marker a reader or a tool can find:

1. **A Type Assertion**: `as`, `as unknown as` or `value!`, which silences the compiler
2. **Reshaping Code to Dodge a Check**: hand-formatting or contorting code until a check stops
   firing

### A Type Assertion

A type assertion (`as`, `as unknown as`, `value!`) silences the compiler silently: to the linter it
is a well-typed expression, and to a reader it is indistinguishable from a sound one. The sanctioned
mechanisms exist so that every withdrawal of a check is visible and reviewable; the assertion is the
invisible version. [Type Coercion](../typescript/type-coercion.md) governs the narrow type-level
cases where one is legitimate, and each of those requires the same justifying comment this page
requires of every escape.

### Reshaping Code to Dodge a Check

Reshaping code to dodge a check (hand-formatting around Prettier, contorting an expression until a
rule stops firing) is the same silent withdrawal by other means. [ESLint](./eslint.md) bans it: when
the check is wrong, the fix is the shared configuration, where the disagreement is resolved once and
visibly.
