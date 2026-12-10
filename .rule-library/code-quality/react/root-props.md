---
description:
  'Props interfaces extend the props of the element or component rendered at the root; restating
  props requires a stated reason'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/root-props.md -->

# Root Props

A component's props interface **extends** the props of whatever it renders at its root:
`ComponentProps<'input'>` for a DOM element, `ComponentProps<typeof Child>` for a component.
Extending is the default. Restating props by hand is permitted only with a stated reason.

```tsx
// Correct: the surface tracks React's own input type, so `aria-*`, `data-*`, `autoComplete`,
// `name`, `form` and `ref` all reach the root without this file being edited again.
export interface TranscriptSearchProps extends ComponentProps<'input'> {
  readonly onClear?: () => void;
}

// Disallowed by default: four props restated, so the fifth one a caller needs is missing, and
// adding it is a change to this file rather than a change at the call site.
export interface TranscriptSearchProps {
  readonly className?: string;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly value?: string;
}
```

- **In React 19, `ref` is an ordinary prop, so `ComponentProps<'button'>` already includes it and
  `ComponentPropsWithRef` and `forwardRef` add nothing.** Lint rejects `forwardRef`, per
  `docs/wiki/practices/code-quality/react/composition.md`.
- **The surface being exposed decides whether the interface extends or narrows, never convenience.**
  Extending is the full-surface setting of
  `docs/wiki/practices/code-quality/react/prop-funneling.md`, which governs the same discipline over
  a narrowed surface.
- **Extend where every prop of the root stays reachable.**
- **Use `Pick` or `Omit` where the narrowing is deliberate**:
  `extends Omit<ComponentProps<'p'>, 'children'>` where the component composes its own children,
  `extends Pick<ComponentProps<typeof Button>, 'variant'>` where exactly one prop is exposed.
  Neither form restates a prop, and the two combine.
- **An extended interface obliges the body to rest-spread onto the root in the funneling order**:
  the spread first, the component's own and derived props after it.

```tsx
export interface SessionCardProps
  extends SessionCardContentProps, Omit<ComponentProps<'div'>, 'title'> {
  /* ... */
}
```

## Stating the Reason

Two situations have no root to extend, and either is a sufficient reason:

- **Write no reason where the component has no single root, because it returns a fragment or several
  siblings.** The fragment in its body is the reason, so nothing is written.
- **Where the root is deliberately private, state the reason in JSDoc on the interface.** The
  element is expected to change and callers must not come to depend on it. The reason clears the
  `repository` radius (a why no code in the repository could supply) the props-interface leaf,
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/record-types.md`, holds a
  why to. Any other sentence about the code's own shape is narration, and the block goes with it.
- **Never restate props without a reason.** An unstated restatement is the defect this rule names; a
  restatement with a reason is a decision.

```tsx
// Correct: the restatement carries its reason in JSDoc.
/**
 * Defines the props of {@link ItemRosterPane}.
 *
 * Stated rather than extended from an element type, deliberately: the pane's root element is
 * expected to change, and callers must not come to depend on it.
 */
export interface ItemRosterPaneProps {
  readonly itemId: string;
}

// Disallowed: the interface restates props with no reason, so a reviewer cannot tell a decision
// from an author who did not know the convention.
export interface ItemRosterPaneProps {
  readonly itemId: string;
}
```
