---
description:
  'Destructuring keeps a property under its own name, and renames it only where another binding of
  that name would collide'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/no-needless-destructure-rename']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.naming']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/destructuring/destructuring-renames.md -->

# Destructuring Renames

A destructuring pattern keeps each property under its own name and renames one only to resolve a
name collision.

- **The rule applies to a parameter as well as to a `const`.**
- **A collision is another binding of that name in the same scope, or one a nested scope would
  shadow where `no-shadow` is at `error`.**
- **A rename to something a reader might prefer is not a collision.**
- **A rename that keeps the names a consumer used before a refactor is not a collision.**
- **A prop takes a different name at the prop, as `state={available}`, and never through a local
  renamed to match it.**
- `larder/no-needless-destructure-rename` reports, at `error`, a rename with no binding of the
  property's name in reach: it accepts any binding of that name as a collision without judging it,
  and it exempts a `_`-prefixed value and a reserved-word key, so the rest of this rule stays with
  the writer and the review.
- A workspace with existing violations grandfathers the lint through `withGrandfatheredRules`.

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

```tsx
// Correct: the prop is named at the prop, and the local keeps the property's name.
const { available } = useItemsCatalog();
return <ItemsBand state={available} />;

// Disallowed: the local is renamed only to read the same as the prop it is passed to.
const { available: state } = useItemsCatalog();
return <ItemsBand state={state} />;
```

## Renames That Resolve a Collision

A rename stays where keeping the name would collide with another binding:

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

```typescript
// Correct: two hooks return `topics`, so the second one takes another name in the same scope.
const { topics } = useItemTopics();
const { topics: catalogTopics } = useCatalogTopics();

// Disallowed: only one hook returns `topics`, so the rename resolves nothing.
const { topics: catalogTopics } = useCatalogTopics();
```
