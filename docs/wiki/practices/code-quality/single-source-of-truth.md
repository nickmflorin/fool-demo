<!-- Rule-sync: 77d6bbe21eb9 -->
<!-- cspell:ignore resuable -->

# One Declaration Per Fact

This page argues why a set of allowed values, a mapping or a threshold is declared exactly once, why
the form of that declaration is chosen by its widest consumer, and why a second copy is acceptable
only when something regenerates it and something else fails when it drifts. The rule does not reach
a test file: a `*.test.*` or `*.spec.*` file is outside it.

## The Failure Is Silent, Which Is Why It Needs a Rule

A fact the repository enforces (the members of a set, a mapping between two things, a threshold, a
list of allowed values) tends to arrive in several places at once. A validation script needs it, a
schema needs it, a rule page tabulates it for a reader, and an agent instruction restates it. Each
copy is correct on the day it is written.

Nothing reports the day one of them stops being correct. The script still passes, the schema still
parses, the page still reads well, and the four have stopped describing the same thing. The first
symptom is someone acting on whichever copy they happened to open.

```typescript
// Disallowed: the members are declared three times. Adding a fourth compiles, validates and
// documents nothing, and no check says so.
// tooling/monorepo/src/scripts/validate-thing.mts
const Kinds = ['alpha', 'beta', 'gamma'];
// services/api/src/thing/schema.ts
export const KindSchema = z.enum(['alpha', 'beta', 'gamma']);
// docs/wiki/practices/…/thing.md
// | `alpha` | … | `beta` | … | `gamma` | … |
```

```typescript
// Correct: one declaration, and everything else reads it.
// tooling/lib/src/thing-kinds.mts
export const ThingKinds = ['alpha', 'beta', 'gamma'] as const;
export type ThingKind = (typeof ThingKinds)[number];
export const ThingKindSchema = z.enum(ThingKinds);
```

## The Declaration Form Decides What Can Read It

Pick the form by the widest consumer, not by the nearest one:

| The value is read by                         | Declare it in                                          |
| -------------------------------------------- | ------------------------------------------------------ |
| TypeScript only                              | A `.mts` module, `as const`, with the type derived     |
| TypeScript, and a tool that cannot import it | The same module, with the other form **generated**     |
| A documentation table a reader needs         | The same module, with the table **checked** against it |

**A JSON file is the wrong form wherever literal types are wanted**, and it is the form most often
reached for, because it looks neutral and every language can read it. An imported JSON value widens
to `string`. The compiler therefore cannot tell `'reusable'` from `'resuable'`, which is precisely
the mistake the declaration existed to prevent. The form discards the one property that made it
worth centralizing.

A `.mts` module declared `as const` keeps the literals, and a JSON file generated from it serves the
consumer that cannot import TypeScript.

Take a taxonomy of workspace types. Its module declares every type and sub-type `as const`; the
literal types, the zod schema that parses a manifest and the pair validation are all derived from
that one declaration, and a package manager's constraint engine requires the module directly. The
engine runs the file as CommonJS, and Node strips a module's types on `require`, so the constraint
reads the declaration itself rather than a rendered JSON copy that a generator and a drift check
would have to hold in step. A generated artifact is the answer only for a consumer that cannot
import the module at all, and each one that can is one fewer copy to hold in step.

## Prose Restates and Is Checked, Never Trusted

A rule page, a reference table or an agent instruction may restate a set for a reader. A table is
easier to read than a module, and sending every reader to the source would be a worse page.

What makes the restatement acceptable is that something compares it. The check ships in the same
change as the table, because a table nothing compares is a second declaration wearing a
documentation's clothes. Prose is the copy most likely to drift, since editing it feels like writing
rather than like changing a value.

Where several pages restate the workspace sub-types, a check fails when any of them has a sub-type
wrong, missing or invented: `yarn workspaces:table` holds the rule page and its wiki twin, and
`yarn docs:index` holds the reference model.

## Deriving From Prose Is Not Deriving From Data

A value parsed out of a sentence looks like the opposite of duplication: there is one copy, and the
code reads it. It behaves worse than duplication, because the coupling is to the phrasing rather
than to the value, and the phrasing changes for reasons that have nothing to do with what is being
read.

```text
Disallowed: the workspace a page documents, resolved by matching the sentence it opens with.
  /lives at `([^`]+)`/i.exec(page)

Correct: the same mapping, declared in the manifest and read as data.
  workspace.docs
```

The severance is silent in the worst way. A parse that fails returns nothing, and nothing
distinguishes "this page could not be resolved" from "this page had nothing to report", so a check
built on the parse goes on passing over the files it can no longer see. Rewording the sentence every
workspace reference page opens with severs each of them from its manifest at once, and that check
reports a pass throughout.

## Where a Second Copy Is Genuinely Required

Two consumers sometimes cannot share a module (a tool that reads only YAML or JSON, a build-time
generator and a runtime bundle). A CommonJS file is not one of them, since Node loads a TypeScript
module on `require` with its types stripped. Such consumers still get one declaration and one
generated artifact.

Three things make a generated second copy acceptable, and all three are required:

1. The generated file carries a header naming its source.
2. A script regenerates it.
3. CI fails when the two disagree.

A copy nobody regenerates and nothing compares is the defect this page names, whatever the reason it
was made.
