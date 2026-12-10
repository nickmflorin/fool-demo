<!-- Rule-sync: 94d4261aadfa -->

# Destructuring Renames

This page sets that a destructuring pattern keeps each property under its own name, and renames one
only where another binding of that name would collide.

## Content

A renamed binding leaves the reader holding two names for one value: the property's, which every
other reader of that source knows, and the alias, which only this scope knows. A search for the
property then finds the pattern and misses every line that reads the value. The alias also tends to
outlive its reason, because it usually preserves an old name that a refactor should have dropped, so
the old vocabulary survives in a scope that has no other trace of it.

### What Belongs Here

This page decides the name a destructured property takes, in a `const` and in a parameter alike. A
collision is the one reason it accepts for a different name.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether a call's member is destructured at all**:
  [Destructuring Member Reads](./destructuring-member-reads.md)
- **Whether a value already bound is destructured at all**:
  [Variable Economy](../../variable-economy.md)

## A Destructured Property Keeps Its Name

A pattern that keeps the property's name adds no second name to learn, and the same holds for a
parameter, whose pattern reads the same way as a `const`'s:

```typescript
// Correct: both properties keep their names.
const { isEmpty, isSplit } = useItemsCatalog();

// Disallowed: `isCatalogEmpty` is a name the reader prefers, and nothing else holds `isEmpty`.
const { isEmpty: isCatalogEmpty, isSplit } = useItemsCatalog();
```

```typescript
// Correct: the parameter keeps the property's name.
const formatBand = ({ title }: Band): string => title.trim();

// Disallowed: the parameter renames the property, and nothing else holds `title`.
const formatBand = ({ title: heading }: Band): string => heading.trim();
```

## A Name Collision Is the One Reason to Rename

A collision makes the second name necessary, so it is worth the cost above. A collision is another
binding of that name in the same scope, or one a nested scope would shadow where `no-shadow` is at
`error`. The shared base configuration sets `no-shadow`, and `@typescript-eslint/no-shadow` in its
TypeScript layer, to `error`, so keeping the name there fails lint:

```typescript
// Correct: `.map(scope => ...)` in the same component compares against the outer value, so the
// callback's `scope` would shadow it.
const {
  filters: { scope: activeScope },
} = useCatalogSearch();
const options = scopes.map(scope => ({ scope, isActive: scope === activeScope }));

// Disallowed: no nested scope binds `scope`, so the rename resolves nothing.
const {
  filters: { scope: activeScope },
} = useCatalogSearch();
const isGlobal = activeScope === CatalogScope.Global;
```

Two sources returning one name is the same-scope case, and only the second binding needs another
name:

```typescript
// Correct: two hooks return `topics`, so the second one takes another name in the same scope.
const { topics } = useItemTopics();
const { topics: catalogTopics } = useCatalogTopics();

// Disallowed: only one hook returns `topics`, so the rename resolves nothing.
const { topics: catalogTopics } = useCatalogTopics();
```

## A Preference or an Old Name Is Not a Collision

A name a reader might prefer, or the name a consumer used before a refactor, resolves nothing, and
it costs the same two names. A prop that wants a different name takes it at the prop, where the two
names sit side by side and the local stays searchable:

```tsx
// Correct: the prop is named at the prop, and the local keeps the property's name.
const { available } = useItemsCatalog();
return <ItemsBand state={available} />;

// Disallowed: the local is renamed only to read the same as the prop it is passed to.
const { available: state } = useItemsCatalog();
return <ItemsBand state={state} />;
```

## Applying the Convention

The rule governs a pattern written now and one a change already edits, per
[Change Scope](../../../workflow/change-scope.md). `larder/no-needless-destructure-rename` reports a
rename with no binding of the property's name in reach, and it runs at `error`. Existing code
converts when a change edits it, so a workspace with violations grandfathers the lint through
`withGrandfatheredRules` rather than sweeping its backlog. The lint accepts any binding of that name
as a collision and exempts a `_`-prefixed value and a reserved-word key, so authorship and the
Claude review hold what it cannot judge.
