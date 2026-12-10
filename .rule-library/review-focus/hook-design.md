---
description:
  'How the diff uses and designs React hooks: state, derived values, effects, refs, dependency
  arrays and custom hooks'
paths:
  - '<react-workspace>/**/*.<typescript>'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.react', 'architecture.state']
    severity:
      - when: ['**/*.ts', '**/*.mts', '**/*.cts', '**/*.tsx']
        min: 'fix'
        max: 'blocking'
    grounded-in:
      - 'docs/wiki/practices/code-quality/react/custom-hooks/hook-callback-stability.md'
      - 'docs/wiki/practices/code-quality/react/custom-hooks/hook-event-callbacks.md'
      - 'docs/wiki/practices/code-quality/react/re-renders/state-updaters.md'
      - 'docs/wiki/practices/code-quality/react/re-renders/non-primitive-defaults.md'
      - 'docs/wiki/practices/code-quality/react/re-renders/context-change-rates.md'
      - 'docs/wiki/practices/code-quality/react/re-renders/repeating-source-setters.md'
      - 'docs/wiki/practices/code-quality/react/re-renders/memoization-cost.md'
      - 'docs/wiki/practices/code-quality/react/re-renders/derived-values.md'
      - 'docs/wiki/practices/code-quality/react/re-renders/ref-held-samples.md'
      - 'docs/wiki/practices/code-quality/react/state-modeling.md'
      - 'docs/wiki/practices/code-quality/react/pending-state-members.md'
      - 'docs/wiki/practices/code-quality/react/effects/effect-last-resort.md'
      - 'docs/wiki/practices/code-quality/react/effects/effect-state-resets.md'
      - 'docs/wiki/practices/code-quality/react/effects/event-side-effects.md'
      - 'docs/wiki/practices/code-quality/react/effects/effect-subscription-teardown.md'
      - 'docs/wiki/practices/code-quality/guardrails/eslint.md'
---

# Hook Usage and Design

For every hook call and every custom hook the diff adds or changes, ask one question: **does this
hook hold, run and return only what React needs it to, so that a reader and every call site can rely
on it without knowing its insides?** Each value it holds is a fact rather than a consequence of one,
each effect synchronizes React with a system outside it, each ref holds what rendering never reads,
and each dependency and each function it returns is honest and stable. A hook call or a custom hook
that fails the question is a finding even where no row below lists the case, rated on what the
failure does to the user or to the next reader.

The parts below are the ones a reviewer works through, in order:

1. State that should have been derived
2. Effects, each added effect swept one at a time
3. Refs
4. Dependency arrays and closures, minus what the linter already reports
5. The design of a custom hook

## State That Should Have Been Derived

Every `useState` in the diff answers one question: **is this a fact, or a consequence of a fact?** A
consequence stored is a second copy that has to be kept in step with the first.

Where an effect syncs a `useState`, the effect sweep under "Effects" rules on it; where the value is
derived without one, this part does.

### The Shapes of Derived State

A `useState` takes one of six shapes when it holds a consequence of a fact:

- **Derived state synced by an effect.** The form, with its Disallowed and Correct pair, is
  `docs/wiki/practices/code-quality/react/re-renders/derived-values.md`.
- **State initialized from a prop.** `useState(props.value)` captures the prop at mount and then
  ignores it.
  - That is right for an editable draft seeded from a server value and wrong for a derivation.
  - The tell is whether anything later resets it when the prop changes.
- **Two setters called from one place.** `.rule-library/code-quality/react/state-modeling.md` names
  this as the signal that two values are one value.
- **Parallel `isLoading` / `error` / `data` primitives.** The rule's answer is a discriminated
  union.
- **A default standing in for "not yet received".** A `useState` seeded with a value a message can
  also carry, often beside a `received` flag set with it, merges two states into one.
  `.rule-library/code-quality/react/pending-state-members.md` gives the not-yet-received state a
  member of its own.
- **State that is set and never cleared.** A flag latched by one event, where something observable
  later ends the condition. `effects/effect-state-resets.md` gives the form: store the state
  relative to the thing that ends it, and derive whether it still holds.

The last shape, with its Disallowed and Correct pair:

```tsx
// Disallowed: nothing clears the flag, so the notice outlives an answer that proves it stale.
const [isQuotaExhausted, setIsQuotaExhausted] = useState(false);

// Correct: the refusal is recorded against the answer it followed, so a later answer ends it.
const [refusal, setRefusal] = useState<{ readonly afterAnswerId: null | string } | null>(null);
const isQuotaExhausted = refusal !== null && refusal.afterAnswerId === lastAnswerId;
```

### The State Table Is Built Before Any State Is Ruled On

The inventory is every `useState` and `useReducer` the diff adds, one row each, filled before a
finding is written:

```text
| State                        | Written by      | Cleared by | Kind | Verdict                  |
| ---------------------------- | --------------- | ---------- | ---- | ------------------------ |
| use-quota-notice.ts:20 flag  | A refusal frame | Nothing    | Fact | Store against the answer |
| ShareButton.tsx:48 isOpen    | Click, close    | The dialog | Fact | Correct                  |
```

`Nothing` in the `Cleared by` column is a finding unless the condition can never end. The rows whose
verdict is not `Correct` reach the review, and where every row is, the body's closing table carries
one row, `Derived state ✅`. A lens whose table was never built is recorded as not run.

### `useMemo` Is Not the Default Answer

Deriving during render is the default. `useMemo` earns its place only when the computation is
genuinely expensive, and `re-renders/memoization-cost.md` holds a cheap expression to inline. A
derivation goes one of three ways, and the middle one is the default:

| The derivation is…                               | Where it goes         |
| ------------------------------------------------ | --------------------- |
| Expensive, and its inputs change rarely          | `useMemo`             |
| Anything else computable from props or state     | Inline, during render |
| A fact nobody can compute (user input, a toggle) | `useState`, correctly |

### Rating a Derived-State Finding

A finding that state holds a value it could have computed is floored and capped at `fix`. Where the
copies **do** already disagree on some path, that is not this finding: it is a correctness finding
rated on what the disagreement produces.

### No Finding on State That Looks Derivable

State that looks derivable but is not: a value the user can override after it is computed, a
snapshot deliberately frozen at an instant, a draft seeded from a server value and then edited. The
giveaway is that something writes to it for a reason other than keeping it in step.

## Effects

Where the diff adds a `useEffect`, **enumerate them all and rule on each one explicitly** before
moving on. Never read effects as they come up: an effect that looks ordinary in isolation is the one
that should have been a derivation.

### Sweeping Each Added Effect

The inventory is one command, and it is not reading the diff:

```bash
git show <ref>:<file> | rg -n 'useEffect\(|set[A-Z][A-Za-z]*\(|setTimeout|setInterval|\}, \['
```

Judge each against `code-quality/react/effects/effect-last-resort.md`, which is already loaded. An
effect is a last resort: the only effect that stays synchronizes React with a system outside it (a
subscription, a timer, an imperative DOM or browser API, a third-party widget), returns its
teardown, and has no handler at the cause to move into. Its table, "Where Each Value or Action
Belongs", says where every other effect body goes.

- **Ask the structural question of every effect first**: would this effect exist if the producer and
  the consumer sat where the data lets them call each other directly? Where the answer is no, the
  finding is against the structure, not the effect.
  - It names the structural fix the rule lists: lift state to the common owner, move the consumer
    into the provider's tree, render through a portal slot, expose an `onX` callback from the event
    source, derive during render, or key a subtree.
  - Ruling the effect "legitimate" is not an answer to the question.
- **An effect that hands a value to a consumer after commit is never legitimate.** A notification of
  a value derived during render, to a consumer that cannot reach it during its own render, is the
  workaround the rule forbids, and the finding asks for the structural fix.
- **The reset row is the one that gets missed.** Its signature is a `setX(...)` inside an effect
  whose dependency array is the thing that triggered the reset: a render with the stale value, then
  a render after the effect clears it. The form is
  `code-quality/react/effects/effect-state-resets.md`.
- **The relay row is the one that spans files.** Its signature is an effect whose dependency is
  state that only a handler or a subscription callback writes, and whose body fires a side effect (a
  toast, a telemetry call, a navigation). Find the state's setter before ruling, even where it sits
  in another hook: the side effect belongs in that handler, per
  `code-quality/react/effects/event-side-effects.md`.
- **The edge row hides in the consumer.** Its signature is an effect that acts when a boolean turns
  true, where the boolean comes from a hook that owns an interval, a subscription or a socket. The
  finding asks that hook for an `onX` callback called where it computes the transition, per
  `code-quality/react/custom-hooks/hook-event-callbacks.md`.
- **Keep the working table for yourself, and build it every time.**

  ```text
  | usePlaybackRetry.ts:30, backoff setTimeout + player.load()        | Legitimate: outside React |
  | useFrameSampler.ts:12, setInterval sampling the video element     | Legitimate: subscribe/cleanup |
  | usePlaybackRetry.ts:52, setIsStalled(false) on streamResumed      | Reset: belongs in a derivation |
  | CartHeader.tsx:14, onCountChange(count) after commit             | Structure: lift or portal     |
  | use-order-toasts.ts:40, toast on a status a message handler sets | Relay: belongs in the handler |
  | OrderBadge.tsx:22, reportStall() when isStalled turns true       | Edge: the detector takes onStall |
  ```

- **Only the misplaced rows reach the review**: a structure, a reset, a relay or an edge. An effect
  that passes the structural question produces no comment and no paragraph. A pull request whose
  effects are all correct earns one row in the body's closing table, `Effect misuse sweep ✅`, and
  nothing else (`docs/wiki/practices/workflow/code-review.md` bans publishing the cleared rows).
- **Scope the finding to what is misplaced.** An effect that mixes a synchronization with a reset (a
  subscription beside a `setState`, a timer beside a cleared flag) keeps the synchronization and
  loses the reset.
  - A side effect an event causes (a toast, a telemetry call) has a handler to move into, which
    makes it a relay.
  - Say which in the comment.

### Two Questions for an Effect That Synchronizes With an Outside System

An effect that synchronizes with a system outside React, and that the structural question leaves
standing, is correct as written only when it passes both questions. Ask both of every such effect,
and record a failure in the working table like any other row.

#### Does the Effect Serve One External System?

An effect that synchronizes two systems re-runs both whenever either one's dependency changes, and
its cleanup tears down both. The finding asks for one effect per system, each listing only what it
reads.

```tsx
// Disallowed: a new heartbeat interval closes and reopens the transcript subscription.
useEffect(() => {
  const subscription = room.transcript.subscribe(appendLine);
  const heartbeat = setInterval(() => room.ping(), heartbeatMs);
  return () => {
    subscription.unsubscribe();
    clearInterval(heartbeat);
  };
}, [appendLine, heartbeatMs, room]);

// Correct: each system has its own effect, so each re-runs only on its own dependencies.
useEffect(() => {
  const subscription = room.transcript.subscribe(appendLine);
  return () => subscription.unsubscribe();
}, [appendLine, room]);

useEffect(() => {
  const heartbeat = setInterval(() => room.ping(), heartbeatMs);
  return () => clearInterval(heartbeat);
}, [heartbeatMs, room]);
```

#### Does the Effect Initialize Something Once per Page Load?

An effect with an empty dependency array that sets up something app-wide (an error reporter, a
client library, a global listener) runs again on every mount of its component, and twice on mount
under Strict Mode in development. The finding asks for one of two placements:

- **The client entry module**, `app/entry.client.tsx`, above the hydration call. An app with no
  entry module checked in runs React Router's default, and
  `yarn workspace <name> exec react-router reveal` writes it out.
- **A module-scope flag** the effect checks and sets, where the setup has to wait for a component.
  Effects never run on the server, so the flag holds once per page load in the browser, and it
  survives Strict Mode's second mount.

```tsx
// Disallowed: the reporter is initialized on every mount of the shell, and twice under Strict Mode.
// app/root.tsx
const AppShell: FC<AppShellProps> = ({ children }) => {
  useEffect(() => {
    errorReporter.init({ release: ReleaseId });
  }, []);
  return <>{children}</>;
};

// Correct: the reporter is initialized once, before the page hydrates.
// app/entry.client.tsx
errorReporter.init({ release: ReleaseId });

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
});
```

## Refs

Rendering never reads a ref. A value read during render has to be state, or the render is not a pure
function of its inputs, and under concurrent rendering that impurity is a tear rather than a stale
value.

### What to Check on a Ref

- **A `.current` read during render.** `react-hooks/refs` reports it at `error`, so what reaches
  review is the disabled one.
  - `code-quality/guardrails/eslint.md` allows a disable only for a genuine cross-module false
    positive, where a ref handed to another function is dereferenced later in an event handler or
    effect.
  - A directive there says **where** it is dereferenced, or it does not meet the bar.
- **A ref standing in for state.** The value is one the UI is supposed to reflect: if changing it
  should repaint anything, it is state, and a ref holding it leaves the screen disagreeing with the
  data.
- **A ref standing in for a derivation.** A ref caching something computable from props or state is
  the derived-state shape under "State That Should Have Been Derived": compute during render.
- **A DOM ref doing what CSS or React already does.** The ref measures to position something,
  toggles a class imperatively or focuses on mount without a reason.

### The Legitimate Cases for a Ref

Raise no finding on a legitimate case. A ref is the right tool for a value that changes often and
must **not** repaint: a mouse position written straight to `style.transform`, a timer id, a
latest-value box a subscription reads. Two rules carry these shapes:

- **Transient values kept out of state deliberately**:
  `.rule-library/code-quality/react/re-renders/ref-held-samples.md`
- **An event handler stored in a ref so an effect does not re-subscribe on every render**, in React
  18 code, or on React 19 where the reader is a callback handed to another hook or a child, or one
  published through context: `.rule-library/code-quality/react/effect-events.md`, section "React 18
  Code Reads the Latest Value Through a Ref". On React 19, an effect reading the handler in the same
  component or hook takes it through `useEffectEvent` instead, and a ref there is a finding.

Imperative DOM work React does not model is equally legitimate: focus management, `scrollIntoView`,
measuring for a virtualizer, handing a node to a non-React widget. The question is whether rendering
depends on the ref.

### Rating a Ref Finding

| The finding                                          | Rung       |
| ---------------------------------------------------- | ---------- |
| A render reads a ref that changes what the user sees | `blocking` |
| A ref standing in for state or a derivation          | `fix`      |

## Dependency Arrays and Closures

A reviewer under this part raises four defects and leaves one thing alone.

### Do Not Raise a Missing Dependency

`@eslint-react/exhaustive-deps` is enabled at `error` in the shared React configuration, so a
missing dependency is already a build failure, and a comment about it duplicates a check the author
will hit before merge (`code-review.md` makes the same call about formatting).

### Stale Closure Behind a Deliberately Empty Array

A `useCallback` or `useEffect` with `[]` that reads state or props inside, where the author
suppressed or satisfied the linter by not listing them, works from the render it closed over,
forever. The fix is almost never to add the dependency, which recreates the callback on every
change; it is the **updater form**, which
`docs/wiki/practices/code-quality/react/re-renders/state-updaters.md` owns, with its example.

Rate on what the stale value does. `blocking` where it produces wrong data the user acts on (a
submission built from a frozen form, a toggle that drops a selection); `fix` where it costs an
oddity nobody has hit yet.

### An Inline Function Handed to a Memoized Child

`memo()` compares props by identity, so an inline arrow passed to a memoized child fails the
comparison on every render. The finding is **specifically** that the receiving component is
memoized, never that a function is inline. Check the child is actually `memo()`-wrapped before
raising it. The neighbouring case, a non-primitive default parameter value, is
`.rule-library/code-quality/react/re-renders/non-primitive-defaults.md`.

### A Render a Producer Forces on Its Consumers

A consumer re-renders when the value it is handed changes identity, so check the two places a value
is published from, each its own rule:

- **A context value that mixes rates.** One memoized value holding a setting fixed for the session
  beside state that changes often re-renders every reader of the setting at the state's rate. The
  finding asks for separate contexts, per `code-quality/react/re-renders/context-change-rates.md`.
- **A setter fed by a repeating source.** A handler for a message that repeats (a heartbeat, a
  periodic status, a poll) that sets a new object each time renders the component once per message.
  The finding asks for an updater that returns the current value when the message changes nothing,
  per `code-quality/react/re-renders/repeating-source-setters.md`.

Rate on the rate: `fix` where the re-render repeats per message or per frame, and no finding where
the value changes only on a user's action.

### No Finding on Dependencies and Memoization

- A missing dependency. The linter owns it.
- An inline function passed to a component that is not memoized.
- `useMemo` or `useCallback` absent where the value is cheap (`re-renders/memoization-cost.md`).

## The Design of a Custom Hook

Every custom hook the diff adds or changes owes its callers two things, and both are checked here
before the hook's own body is read against the parts above.

### An Unstable Identity a Hook Owes Its Consumers

`custom-hooks/hook-callback-stability.md` makes this a guarantee: **every function a custom hook
returns is memoized**, because the hook cannot see which call sites put the callback in a dependency
array. Check two ways a present memo is defeated:

- **The dependency is the container rather than the stable member.** A fetcher object is new on
  every state change; its `submit` is not.
- **The hook returns a fresh object literal.** Stable members inside a new object are still a new
  value at every call site, so the container is memoized too, or the hook returns a tuple.

### A Transition the Hook Computes Is Offered as a Callback

A hook that owns an interval, a subscription or a socket and returns a boolean its consumers watch
in an effect of their own is the edge row of the effect sweep under "Effects". The finding asks the
hook for an `onX` callback called where it computes the transition, per
`code-quality/react/custom-hooks/hook-event-callbacks.md`.
