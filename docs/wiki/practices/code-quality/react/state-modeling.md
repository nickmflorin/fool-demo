<!-- Rule-sync: 4d252c0a0cc3 -->

# State Modeling

This page sets how many pieces of state a component holds, and how they are typed so that an
impossible combination cannot be written.

## Content

A component holds one piece of state per fact, typed so that inconsistency is unrepresentable.
Several `useState` primitives describing one fact (updated together, read together, meaningless
apart) are one state value that has been declared as several.

The argument is not that fewer variables read better, though they usually do. It is that every extra
primitive multiplies the state space while the number of states the component can legitimately be in
stays the same, and the difference is a set of combinations the code must either handle or quietly
rely on never occurring. Both are costs, and the second is the expensive one, because it is a
convention living in each reader's head rather than in the type.

### What Belongs Here

This page sets how many state values a component holds, how a lifecycle is typed, and when separate
primitives are correct.

### What Does Not

Three neighboring subjects have pages of their own:

- **Whether a value belongs in state at all, which a derived value does not**:
  [Derived Values](./re-renders/derived-values.md) and
  [Effect State Resets](./effects/effect-state-resets.md)
- **Whether state belongs in the URL rather than in the component**:
  [URL-Resolvable State](../../ui/design/url-state.md)
- **What the component exposes to its callers**: [Composition](./composition.md)

## Two Setters Called Together Are One Value

The signal is two setters called together, and it is mechanical enough to look for. Where two writes
always accompany each other, the two values are one value:

```tsx
// Disallowed: two spellings of one fact, so the pair can represent "not failed, and here is the
// error".
const [scriptFetchErrorRaw, setScriptFetchErrorRaw] = useState<string | undefined>(undefined);
const [scriptFetchFailed, setScriptFetchFailed] = useState(false);

setScriptFetchFailed(true);
setScriptFetchErrorRaw(response.error);

// Correct: absence is the not-failed case, so no combination has to be kept in step.
const [scriptFailure, setScriptFailure] = useState<{ readonly error?: string } | null>(null);

setScriptFailure({ error: response.error });
```

A locale change that clears the flag without clearing the message is enough to produce an
inconsistent pair: after a failed fetch, the component holds "not failed, and here is the previous
error", a state the logic never intends.

Nothing goes wrong while every read gates on the flag before looking at the message. That is the
fragility, not a mitigation. Each reader enforces the invariant by remembering to check in the right
order, and the first read that inspects the message first is a defect no compiler, linter or test
will report. Collapsing the pair makes the ordering unnecessary instead of load-bearing.

## Model a Lifecycle as a Discriminated Union

Three parallel primitives for an in-flight flag, an error and the result are, by a distance, the
most common case of one value declared as several:

```tsx
// Disallowed: three primitives, eight notional combinations, four real ones. Nothing prevents
// `isUploading` and `error` from both being set, so each reader invents its own precedence.
const [isUploading, setIsUploading] = useState(false);
const [error, setError] = useState<Error | null>(null);
const [receipt, setReceipt] = useState<UploadReceipt | null>(null);

// Correct: one value, four states, and the payload is reachable only in the state that has it.
type UploadState =
  | { readonly status: 'idle' }
  | { readonly status: 'uploading' }
  | { readonly status: 'failed'; readonly error: Error }
  | { readonly status: 'done'; readonly receipt: UploadReceipt };

const [state, setState] = useState<UploadState>({ status: 'idle' });
```

The example is an upload because a lifecycle union models state the component's own interaction
produces. Data the route loads has no lifecycle in the component at all: the loader fetches it, and
the boundaries above the component own its loading and error states, per
[Loading, Presence and Emptiness](./loading-presence-emptiness.md).

The union buys three things the primitives cannot:

- **No illegal combination**: illegal combinations stop being expressible, so they need neither
  handling nor a comment promising they do not occur.
- **The payload inside its state**: the payload moves inside the state that owns it, so
  `state.receipt` does not exist on the uploading branch and a read outside the done case is a
  compile error rather than a `null` check.
- **An exhaustive render**: the render becomes an exhaustive dispatch over `status`, per
  [Exhaustiveness](../typescript/exhaustiveness.md), so a fifth state added later fails to compile
  at every site that has to handle it.

[Decomposition](./decomposition.md) already assumes this shape: its examples switch on
`state.status` and hand each branch to its own component, and they rely on this rule to do so.

State a source has not delivered yet is a member of its own, per
[Pending State Members](./pending-state-members.md).

## Independent Facts Stay Independent

The rule is about facts, not about variable count. Two values a reader can set without regard to
each other (a search term and a sort direction, a zoom level and a pan offset) are genuinely two
states, and merging them into one object buys nothing while turning every write into a spread.

The test is whether any combination of their values is meaningless. If every combination is a state
the component can legitimately be in, they are independent. If some combination is one the logic
never intends, they are one value wearing two names.

## Applying the Convention

This governs new state and deliberate restructures, and it does not reach a test file: a `*.test.*`
or `*.spec.*` file is outside it. Both React Router frontends carry parallel-primitive state that
predates it, and the largest cases write their setters in overlapping clusters.

Do not sweep that state as a side effect of unrelated work. When a component's state is already
being added to or rewritten, collapse the primitives that change as part of that change. Prefer
collapsing a cluster whole over collapsing half of it, since a partial merge leaves the same
synchronization problem with one fewer name attached to it.
