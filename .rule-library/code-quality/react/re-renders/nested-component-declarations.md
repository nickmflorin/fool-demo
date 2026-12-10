---
description:
  'A component is never declared inside another component, and every component is declared at module
  scope'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['performance.render', 'correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/nested-component-declarations.md -->

# Never Define a Component Inside a Component

- **Never declare a component inside another component's body: it is a new type on every render, so
  React unmounts the old tree and mounts a new one, destroying all state and DOM within it.**

```tsx
// Disallowed: `ItemTableRow` is declared inside `ItemTable`, so it is a different component
// every render, each row remounts, and any focus or input state inside it is destroyed.
const ItemTable: FC<ItemTableProps> = ({ larder }) => {
  const ItemTableRow: FC<ItemTableRowProps> = ({ item }) => (
    <tr>
      <td>{item.name}</td>
    </tr>
  );

  return (
    <tbody>
      {larder.map(item => (
        <ItemTableRow key={item.id} item={item} />
      ))}
    </tbody>
  );
};

// Correct: the row is declared once, at module scope, and the table renders it, so every render
// meets the same type and each row stays mounted.
const ItemTableRow: FC<ItemTableRowProps> = ({ item }) => (
  <tr>
    <td>{item.name}</td>
  </tr>
);

const ItemTable: FC<ItemTableProps> = ({ larder }) => (
  <tbody>
    {larder.map(item => (
      <ItemTableRow key={item.id} item={item} />
    ))}
  </tbody>
);
```

- **A function declared in a component's body that takes arguments and returns a node is a render
  function, not a component declaration**, and
  `.rule-library/code-quality/react/render-functions-are-components.md` forbids it at every scope,
  with or without `useCallback`.

- **Declare every component at module scope, in its own file where it is exported and beside its
  consumer where it is module-local, per
  `docs/wiki/practices/code-quality/code-organization/component-files.md`.**
