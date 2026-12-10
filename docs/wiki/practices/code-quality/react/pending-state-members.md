<!-- Rule-sync: e4fc25417f6c -->

# Pending State Members

State a source has not delivered yet is a union member of its own, never a default value of a
received member

## Content

State filled from a message or a source has a moment before the first delivery, and that moment is a
state the component is in. Seeding the value with a default instead (the mode a component assumes,
an empty reason) hides it, and where a message can also carry that default, "nothing has arrived"
and "the default arrived" become the same value. The usual repair is a third primitive, a received
flag set beside the other two, which is the parallel-primitive defect
[State Modeling](./state-modeling.md) exists to prevent.

The union gives the moment a member, and closes that member to the fields it does not have with
`?: never`, per [Discriminated Unions](../typescript/discriminated-unions.md). A reader then narrows
on the discriminant once, and the payload exists only on the member that received it:

```tsx
// Disallowed: the default mode is also a mode a message can carry, so a third primitive has to
// record whether any message has arrived, and the three are set together.
const [mode, setMode] = useState<Mode>('standard');
const [reason, setReason] = useState<null | string>(null);
const [isModeReceived, setIsModeReceived] = useState(false);

// Correct: one value, and the state before the first message is a member of its own.
type ModeState =
  | { readonly status: 'pending'; readonly mode?: never; readonly reason?: never }
  | { readonly status: 'received'; readonly mode: Mode; readonly reason: null | string };

const [modeState, setModeState] = useState<ModeState>({ status: 'pending' });
```

### What Belongs Here

This page sets how state that a source has not delivered yet is typed. It does not reach a test
file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

One neighboring subject has a page of its own:

- **How many state values a component holds and how a lifecycle is typed**:
  [State Modeling](./state-modeling.md)
