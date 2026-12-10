<!-- Rule-sync: d4f03d7882d4 -->

# Indexed Access

This page sets when indexing into an array is honest and what to write when it is not.

## Content

Every workspace extends `tooling/tsconfig/src/tsconfig.base.json`, which sets `strict: true`.
`strict` does **not** include `noUncheckedIndexedAccess`, and that flag is the one that types an
index access into an array or a string-index signature as `T | undefined`:

```typescript
const rows: Row[] = [];

// With `noUncheckedIndexedAccess`:  Row | undefined
// As currently configured:          Row
const first = rows[0];
```

Enabling the flag repository-wide is the correct long-term fix and is worth doing, but it is a large
migration, so the shared base leaves it off. A few workspaces turn it on for themselves, each in its
own `tsconfig.json`, and inside those the compiler does this rule's work. The page names no list of
them, because a list is a second copy of what the tsconfigs already say, and the copy here had
drifted by one before anyone noticed; the tsconfigs are read instead:

```bash
git grep -l noUncheckedIndexedAccess -- '*tsconfig*.json'
```

**Everywhere else, the compiler will not warn about a single out-of-bounds access.** The rules on
this page are what stand in for it, and because no tool applies them, they have to be applied while
the code is being written.

The rules on this page reduce to one framing: an index access is an **assertion**. `rows[0]` is a
claim that the collection has at least one element, made in a syntax that looks like a read. It is
exactly as unchecked as `as Row` and differs only in being invisible. So the question at every index
access is the question asked of any assertion: has something already established that the claim is
true, close enough that a reader can see it?

### What Belongs Here

This page sets which index accesses are justified, the forms that replace the ones that are not
(`at()`, `for...of`, `Partial<Record>` for a non-finite key), and how a value that may be absent is
typed so the absence check carries real information.

### What Does Not

Two neighboring subjects have pages of their own:

- **How the collection was built**: [Object Mapping](./object-mapping.md)
- **Coercion of a value whose whole shape is unknown**: [Type Coercion](./type-coercion.md)

## Where an Index Access Is Justified

Write an index access only where the index is guaranteed to exist by the structure of the code
around it, visibly:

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

A loop bounded by the length is the third case that qualifies, and it is the one to stop writing.
`for...of` iterates the elements without an index, so there is no index to reuse a line later on a
collection it does not bound, and `entries()` supplies one wherever the body needs the position.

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

The destructuring form is the one that escapes review, because it does not look like an index access
at all. It is one in pattern syntax: `itemId` and `sessionId` are `parts[0]` and `parts[1]`, typed
`string` whatever `key` held (outside the workspaces that opt into `noUncheckedIndexedAccess`, where
the same destructure comes back `string | undefined`), and a key with no separator hands the rest of
the function an `undefined` the types say cannot exist. For each of these, produce a value that is
explicitly `T | undefined` and handle the absence.

## Forms That Replace an Unchecked Index Access

Each form in this section puts the possible absence of an element into a type, so the compiler
requires the absent case to be handled rather than trusting the index. Four subsections cover them,
the last naming the one form that never replaces an access:

1. **Arrays: `at()`**: an access whose index is not already bounded returns `T | undefined`
2. **Records: `Partial<Record>` for Every Non-Finite Key**: every access to a record whose keys the
   compiler cannot enumerate is `V | undefined`
3. **Encode Non-Emptiness in the Type**: a function that needs an element says so in its signature
4. **Never a Non-Null Assertion**: `!` dismisses the absent case instead of handling it

### Arrays: `at()`

`Array.prototype.at` returns `T | undefined` regardless of the compiler flags, which is exactly the
type the access deserves, and it takes a negative index, which retires the `length - 1` arithmetic.
Prefer it for any access whose index is not already bounded:

```typescript
const first = parts.at(0);
const last = parts.at(-1);
if (first === undefined || last === undefined) {
  return null;
}
return `${first}/${last}`;
```

Destructuring has no `at()` form. Destructure an array only where its type is a tuple, which is what
makes each position a guarantee rather than a hope; a `split` result is taken position by position
through `at()`, or validated into a tuple first.

### Records: `Partial<Record>` for Every Non-Finite Key

`Map.prototype.get` returns `V | undefined` and needs nothing extra. A `Record` whose key type is
not a finite union (`Record<string, V>`, `Record<number, V>`, ``Record<`${string}-id`, V>``) lies at
every access: `byId['some-id']` is typed `V` however many keys the object actually holds. Such a
record is always declared `Partial<Record<K, V>>`, wherever it is declared (a parameter, a return
type, a field, a local), so that every access is `V | undefined` and the absent case is handled
where it arises.

```typescript
// Correct: `byId[id]` is `Item | undefined`, and the signature says what a miss returns.
const selectItem = (byId: Partial<Record<string, Item>>, id: string): Item | null =>
  byId[id] ?? null;

// Disallowed: `byId[id]` is typed `Item`, and the first id that is not there is a crash somewhere
// downstream of this line.
const selectItem = (byId: Record<string, Item>, id: string): Item => byId[id];
```

The finite case is the opposite rule, and the two must not be confused. A `Record` keyed by a
literal union, an enum or a discriminant is declared **without** `Partial`, because there every key
is required and a missing one is a compile error. [Exhaustiveness](./exhaustiveness.md) makes that
argument, and a `Partial<Record<FiniteUnion, V>>` is the defect it names. The dividing line is
whether the compiler can enumerate the keys: it can for `'sm' | 'md' | 'lg'`, it cannot for
`string`, and `Partial` is what tells it so.

Where the record is declared outside the code being written (a value that arrives already typed
`Record<string, V>` from a library), annotate the receiving binding with
`(typeof record)[string] | undefined`, the widening form _Widening Through the Reference Type_
describes.

### Encode Non-Emptiness in the Type

When a function requires a non-empty collection, say so in the signature rather than indexing on
faith. A tuple-rest type is the simplest form and needs no helper:

```typescript
const summarize = (rows: readonly [Row, ...Row[]]): string => rows[0].label;
```

The caller is then responsible for narrowing, which is where the check belongs.

### Never a Non-Null Assertion

`rows[0]!` is no way out: [Type Coercion](./type-coercion.md) bans the non-null assertion, and it is
strictly worse than the bare `rows[0]`, because it advertises that the author considered the absence
case and dismissed it.

```typescript
/* Disallowed: lint reports "Forbidden non-null assertion." The assertion records that an empty
   `rows` was considered, and handles it nowhere. */
const label = rows[0]!.label;
```

## Widening Through the Reference Type

A truthiness check on an index access reads as a guard but is not one. Because the access is not
widened with `undefined`, `rows[0]` has the element type exactly, so the condition is checking a
value the type says is always present: the check is dead as far as the compiler is concerned, and
the narrowing it appears to perform does not happen:

```typescript
const rows: Row[] = getRows();

/* Error: "Unnecessary conditional, value is always truthy." `rows[0]` is typed `Row`, an object
   type, and every object is truthy. The condition looks like a guard and buys nothing. */
if (rows[0]) {
  return rows[0].id;
}
```

`@typescript-eslint/no-unnecessary-condition` is the rule that reports this, and it is enabled:
`@tooling/eslint` carries it at `error`, and the per-workspace lint runs type-aware. What the report
cannot say is which fix is right, and the tempting one (deleting the condition) trades a lint
complaint for a runtime crash.

Deleting the condition is the wrong fix: the guard is genuinely necessary, and its uselessness is a
gap in the type rather than in the logic. Fix the type: give the value one that includes
`undefined`, derived from the collection being indexed. The condition then carries real information.

```typescript
const first: (typeof rows)[number] | undefined = rows[0];
if (first) {
  return first.id;
}
```

For a record, index the reference type by its key type the same way:

```typescript
const options: (typeof ConfigByKey)[string] | undefined = ConfigByKey[key];
```

### Always Derive, Never Restate

The element type is obtained from the collection with `(typeof collection)[number]`, never written
out by name:

```typescript
// Correct: the annotation follows `rows` automatically.
const first: (typeof rows)[number] | undefined = rows[0];

// Disallowed: `Row` is a second place that has to be kept in step with `rows`, and it is not
// available at all when `rows` is generic, mapped, or the result of an inline expression.
const first: Row | undefined = rows[0];
```

Restating the type is how the annotation drifts. When the collection's element type changes, the
derived form updates with it, while the restated form either breaks in a confusing place or (worse)
stays assignable and quietly describes the wrong thing. This is the same principle as deriving a
union from its array rather than declaring both: the reference is the source of truth, and every
type expressed about it is computed from it.

## Common Unchecked Sources

Each expression in this table returns a value whose size or presence nothing at the access site
establishes, so an unchecked index on one of them is the first place to look:

| Expression             | Actual risk                                                               |
| ---------------------- | ------------------------------------------------------------------------- |
| `value.split(sep)[1]`  | Yields `undefined` whenever the separator is absent.                      |
| `regex.exec(value)[1]` | `exec` returns `null`; capture groups are `string \| undefined`.          |
| `array.filter(fn)[0]`  | Empty whenever nothing matches: use `find`, which returns `\| undefined`. |
| `Object.keys(obj)[0]`  | Empty for an empty object.                                                |
| `(await query())[0]`   | Empty whenever the query matches no rows.                                 |
| `JSON.parse(raw)[0]`   | Unvalidated shape entirely: narrow with a guard or a schema first.        |

`array.find(fn)` is the direct replacement for `array.filter(fn)[0]`: it returns `T | undefined`
natively and needs no widening at all.

## Applying the Convention

The rule governs new code and deliberate restructures. Parts of this repository index without a
check and must not be swept as a side effect of unrelated work. When an index access is already
being added, moved or rewritten, bring it into conformance as part of that change.
