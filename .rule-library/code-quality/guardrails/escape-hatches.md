---
description:
  'Every escape hatch (an ESLint disable, a coverage pragma) names its target, carries its reason,
  and states its removal condition, and a TypeScript suppression comment is banned outright'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:@typescript-eslint/ban-ts-comment']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.guardrails']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/guardrails/escape-hatches.md -->

# Escape Hatches

<!-- illustrative-paths: packages/auth -->

An escape hatch is an annotation that switches off a machine check for a span of code: an ESLint
disable directive or an `istanbul ignore` coverage pragma. One contract covers both. A `cspell:`
directive is not one: it carries nothing beside it, and
`docs/wiki/practices/code-quality/guardrails/spelling.md` fixes its form. A TypeScript suppression
comment is no escape hatch either, because it is banned.

## The Shared Contract

- **Name the check being suppressed, at the narrowest scope the syntax allows.** An ESLint directive
  names its rule; a coverage pragma names its span (`next`, `else`, `if`, `file`).
- **Carry the reason after a `--` separator, in every mechanism.** The reason holds each escape to
  one test: the check is falsely reporting, or the code cannot be written another way.
- **State the removal condition when no tool will ever flag the escape as stale.** Inline ESLint
  directives expire on their own: the shared config sets `reportUnusedDisableDirectives` to `error`
  in `tooling/eslint/src/configs/base/core.mjs`. Coverage pragmas and config-level lint exemptions
  are silent, so the annotation says what would have to become true for it to come out, or that it
  is permanent by design, and why.

## Every Escape Has an Owner

- The owner is the author of the commit that introduces the escape, and `git blame` is the registry.
- **The annotation never names a person, which
  `docs/wiki/practices/code-quality/style/commenting/comments.md` bans from comments outright.**
- **Never copy an escape forward into new code, or carry one through a refactor, without
  re-verifying its claim against the new site.**

## ESLint Directives

`docs/wiki/practices/code-quality/guardrails/eslint.md` governs them in full: every rule `Never` by
default, a closed catalog of disable-able rules, the false-positive-or-no-other-way bar, the `--`
explanation, and the config-level exemption discipline. Nothing here loosens any of it.

## TypeScript Suppression Comments

- **`@ts-expect-error`, `@ts-ignore` and `@ts-nocheck` are banned outright.** The shared
  configuration reports each at `error` through `@typescript-eslint/ban-ts-comment`
  (`tooling/eslint/src/configs/base/typescript.mjs`), and no description makes one acceptable.
- **A type-level expectation in a spec is written with Vitest's `expectTypeOf`**, never a
  suppression comment over the line that should not compile.
- **A spec that simulates an environment the types assume is present, to exercise a runtime guard,
  stubs the global with `vi.stubGlobal`**, such as a spec removing a browser global to reach the
  branch that runs without it.
- **The configuration carries three grandfather lists (`TsCommentGrandfathered`,
  `TsIgnoreGrandfathered` and `TsNocheckGrandfathered`) naming the existing files outside the API
  that still hold one.** A list only shrinks, and no file is added to one.
- **Never suppress a report that is telling the truth about runtime data: the fix is a guard or a
  schema, per `docs/wiki/practices/code-quality/typescript/type-coercion.md`.**

```typescript
// Correct: a type-level expectation the test runner checks, and a deliberately incomplete
// environment stubbed through Vitest.
expectTypeOf<() => Order>().not.toExtend<Handler>();
vi.stubGlobal('BroadcastChannel', undefined);

// Disallowed: a suppression comment, which `@typescript-eslint/ban-ts-comment` reports.
// @ts-expect-error -- a function returning an order is not a handler
const handler: Handler = (): Order => order;
```

## Coverage Pragmas

- **The form is `/* istanbul ignore next -- reason */`, with `else`, `if` and `file` variants scoped
  the same way.**
- **A pragma is justified only for a span unreachable by construction, or reachable only in an
  environment the suite cannot produce.**
- **Untested logic never gets a pragma; it gets a test.**
- The workspaces that measure coverage pin every threshold at 100, so the pragma is the deliberate,
  visible alternative to lowering a threshold.
- A pragma reaches the instrumenter only where the workspace's build preserves it. Under Vitest the
  coverage provider instruments after Vite's TypeScript transform, which is oxc under Vite 8, and
  esbuild in `packages/auth`, which stays on Vite 5. The workspace's `vitest.config.ts` carries a
  plugin marking each hint `@preserve` before the transform sees the file, as `kitchen`'s does.
- **Adding a hint to a Vitest workspace without that plugin means adding the plugin too.**
- **Under Vite's oxc transform, put a coverage hint on its own line before a statement (an `if`
  included) or a class member; oxc can drop one placed inside an expression or at an `else`, even
  when it is marked `@preserve`, so move a fallback into its own `if` first.**

```typescript
// Correct: the fallback sits in an `if` of its own, and the hint is on its own line before it.
let label = order.label;
/* istanbul ignore if -- every stored order carries a label; only the type allows its absence. */
if (label === undefined) {
  label = 'untitled';
}

// Disallowed: the hint sits after `??`, where oxc can drop it, marked `@preserve` or not.
const label =
  order.label ??
  /* istanbul ignore next -- every stored order carries a label; only the type allows its absence. */
  'untitled';
```

- The measured behavior is `docs/wiki/reference/testing/coverage-instrumentation.md`.
- **No tool reports a stale pragma, so the reason must be durable: it states what makes the span
  uncoverable, so a reader can tell when that stops being true.**

The canonical case is the `never` guard whose unreachability is the point, argued in
`docs/wiki/practices/code-quality/typescript/exhaustiveness.md`:

```typescript
/* istanbul ignore next -- unreachable for every type-correct caller, which is the point: the
   compiler proves the switch exhausted its union before this can be called. */
```

## What Is Never an Escape

- **A type assertion (`as`, `as unknown as`, `value!`) is not a sanctioned escape mechanism.** It
  withdraws the compiler's check silently, with no marker a reader or a tool can find.
  `docs/wiki/practices/code-quality/typescript/type-coercion.md` governs the narrow type-level cases
  where one is legitimate.
- **Reshaping code to dodge a check, such as hand-formatting around Prettier or contorting an
  expression until a rule stops firing, is the same silent withdrawal.**
- **When the check is wrong, change the shared configuration, per
  `docs/wiki/practices/code-quality/guardrails/eslint.md`.**
