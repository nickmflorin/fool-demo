---
description:
  'A set of allowed values, a mapping or a threshold is declared once, in a form every consumer can
  read; a second declaration is generated from the first and checked, never written by hand'
paths:
  - '**/*.<js-ts>'
  - '**/*.json'
  - '**/*.md'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.redundancy', 'documentation.truth']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/single-source-of-truth.md -->

# One Declaration Per Fact

A fact the repository enforces (the members of a set, a mapping between two things, a threshold, a
list of allowed values) is declared **once**, in a form every consumer can read. Every other place
that needs it derives it, imports it, or is generated from it and checked.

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

- **Never declare a value in a JSON file where literal types are wanted.** An imported JSON value
  widens to `string`. A JSON file generated from the `.mts` module serves a consumer that cannot
  import TypeScript.
- **Declare a value in the form its widest consumer can read, never the nearest consumer's.**
- **A value read by TypeScript only is declared in a `.mts` module, `as const`, with the type
  derived.**
- **A value read by TypeScript and by a tool that cannot import it is declared in the same module,
  with the other form generated.**
- **A value a documentation table restates is declared in the same module, with the table checked
  against it.**
- **A consumer that can import the module does**, a CommonJS one included, since Node strips a
  module's types on `require`. The generated form is the fallback for a consumer that genuinely
  cannot, never the first choice.
- **Derive the schema and the literal types from the one declaration**, as a workspace-type taxonomy
  derives its zod schema from its `as const` members.

## Prose Restates and Is Checked, Never Trusted

A rule page, a reference table or an agent instruction may restate a set for a reader, but a check
holds the restatement to the declaration, and the check ships in the same change as the table. A
table nothing compares is a second declaration.

- **A restated set is held to its declaration by a check that ships in the same change as the
  table.**

Where several pages restate the workspace sub-types, a check fails when any of them has a sub-type
wrong, missing or invented: `yarn workspaces:table` holds the rule page and its wiki twin, and
`yarn docs:index` holds the reference model.

## Deriving From Prose Is Not Deriving From Data

- **Never derive a value by parsing a sentence.** A rewording severs the parse silently, and an
  empty result looks the same as a case with nothing to report.
- **Declare the value as data and read it.**

```text
Disallowed: the workspace a page documents, resolved by matching the sentence it opens with.
  /lives at `([^`]+)`/i.exec(page)

Correct: the same mapping, declared in the manifest and read as data.
  workspace.docs
```

## Where a Second Copy Is Genuinely Required

Two consumers that cannot share a module (a tool that reads only YAML or JSON, a build-time
generator and a runtime bundle) still get one declaration and one generated artifact, and all three
of these conditions hold:

1. **The generated file carries a header naming its source.**
2. **A script regenerates the generated file.**
3. **CI fails when the two disagree.**

- **A copy nobody regenerates and nothing compares is disallowed, whatever the reason for it.**
