# Coverage Instrumentation

This page describes how a coverage run reaches the code it measures, and why an `istanbul ignore`
hint needs help to survive the journey in a Vitest workspace.

## One Runner, One Transform

Every workspace measuring coverage runs Vitest and instruments with istanbul, and the TypeScript
reaches the instrumenter through Vite 8's oxc transform. The transform matters for one reason: oxc
discards some comments, and an `istanbul ignore` hint is a comment.

`@vitest/coverage-istanbul` instruments **after** Vite has transformed TypeScript to JavaScript. The
transform keeps only _legal_ comments, those carrying `@license` or `@preserve`, or opening with
`!`, so a hint written the way `docs/wiki/practices/code-quality/guardrails/escape-hatches.md`
prescribes can be gone before the instrumenter runs. The failure is silent. The hint reads as though
it works, the guard it covers stays uncovered, and the only symptom is a threshold the run cannot
meet.

## The Legal-Comment Form Alone Does Not Work

Marking the comment legal with a leading `!` keeps it, and istanbul then refuses it. The hint is
matched by an anchored expression in `istanbul-lib-instrument/src/visitor.js`, so the text has to
**open** with `istanbul ignore`:

```javascript
const COMMENT_RE = /^\s*istanbul\s+ignore\s+(if|else|next)(?=\W|$)/;
```

`COMMENT_RE` does not carry `file`; the `file` variant is matched by a separate `COMMENT_FILE_RE` in
the same module, anchored the same way. Both open on the hint, so the requirement that the text open
with `istanbul ignore` holds for every variant.

```typescript
// Disallowed: the transform keeps it, and the leading `!` makes istanbul's expression miss.
/*! istanbul ignore next -- unreachable for every type-correct caller. */

// Correct: the text still opens with the hint, and `@preserve` is what the transform keeps it for.
/* istanbul ignore next -- unreachable for every type-correct caller. @preserve */
```

`@preserve` satisfies both conditions at once: the transform reads the marker anywhere in the
comment, while istanbul reads only the opening.

## The Marker Is Appended by a Plugin, Not by Hand

A Vite plugin appends `@preserve` to every hint before Vite's TypeScript transform sees the file.
`@tooling/testing/coverage-hints` publishes it as `preserveCoverageHints`. The plugin has to run
with `enforce: 'pre'`, because after the transform a dropped comment is already gone. What the
marker does to a report's columns is the JSDoc of `preserveCoverageHints` in
`tooling/testing/src/coverage-hints.mts`.

## A Hint Inside an Expression Does Not Survive oxc

The marker does not carry a hint through oxc from every position. Under Vite's oxc transform, put a
coverage hint on its own line before a statement (an `if` included) or a class member; oxc can drop
one placed inside an expression or at an `else`, even when it is marked `@preserve`, so move a
fallback into its own `if` first.

A measurement against the installed oxc transform (Vite 8.0.16) shows which positions keep a hint. A
hint opening with `istanbul ignore` fared the same with and without `@preserve`, and one opening
with `!`, which istanbul refuses, survived every position measured:

| Position of the hint                    | Survives the transform, marked or not |
| --------------------------------------- | ------------------------------------- |
| On its own line before an `if`          | Yes                                   |
| On its own line before a declaration    | Yes                                   |
| On its own line before a class's method | Yes                                   |
| After `??`                              | No                                    |
| Before `else`                           | No                                    |

```typescript
// Disallowed: oxc drops the hint from inside the expression, marker and all.
const label = item.label ?? /* istanbul ignore next -- @preserve */ 'untitled';
```

```typescript
// Correct: the fallback sits in an `if` of its own, and the hint comes before that statement.
let label = item.label;
/* istanbul ignore if -- @preserve */
if (label === undefined) {
  label = 'untitled';
}
```

## What an Author Writes

The comment's form does not change at the call site, and under oxc its position is limited as
[A Hint Inside an Expression Does Not Survive oxc](#a-hint-inside-an-expression-does-not-survive-oxc)
describes. The form `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` prescribes (the
rule named, the reason after a `--` separator) is what goes in the source, and the plugin makes it
reach the instrumenter:

```typescript
/* istanbul ignore next -- unreachable for every type-correct caller, which is the point: the
   compiler proves the switch exhausted its union before this can be called. */
```

## Where the Plugin Is Not Installed

Every workspace with a suite imports the shared plugin. What its absence would cost depends on the
language a source is written in, because the discard is a property of the TypeScript transform
rather than of Vitest.

### JavaScript Sources Keep the Hint

A JavaScript source keeps its hint without the plugin. `@tooling/eslint` is the measured case, and
the plugin it now carries does not reach it, since the plugin's extension test matches no `.mjs`
module: `tooling/eslint/src/support/rules/restricted-imports.mjs` carries an `istanbul ignore if`
over a guard whose throw no test reaches, and `yarn workspace @tooling/eslint test:cov` reports 100%
branches, which it could not do if the hint had been dropped. That the shared plugin's own extension
test is `/\.[cm]?tsx?($|\?)/` says the same thing from the other side: a module with no type syntax
to strip never needs the rewrite.
