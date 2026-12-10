---
description: 'Conditional rendering uses a ternary, never &&'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/conditional-rendering.md -->

# Conditional Rendering Uses a Ternary, Never `&&`

With `&&`, a falsy left operand that is not a boolean renders **itself**: a `0` count renders the
literal `0` into the document.

- **Render a condition with a ternary, never with `&&`.** Make the condition a boolean, and state
  the empty case explicitly.

```tsx
// Disallowed: when `larder.length` is 0, React renders the literal "0".
const ItemPanel: FC<ItemPanelProps> = ({ larder }) => (
  <section>{larder.length && <ItemList larder={larder} />}</section>
);

// Correct: the condition is a boolean, and the empty case is stated explicitly.
const ItemPanel: FC<ItemPanelProps> = ({ larder }) => (
  <section>{larder.length > 0 ? <ItemList larder={larder} /> : null}</section>
);
```

## What the Linter Catches

- `@tooling/eslint`'s base React module, spread by each web workspace's own `eslint.config.mjs`,
  enforces the mechanical subset with `react/jsx-no-leaked-render` (`validStrategies: ['ternary']`)
  at `error`.
- A passing lint run is not evidence that every conditional render satisfies this rule.
