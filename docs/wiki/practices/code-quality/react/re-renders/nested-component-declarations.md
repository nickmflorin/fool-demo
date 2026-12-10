<!-- Rule-sync: 653e3bd1c957 -->

# Never Define a Component Inside a Component

A component is never declared inside another component: it is declared once, at module scope.

## Content

A component declared in another component's body is a new type on every render, so React unmounts
the old tree and mounts a new one, losing all state and DOM within it.

```tsx
interface ItemTableProps {
  readonly larder: readonly Item[];
}

interface ItemTableRowProps {
  readonly item: Item;
}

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

Declaring every component at module scope (in its own file where it is exported, beside its consumer
where it is module-local, per
[Component Files and Folders](../../code-organization/component-files.md)) forecloses the remount by
construction.

A function declared in a component's body that takes arguments and returns a node never remounts
anything, since React never sees it as a type, so this page does not reach it.
[Render Functions Are Components](../render-functions-are-components.md) rules it out wherever it is
declared, with or without `useCallback`, because a function called for its result loses everything
React does for a component.
