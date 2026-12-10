<!-- Rule-sync: beb2e15b631d -->

# State That Resets Is Stored Relative to What Changed

State that must reset when something changes is stored relative to that thing, or its subtree is
keyed, and it is never reset by an effect watching the change.

## Content

Resetting state from an effect is the most common legitimate-looking misuse of an effect. A prop
changes, the state that belonged to its old value is now wrong, and an effect that watches the prop
and clears the state reads like exactly the synchronization an effect is for. It is not: the cause
is inside React, so the effect is a second copy of a decision React already made, running one commit
late. The component renders once with the new prop and the stale state, and again after the effect
clears it, and for that frame the two disagree on screen.

### What Belongs Here

This page sets how state that belongs to a changing value is stored, and how a subtree's worth of
state is reset.

### What Does Not

Two neighboring subjects have pages of their own:

- **When an effect is warranted at all**: [Effect Last Resort](./effect-last-resort.md)
- **Deriving a value from props or state during render**:
  [Derived Values](../re-renders/derived-values.md)

## Recording State Against the Value It Belongs To

The example dismisses a save error. The disallowed form holds a boolean and clears it when the error
changes; the correct form records which error was dismissed:

```tsx
interface UsernameErrorProps {
  /**
   * The error the last save of the username returned, or null where it returned none.
   */
  readonly usernameError: null | string;
}

// Disallowed: renders once with the stale dismissal, then again after the effect clears it, and
// the two values disagree for one frame.
const UsernameError: FC<UsernameErrorProps> = ({ usernameError }) => {
  const [isErrorDismissed, setIsErrorDismissed] = useState(false);
  useEffect(() => {
    setIsErrorDismissed(false);
  }, [usernameError]);
  const visibleError = usernameError !== null && !isErrorDismissed ? usernameError : null;
  return <DismissibleError error={visibleError} onDismiss={() => setIsErrorDismissed(true)} />;
};
```

```tsx
// Correct: the dismissal is recorded against the error it dismissed, so a new error is visible by
// construction and no effect is involved.
const UsernameError: FC<UsernameErrorProps> = ({ usernameError }) => {
  const [dismissedError, setDismissedError] = useState<null | string>(null);
  const visibleError = usernameError === dismissedError ? null : usernameError;
  return (
    <DismissibleError error={visibleError} onDismiss={() => setDismissedError(usernameError)} />
  );
};
```

The move that fixes the first form generalizes: state that must reset when something changes is
stored **relative to that thing** rather than reset by watching it. A new value finds no record that
matches it, so the state reads as reset in the same render that brought the value, and nothing has
to notice the change at all.

## Keying a Subtree to Reset It

Where the state to clear is a whole subtree's worth, recording each field against the value grows
into bookkeeping. Pass a `key` to the component holding the state instead: a new key is a new
component as far as React is concerned, so it unmounts the old one and mounts a fresh one with its
initial state, in the same render.

```tsx
interface ItemEditorPageProps {
  readonly itemId: string;
}

// Disallowed: every field is cleared from an effect, one commit after the item changed, and a field
// added later is easy to leave out of the list.
const ItemEditorPage: FC<ItemEditorPageProps> = ({ itemId }) => {
  const [draftName, setDraftName] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  useEffect(() => {
    setDraftName('');
    setDraftNotes('');
  }, [itemId]);
  /* ... */
};

// Correct: the editor is keyed by the item, so a different item mounts a fresh editor with its
// initial state.
const ItemEditorPage: FC<ItemEditorPageProps> = ({ itemId }) => (
  <ItemEditor itemId={itemId} key={itemId} />
);
```
