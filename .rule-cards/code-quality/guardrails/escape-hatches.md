<!-- Generated from .rule-library/code-quality/guardrails/escape-hatches.md by `yarn rules:build` — edit the library file, never this one. Rule body: e7a581c9d0e7 -->

# Escape Hatches

An escape hatch is an annotation that switches off a machine check for a span of code: an ESLint
disable directive or an `istanbul ignore` coverage pragma. One contract covers both. A `cspell:`
directive is not one: it carries nothing beside it, and
`docs/wiki/practices/code-quality/guardrails/spelling.md` fixes its form. A TypeScript suppression
comment is no escape hatch either, because it is banned.

## The Shared Contract
- **Name the check being suppressed, at the narrowest scope the syntax allows.**
- **Carry the reason after a `--` separator, in every mechanism.**
- **State the removal condition when no tool will ever flag the escape as stale.**

## Every Escape Has an Owner
- **The annotation never names a person, which `docs/wiki/practices/code-quality/style/commenting/comments.md` bans from comments outright.**
- **Never copy an escape forward into new code, or carry one through a refactor, without re-verifying its claim against the new site.**

## TypeScript Suppression Comments
- **`@ts-expect-error`, `@ts-ignore` and `@ts-nocheck` are banned outright.**
- **A type-level expectation in a spec is written with Vitest's `expectTypeOf`**, never a suppression comment over the line that should not compile.
- **A spec that simulates an environment the types assume is present, to exercise a runtime guard, stubs the global with `vi.stubGlobal`**, such as a spec removing a browser global to reach the branch that runs without it.
- **The configuration carries three grandfather lists (`TsCommentGrandfathered`, `TsIgnoreGrandfathered` and `TsNocheckGrandfathered`) naming the existing files outside the API that still hold one.**
- **Never suppress a report that is telling the truth about runtime data: the fix is a guard or a schema, per `docs/wiki/practices/code-quality/typescript/type-coercion.md`.**

## Coverage Pragmas
- **The form is `/* istanbul ignore next -- reason */`, with `else`, `if` and `file` variants scoped the same way.**
- **A pragma is justified only for a span unreachable by construction, or reachable only in an environment the suite cannot produce.**
- **Untested logic never gets a pragma; it gets a test.**
- **Adding a hint to a Vitest workspace without that plugin means adding the plugin too.**
- **Under Vite's oxc transform, put a coverage hint on its own line before a statement (an `if` included) or a class member; oxc can drop one placed inside an expression or at an `else`, even when it is marked `@preserve`, so move a fallback into its own `if` first.**
- **No tool reports a stale pragma, so the reason must be durable: it states what makes the span uncoverable, so a reader can tell when that stops being true.**

## What Is Never an Escape
- **A type assertion (`as`, `as unknown as`, `value!`) is not a sanctioned escape mechanism.**
- **Reshaping code to dodge a check, such as hand-formatting around Prettier or contorting an expression until a rule stops firing, is the same silent withdrawal.**
- **When the check is wrong, change the shared configuration, per `docs/wiki/practices/code-quality/guardrails/eslint.md`.**

Full rule: .rule-library/code-quality/guardrails/escape-hatches.md
