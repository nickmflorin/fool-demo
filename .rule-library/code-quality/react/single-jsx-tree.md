---
description:
  'JSX is never assigned to a variable so two paths can render it; the conditional becomes a
  component that wraps or returns its children, keeping one nested tree'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/single-jsx-tree.md -->

# One Nested JSX Tree

A component's markup is one tree that reads top to bottom. Where a wrapper applies on one path and
not on another, the choice sits in a component of its own, and the markup is never built into a
variable that two branches render.

- **Never assign JSX to a variable so that more than one branch can render it.**
- **Move a conditional wrapper into a small component that takes `children` and the boolean that
  decides, and writes the decision as an early-return `if`, never a ternary tree.**
- **Render that component once, with the markup inside it, so the tree stays nested in one
  dimension.**
- **Look for such a component in the package before writing one**, per
  `docs/wiki/practices/code-quality/reuse-before-creating.md`, such as
  `ConditionallyAnimatePresence` in `@ui/base/components/animation`.

```tsx
// Disallowed: the markup is bound to a variable so two branches can place it, and the tree is
// read as a variable, a condition and a second tree.
const Content: FC<ContentProps> = ({ children, isAnimated }) => {
  const body = <div className='px-6 pb-6'>{children}</div>;
  return isAnimated ? <AnimatePresence initial={false}>{body}</AnimatePresence> : body;
};

// Correct: the conditional is a component, and the markup is written once inside it.
const Content: FC<ContentProps> = ({ children, isAnimated }) => (
  <ConditionallyAnimatePresence initial={false} isAnimated={isAnimated}>
    <div className='px-6 pb-6'>{children}</div>
  </ConditionallyAnimatePresence>
);

// The conditional, as a component of its own.
const ConditionallyAnimatePresence: FC<ConditionallyAnimatePresenceProps> = ({
  children,
  isAnimated = true,
  ...props
}) => {
  if (isAnimated) {
    return <AnimatePresence {...props}>{children}</AnimatePresence>;
  }
  return children;
};
```

## What Is Not This

- **A binding read once is fine**: JSX passed as a prop value or held in a `ReactNode` constant that
  one path renders is not the form this rule rules out.
- **A `renderX()` helper is its own defect**, per
  `docs/wiki/practices/code-quality/react/render-functions-are-components.md`.
