<!-- Rule-sync: 220e8d729a48 -->

# Conditional Rendering

Conditional rendering uses a ternary, never &&

## Content

With `&&`, a falsy left operand that is not a boolean renders **itself**. A `0` count renders the
literal `0` into the document, because React renders a number and skips only `false`, `null`,
`undefined` and `true`. A ternary states both branches, so the empty case is written down instead of
being whatever the left operand happens to be.

```tsx
interface ItemPanelProps {
  readonly larder: readonly Item[];
}

// Disallowed: when `larder.length` is 0, React renders the literal "0".
const ItemPanel: FC<ItemPanelProps> = ({ larder }) => (
  <section>{larder.length && <ItemList larder={larder} />}</section>
);

// Correct: the condition is a boolean, and the empty case is stated explicitly.
const ItemPanel: FC<ItemPanelProps> = ({ larder }) => (
  <section>{larder.length > 0 ? <ItemList larder={larder} /> : null}</section>
);
```

### What Belongs Here

This page sets how a component renders one branch of JSX conditionally. It does not reach a test
file: a `*.test.*` or `*.spec.*` file is outside it.

## What the Linter Catches

`@tooling/eslint`'s base React module, spread by each web workspace's own `eslint.config.mjs`,
enforces the mechanical subset at `error` with `react/jsx-no-leaked-render` and
`validStrategies: ['ternary']`. The rule covers the `&&` form this page rules out, and a passing
lint run is not evidence that every conditional render satisfies this page.
