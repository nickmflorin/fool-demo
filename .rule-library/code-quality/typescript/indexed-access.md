---
description: 'Index access is an unchecked assertion; derive the element type instead'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by:
      - 'eslint:@typescript-eslint/no-non-null-assertion'
      - 'eslint:@typescript-eslint/no-unnecessary-condition'
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/indexed-access.md -->

# Indexed Access

Every workspace extends `tooling/tsconfig/src/tsconfig.base.json`, which sets `strict: true`.
`strict` does **not** include `noUncheckedIndexedAccess`, so an index access into an array or a
string-index signature is typed `T`, not `T | undefined`:

```typescript
const rows: Row[] = [];

// With `noUncheckedIndexedAccess`:  Row | undefined
// As currently configured:          Row
const first = rows[0];
```

A few workspaces turn it on for themselves, each in its own `tsconfig.json`, and inside those the
compiler does this rule's work; `git grep -l noUncheckedIndexedAccess -- '*tsconfig*.json'` lists
them. Everywhere else an index access is an unchecked assertion that the index is in bounds, as
unsafe as `as Row` and less visible. Write one **only** where the index is guaranteed to exist by
the structure of the code around it, visibly:

```typescript
// Justified: a literal with known contents.
const Defaults = ['sm', 'md', 'lg'] as const;
const smallest = Defaults[0];

// Justified: the length was just checked.
if (rows.length > 0) {
  return rows[0].id;
}

// Disallowed: nothing nearby establishes that `rows` holds an element.
return rows[0].id;
```

A loop bounded by the length is the third case that qualifies, and it is the one to stop writing:
`for...of` iterates without an index, and `entries()` supplies one where the body needs the
position.

```typescript
// Preferred: no index, so nothing to get wrong.
for (const row of rows) {
  process(row);
}

// Preferred where the position is needed: the index arrives with the element it belongs to.
for (const [position, row] of rows.entries()) {
  process(row, position);
}

// Justified, and legacy: bounded by the length, and one edit away from indexing something else.
for (let index = 0; index < rows.length; index++) {
  process(rows[index]);
}

// Disallowed: the index bounded by `rows` is reused on `labels`, whose length nothing checks.
for (let index = 0; index < rows.length; index++) {
  process(rows[index], labels[index]);
}
```

An access is **not** justified when the collection comes from a query, a parse, a `filter`, a
`split`, a regular expression, or any other source whose size is not established at the access site,
and the forms it takes are more varied than `rows[0]`:

```typescript
// Disallowed: each is a claim about the collection's size that nothing nearby establishes, made in
// a syntax that types the result as present.
const scheme = parts[0];
const last = parts[parts.length - 1];
const [itemId, sessionId] = key.split(':');
```

The destructuring form is an index access in pattern syntax: `itemId` and `sessionId` are `parts[0]`
and `parts[1]`, typed `string` in any workspace that does not opt into `noUncheckedIndexedAccess`.
For each of these, produce a value that is explicitly `T | undefined` and handle the absence.

## Preferred Forms

`Array.prototype.at` returns `T | undefined` regardless of compiler flags, and it takes a negative
index, which retires the `length - 1` arithmetic. Prefer it for any access whose index is not
already bounded:

- **Prefer `Array.prototype.at` for any access whose index is not already bounded.**

```typescript
const first = parts.at(0);
const last = parts.at(-1);
if (first === undefined || last === undefined) {
  return null;
}
return `${first}/${last}`;
```

Destructuring has no `at()` form. Destructure an array only where its type is a tuple, which is what
makes each position a guarantee; a `split` result is taken position by position through `at()`, or
validated into a tuple first.

- **Destructure an array only where its type is a tuple.**
- **Take a `split` result position by position through `at()`, or validate it into a tuple first.**

`array.find(fn)` replaces `array.filter(fn)[0]` directly: it returns `T | undefined` natively and
needs no widening.

- **Use `array.find(fn)` in place of `array.filter(fn)[0]`.**

### Records: `Partial<Record>` for Every Non-Finite Key

`Map.prototype.get` returns `V | undefined` and needs nothing extra. A `Record` whose key type is
not a finite union (`Record<string, V>`, `Record<number, V>`, ``Record<`${string}-id`, V>``) lies at
every access: `byId['some-id']` is typed `V` however many keys the object holds. Such a record is
always declared `Partial<Record<K, V>>`, wherever it is declared (a parameter, a return type, a
field, a local), so that every access is `V | undefined` and the absent case is handled where it
arises.

- **Declare a `Record` whose key type is not a finite union as `Partial<Record<K, V>>`, wherever it
  is declared (a parameter, a return type, a field, a local).**

```typescript
// Correct: `byId[id]` is `Item | undefined`, and the signature says what a miss returns.
const selectItem = (byId: Partial<Record<string, Item>>, id: string): Item | null =>
  byId[id] ?? null;

// Disallowed: `byId[id]` is typed `Item`, and the first id that is not there is a crash somewhere
// downstream of this line.
const selectItem = (byId: Record<string, Item>, id: string): Item => byId[id];
```

A `Record` keyed by a literal union, an enum or a discriminant is the opposite case: it is declared
**without** `Partial`, and a `Partial<Record<FiniteUnion, V>>` is the defect
`docs/wiki/practices/code-quality/typescript/exhaustiveness.md` names. The dividing line is whether
the compiler can enumerate the keys.

- **Declare a `Record` keyed by a literal union, an enum or a discriminant without `Partial`.**

Where the record is not yours to declare (a value that arrives already typed `Record<string, V>`
from a library), annotate the receiving binding with `(typeof record)[string] | undefined`, the
widening form under _Widen Through the Reference Type_.

- **Annotate the receiving binding of a record that is not yours to declare with
  `(typeof record)[string] | undefined`.**

When a function requires a non-empty collection, say so in the signature rather than indexing on
faith, and let the caller narrow:

- **Where a function requires a non-empty collection, say so in the signature and let the caller
  narrow.**

```typescript
const summarize = (rows: readonly [Row, ...Row[]]): string => rows[0].label;
```

`rows[0]!` is no way out: `docs/wiki/practices/code-quality/typescript/type-coercion.md` bans the
non-null assertion.

## Widen Through the Reference Type

A truthiness check on an index access is not a guard: the access has the element type exactly, so
the condition tests a value the type says is always present.

```typescript
const rows: Row[] = getRows();

// `rows[0]` is typed `Row`, an object type, and every object is truthy. The check buys nothing.
if (rows[0]) {
  return rows[0].id;
}
```

`@typescript-eslint/no-unnecessary-condition` reports this at `error` in `@tooling/eslint`,
type-aware in every workspace's lint. Do not delete the condition: the gap is in the type. Give the
value a type that includes `undefined`, **derived** from the collection being indexed, never
restated:

- **Never delete a truthiness check on an index access, because the gap is in the type.**
- **Give the value a type that includes `undefined`, derived from the collection being indexed and
  never restated.**

```typescript
// Correct: the annotation follows `rows` automatically.
const first: (typeof rows)[number] | undefined = rows[0];
if (first) {
  return first.id;
}

// Disallowed: `Row` is a second place that has to be kept in step with `rows`, and it is not
// available at all when `rows` is generic, mapped, or the result of an inline expression.
const first: Row | undefined = rows[0];

// Correct: for a record, index the reference type by its key type the same way.
const options: (typeof ConfigByKey)[string] | undefined = ConfigByKey[key];
```

## Common Unchecked Sources

- **Never index the result of `split`, `exec`, `filter`, `Object.keys`, an awaited query or
  `JSON.parse` without handling the absent case.**

| Expression             | Actual risk                                                               |
| ---------------------- | ------------------------------------------------------------------------- |
| `value.split(sep)[1]`  | Yields `undefined` whenever the separator is absent.                      |
| `regex.exec(value)[1]` | `exec` returns `null`; capture groups are `string \| undefined`.          |
| `array.filter(fn)[0]`  | Empty whenever nothing matches: use `find`, which returns `\| undefined`. |
| `Object.keys(obj)[0]`  | Empty for an empty object.                                                |
| `(await query())[0]`   | Empty whenever the query matches no rows.                                 |
| `JSON.parse(raw)[0]`   | Shape entirely unverified: narrow with a guard or a schema first.         |
