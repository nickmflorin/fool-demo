---
description:
  'A primitive is never wrapped in a container it does not own: the component renders the primitive
  at its root and the consumer supplies the layout, unless the container is the thing being built'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/container-coupling.md -->

# Container Coupling

Never couple a container or a layout element to a primitive. A component whose point is a button, an
input or a card renders that primitive **at its root**, and the consumer that places it supplies the
`div`, the alignment and the grid cell around it.

```tsx
// Disallowed: the button ships inside a layout it does not own. Every consumer inherits the
// right-alignment and the top margin, and the component can no longer be filed as a button.
export const SaveButton: FC<SaveButtonProps> = props => (
  <div className='mt-4 flex justify-end'>
    <Button {...props}>Save</Button>
  </div>
);

// Correct: the button in isolation, and the layout where the layout is decided.
export const SaveButton: FC<SaveButtonProps> = props => <Button {...props}>Save</Button>;

<div className='flex justify-end'>
  <SaveButton />
</div>;
```

A component rooted in a `div` is a composite under `docs/wiki/practices/ui/components/placement.md`,
not a button, and cannot sit in `buttons/`.

## When the Container Is the Component

- **A container becomes a component when the container is the specific thing being built**: an
  arrangement a caller fills, named for the arrangement and taking its contents as children.

```tsx
interface ActionRowProps {
  readonly children: ReactNode;
}

interface ActionRowButtonsProps {
  readonly onCancel: () => void;
  readonly onSave: () => void;
}

// Correct: the container is the component, it names the arrangement, and it holds what it is given.
export const ActionRow: FC<ActionRowProps> = ({ children }) => (
  <div className='flex justify-end gap-2'>{children}</div>
);

// Disallowed: the row renders its own buttons rather than holding what it is given, so the
// arrangement is coupled to two primitives and a caller with other actions cannot use it.
export const ActionRow: FC<ActionRowButtonsProps> = ({ onCancel, onSave }) => (
  <div className='flex justify-end gap-2'>
    <Button onClick={onCancel}>Cancel</Button>
    <Button onClick={onSave}>Save</Button>
  </div>
);
```

- **Ask what the component would lose if the container were deleted.** If what remains is still the
  component, the container was the consumer's to supply. If nothing remains, the container is the
  component.
- **A fragment, a `Tooltip`, a context provider and an overlay the component opens render nothing in
  place and are not containers**; `docs/wiki/practices/ui/components/placement.md` lists them.
- **A primitive already shipped inside a container is unwrapped when a change already edits it**,
  with the container moved to its call sites.
