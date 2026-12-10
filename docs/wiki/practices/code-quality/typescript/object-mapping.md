<!-- Rule-sync: 0da6fec95c28 -->

# Object Mapping

<!-- illustrative-names: @larder/lib -->

This page sets how an object built from another object is written.

## Content

When an object literal is derived from another object (a persistence row mapped into a domain
record, a request payload assembled from a form, an element pushed into an array from an iteratee),
the properties that pass through unchanged are not restated one by one. Destructure out what is
excluded or repurposed, spread the rest, and write only what the mapping adds, overrides or
transforms.

What a reader needs from a mapping is the **difference** between its input and its output: which
fields are dropped, which are transformed, and which merely funnel through. A full restatement
buries that difference in noise, because it makes a reader compare two shapes field by field to
discover that nine of eleven properties are identical.

The maintenance argument is the stronger one. Every restated line is a line that has to be updated
by hand when the source shape changes, and the failure is silent in the worst direction: a field
added upstream is simply absent downstream, and nothing reports it. A spread picks the new field up
automatically, so the mapping stays correct by construction and only the deliberate exceptions need
editing.

### What Belongs Here

This page sets how a derived object literal is written: what passes through, how exclusions are made
visible, where transforms go, and when a full restatement is still right.

### What Does Not

Two neighboring subjects have pages of their own:

- **How the resulting type is declared**: [Types and Interfaces](./types-interfaces.md)
- **How a value read out of the source is safely indexed**: [Indexed Access](./indexed-access.md)

## A Derived Object Spreads What Passes Through

A persistence row mapped into a domain record destructures out the columns it repurposes, spreads
the rest, and writes its one derived field after the spread:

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

A spread carries **every** remaining property, and TypeScript's excess-property check does not apply
to spread members. A stray field rides through silently and compiles. So a field that must not reach
the output is removed visibly, at the destructuring:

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

A destructured name whose value is never read is not a lint violation:
`@typescript-eslint/no-unused-vars` exempts rest siblings by default, which is exactly what makes
destructure-to-exclude the right tool rather than a workaround.

## Transforms and Additions Come After the Spread

A field that changes shape stays in the literal, written **after** the spread so it wins, with the
spread still carrying everything else. The same applies when a field later needs a transformation:
keep the spread and add the override, rather than reverting to a full restatement.

```typescript
interface RoleImport {
  readonly company: string;
  readonly content: RoleContent;
  readonly createdById?: string;
  readonly title: string;
}

// Correct: the whole record funnels through except the fields this write sets, and each override
// sits after the spread, so it wins.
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

// Disallowed: the overrides precede the spread, so a record carrying its own `createdById`
// replaces the current user's, and the compiler stays silent because the key is optional.
public async createRole({ company, content, ...rest }: RoleImport): Promise<void> {
  await this.roles.create({
    companySlug: company,
    createdById: context.userId,
    excludedChannels: content.excludedChannels,
    isVisible: content.isVisible,
    updatedById: context.userId,
    ...rest,
  });
}
```

## Deliberate Subsets Say So

When a write is intentionally partial (only a few fields of the source may be written), express the
subset with a construct that carries that intent, rather than restating fields and leaving a reader
to guess whether the omissions are deliberate or an oversight. There is no `lodash` in this
repository, and none is needed: `@larder/lib/primitives` exports `pick`, typed
`pick(obj: T, keys: readonly K[]): Pick<T, K>`, so the result's shape follows from the key list and
no copy of the helper is written locally.

The reason the subset is deliberate goes on a declaration. The subset becomes a named function, and
its doc says why the other fields stay out of the write. A comment above an inline subset is not the
place for it: [Comments and Deferred Work](../style/commenting/comments.md) admits no comment in a
node file outside three exemptions, and this is not one of them. A doc on the function is also
surfaced at every call site, where a comment is read only by someone already at that line.

```typescript
import { pick } from '@larder/lib/primitives';

interface ProfileForm {
  readonly bio: string;
  readonly displayName: string;
  readonly email: string;
}

// Correct: the subset has a name, and the reason it leaves `email` out is a doc on it.
/**
 * Keeps the fields of a profile form that an item's own save may write.
 *
 * The sign-in provider owns the email address, and a copy written to the profile would drift from
 * the one the item signs in with, so the form shows it read-only and the save leaves it out.
 */
const toProfileUpdate = (form: ProfileForm): Pick<ProfileForm, 'bio' | 'displayName'> =>
  pick(form, ['bio', 'displayName']);

await this.larder.update(itemId, toProfileUpdate(form));

// Disallowed: the reason sits in a comment, which a node file does not admit, and no caller of the
// subset ever sees it.
// The sign-in provider owns the email address, so the save leaves it out.
await this.larder.update(itemId, pick(form, ['bio', 'displayName']));
```

## Recurring Exclusion Sets Get a Typed Helper

When the same keys are excluded across many mappings in a module (audit scalars, position columns,
foreign keys the machinery re-derives), repeating the list at every site is itself the redundancy
this rule exists to remove. Abstract the set into one helper, generic over its input, whose return
type is derived from the input with `Omit` so the result stays exact. Keys the helper drops apply to
whichever shapes carry them and are ignored on the rest; an `extra` parameter keeps the
site-specific, informative exclusions visible at the mapping.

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

A full property-by-property literal remains correct when nearly every field is transformed. There,
the mapping _is_ the content and a spread would hide it. The rule targets mappings where funneled
fields dominate: if fewer than half the properties pass through unchanged, write them out.

```typescript
interface SessionRow {
  readonly endsAt: string;
  readonly item: ItemRow;
  readonly startsAt: string;
  readonly title: string;
}

// Justified: every field changes on the way through, so the literal is the mapping itself.
const toSession = (row: SessionRow): Session => ({
  endsAt: DateTime.fromISO(row.endsAt),
  itemId: row.item.id,
  startsAt: DateTime.fromISO(row.startsAt),
  title: row.title.trim(),
});

// Disallowed: the spread carries only `title`, which the last line overrides, so it hides that
// every field is transformed.
const toSession = ({ endsAt, item, startsAt, ...session }: SessionRow): Session => ({
  ...session,
  endsAt: DateTime.fromISO(endsAt),
  itemId: item.id,
  startsAt: DateTime.fromISO(startsAt),
  title: session.title.trim(),
});
```

## Applying the Convention

The rule governs new mappings and deliberate restructures. Do not sweep the repository rewriting
existing literals as a side effect of unrelated work; when a mapping is already being added, moved
or rewritten, bring it into conformance as part of that change.
