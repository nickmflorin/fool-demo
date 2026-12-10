---
description: 'Do not restate pass-through properties when deriving an object from another'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.economy', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/object-mapping.md -->

# Object Mapping

<!-- illustrative-names: @larder/lib -->

When an object literal is derived from another object, do not restate the properties that pass
through unchanged. Destructure out what is excluded or repurposed, spread the rest, and write only
what the mapping adds, overrides or transforms.

```typescript
// Correct: the excluded fields are visible, everything else visibly funnels through, and the one
// derived field sits after the spread.
const toCompany = ({ createdAt, id, updatedAt, ...company }: CompanyRow): Company => ({
  ...company,
  meta: { createdAt, id, updatedAt },
  slug: company.slug ?? slugify(company.name),
});

// Disallowed: nine of eleven properties funnel through unchanged, but the reader has to compare
// both shapes field by field to discover that, and a new column is silently dropped.
const toCompany = (row: CompanyRow): Company => ({
  city: row.city,
  description: row.description,
  logoFileName: row.logoFileName,
  logoImageUrl: row.logoImageUrl,
  meta: { createdAt: row.createdAt, id: row.id, updatedAt: row.updatedAt },
  name: row.name,
  shortName: row.shortName,
  slug: row.slug ?? slugify(row.name),
  state: row.state,
  websiteUrl: row.websiteUrl,
});
```

## Exclusions Are Explicit, Because Spread Is Not Checked

A spread carries every remaining property, and the excess-property check does not apply to spread
members, so a field that must not reach the output is named in the destructuring. An unread
destructured name is not a lint violation: `@typescript-eslint/no-unused-vars` exempts rest siblings
by default.

- **Name in the destructuring every field that must not reach the output, because the
  excess-property check does not apply to spread members.**

```typescript
// Correct: `createdAt`/`id`/`updatedAt` are repurposed into `meta`, and `order`, `profileId`,
// `createdById` and `updatedById` are named so they cannot reach the canonical record.
contacts.map(
  ({ createdAt, createdById, id, order, profileId, updatedAt, updatedById, ...contact }) => ({
    ...contact,
    meta: { createdAt, id, updatedAt },
  }),
);

// Disallowed: `...contact` still carries `order`, `profileId`, `createdById` and `updatedById`
// into the result. It compiles, and the stray keys surface later as phantom diffs or rejected
// write payloads.
contacts.map(({ createdAt, id, updatedAt, ...contact }) => ({
  ...contact,
  meta: { createdAt, id, updatedAt },
}));
```

## Transforms and Additions Come After the Spread

A field that changes shape stays in the literal, written after the spread so it wins. A field that
later needs a transformation keeps the spread and gains an override, never a full restatement.

- **Write a field that changes shape in the literal, after the spread so it wins.**
- **Keep the spread and add an override for a field that later needs a transformation, never a full
  restatement.**

```typescript
public async createRole({ company, content, ...rest }: RoleImport): Promise<void> {
  await this.roles.create({
    ...rest,
    companySlug: company,
    createdById: context.userId,
    excludedChannels: content.excludedChannels,
    isVisible: content.isVisible,
    updatedById: context.userId,
  });
}
```

## Deliberate Subsets and Recurring Exclusions

A write that is intentionally partial says so with a construct that carries the intent:

- **Take the subset with `pick` from `@larder/lib/primitives`, never a local copy of it.**
- **Put the subset in a named function whose doc says why it is deliberate.**
- **Never put a comment above an inline subset, because a node file allows no comment outside its
  three exemptions.**

Keys excluded across many mappings in a module (audit scalars, position columns, foreign keys the
machinery re-derives) go into one helper, generic over its input, whose return type is derived with
`Omit` so the result stays exact. An `extra` parameter keeps the site-specific exclusions visible at
the mapping.

- **Put keys excluded across many mappings in a module into one helper, generic over its input,
  whose return type is derived with `Omit` so the result stays exact.**
- **Give the helper an `extra` parameter that keeps the site-specific exclusions visible at the
  mapping.**

```typescript
export const omitBookkeeping = <T extends object, K extends keyof T = never>(
  value: T,
  extra: readonly K[] = [],
): Omit<T, K | BookkeepingKey> => {
  /* ... */
};

// A call site excludes only what it transforms; the bookkeeping keys go without saying.
await this.roles.create({
  ...omitBookkeeping(record, ['company', 'content']),
  companySlug: record.company,
});
```

## When Restatement Is Right

A full property-by-property literal is correct when nearly every field is transformed: if fewer than
half the properties pass through unchanged, write them out.

- **Write a full property-by-property literal where fewer than half the properties pass through
  unchanged.**

The rule governs new mappings and deliberate restructures. An existing literal converts when a
change already adds, moves or rewrites it, never in a sweep.

- **Convert an existing literal only when a change already adds, moves or rewrites it, never in a
  sweep.**
