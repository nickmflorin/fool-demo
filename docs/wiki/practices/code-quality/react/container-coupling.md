<!-- Rule-sync: f28cb5a88fe1 -->

# Container Coupling

This page argues why a primitive is never shipped inside a container it does not own, and how to
tell the container a consumer should supply from the container that is itself the component.

## Content

A component whose point is a button, an input or a card renders that primitive **at its root**. The
consumer that places it supplies the `div`, the alignment and the grid cell around it.

The coupling this page rules out is easy to write, because it starts as a convenience. The first
place a save button is used wants it right-aligned with some space above, so the alignment goes
inside the component and the call site stays one line:

```tsx
// Disallowed: the button ships inside a layout it does not own. Every consumer inherits the
// right-alignment and the top margin, and the component can no longer be filed as a button.
export const SaveButton: FC<SaveButtonProps> = props => (
  <div className='mt-4 flex justify-end'>
    <Button {...props}>Save</Button>
  </div>
);

<SaveButton />;

// Correct: the button in isolation, and the layout where the layout is decided.
export const SaveButton: FC<SaveButtonProps> = props => <Button {...props}>Save</Button>;

<div className='flex justify-end'>
  <SaveButton />
</div>;
```

The wrapped form fails twice. The second consumer wants the button left-aligned, or inline, or in a
toolbar, and has to undo a layout it cannot reach. It adds a prop to turn the wrapper off, or writes
a second save button, and either way the component now carries a decision that belonged to a page.
Where a component sits is knowledge the page has and the component does not.

The wrapped form also stops the component being what it is for. Its root is a `div`, so under
[Component Placement and Naming](../../ui/components/placement.md) it is a composite rather than a
button and cannot sit in `buttons/`. That conclusion is correct, and it is the signal rather than
the problem: a placement rule that refuses to call something a button is pointing out that the
component was never only a button. The fix is to unwrap the primitive, which makes the placement
question go away.

### What Belongs Here

This page decides whether a component may wrap its primitive in a container, and when a container is
a component of its own.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                      | It goes here instead                                               |
| --------------------------------------------- | ------------------------------------------------------------------ |
| Which folder a component or container sits in | [Component Placement and Naming](../../ui/components/placement.md) |
| Who owns spacing between siblings             | [Spacing](../../ui/styling/spacing.md)                             |
| How `className` reaches a component's root    | [The className Prop](./class-name.md)                              |

## When the Container Is the Component

A container becomes a component when the container is the specific thing being built: an arrangement
a caller fills, named for the arrangement and taking its contents as children.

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

The test is what the component would lose if the container were deleted. If what remains is still
the component (the button is still the button), the container was the consumer's to supply. If
nothing remains, the container is the component, and [Placement](../../ui/components/placement.md)
puts it in `layout/` under a name describing what it arranges.

A wrapper that renders nothing in place is not a container. A fragment, a `Tooltip`, a context
provider and an overlay the component opens are all transparent, and
[Component Placement and Naming](../../ui/components/placement.md) lists them: a button inside a
tooltip is still rendered at its root as far as this rule is concerned.

## Applying the Convention

This convention governs new components and components already being edited. A primitive already
shipped inside a container is unwrapped when a change already edits it, with the container moved to
its call sites, and none is swept for as a side effect of unrelated work. The convention does not
reach a test file: a `*.test.*` or `*.spec.*` file is outside it.
