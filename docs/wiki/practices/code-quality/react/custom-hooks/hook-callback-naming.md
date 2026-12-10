<!-- Rule-sync: 6a1253bdf79e -->

# A Returned Callback Is Named for What It Does

A function a hook returns or a context publishes is named with a verb for what calling it does, and
never takes the `onX` form.

## Content

The `onX` form is a reading instruction. On a prop it says "this is invoked when the component's X
happens": the parent hands the child a function, and the child decides when to call it. That is why
a dialog takes `onOpenChange` and a list takes `onSelect`: the event is the child's, and the name
tells the parent which one it is subscribing to.

A hook's return value runs the other way. The hook hands the consumer a function, and the consumer
decides when to call it; the hook invokes nothing it returns. Named `onDismiss`, it tells a reader
the hook calls it when a dismissal happens, and the reader then looks for the event that triggers it
and finds none. Named `dismiss`, it says what calling it does, which is the only question a consumer
has.

### What Belongs Here

This page sets how a function a hook returns, or a context publishes, is named.

### What Does Not

Two neighboring subjects have pages of their own:

- **The callbacks a hook takes as parameters for the transitions of its event source**:
  [Hook Event Callbacks](./hook-event-callbacks.md)
- **The referential stability of a returned function**:
  [Hook Callback Stability](./hook-callback-stability.md)

## Where the Hook's Side Meets the Prop's Side

```tsx
// Disallowed: the consumer calls this to discard the draft; nothing calls it "on" a discard.
const { onDiscard } = useDraft(noteId);

// Correct: the hook returns the action, named for what calling it does.
const { discard } = useDraft(noteId);

// Correct: the dialog invokes this prop when its own discard happens, so the `on` form fits.
<DiscardDraftDialog onDiscard={discard} />;
```

The last line of the example is where the hook's side and the prop's side meet, and it reads
correctly in both directions: the consumer passes the hook's `discard` to the dialog's `onDiscard`,
and each name describes its own side. A function a context publishes follows the hook's side for the
same reason: the provider exposes a method, and the consumer calls it. A callback a hook takes as a
parameter runs the prop's way instead: the consumer hands it in and the hook calls it when its own X
happens, so it takes the `onX` form, as `onStall` does on the stall detector in
[Hook Event Callbacks](./hook-event-callbacks.md).
