---
description:
  'A side effect an event causes runs in the handler or callback that receives the event, never
  relayed through state to an effect'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  anticipates: ['<react-workspace>/**/*.<typescript>']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/effects/event-side-effects.md -->

# An Event's Side Effect Is Never Relayed Through State

A side effect an event causes (a toast, a telemetry call, a navigation, a request) runs in the
handler or the callback that receives the event.

- **Treat any event alike: a user action, a message a subscription delivers, a timer firing, or a
  transition a detector computes.**
- **Never set state in a handler so that an effect fires the side effect.** That builds a chain of
  event, state, render, effect and side effect, and the chain is never written, whether its halves
  sit in one component, in one hook or in several.
- **Never let an effect fire a side effect from state a handler set.** The effect in such a chain
  re-runs when an unrelated dependency changes while the state is still set, and fires the side
  effect again.
- **Offer a hook's event-source transitions as `onX` callbacks, so that no consumer watches a
  boolean for them.** The pattern is in
  `docs/wiki/practices/code-quality/react/custom-hooks/hook-event-callbacks.md`.
- **A query an interaction starts is not such a side effect, and no handler calls it.** Its data is
  read from the interaction's state through a keyed read, per
  `docs/wiki/practices/code-quality/react/performance/data-fetching-placement.md`.

```tsx
interface EnrollButtonProps {
  readonly itemId: string;
  readonly theme: Theme;
}

// Disallowed: the handler only sets a flag, and the effect re-runs when `theme` changes,
// re-sending an enrollment that already happened.
const EnrollButton: FC<EnrollButtonProps> = ({ itemId, theme }) => {
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (submitted) {
      enrollItem(itemId);
      showToast('Enrolled', theme);
    }
  }, [submitted, theme, itemId]);
  return (
    <button type='button' onClick={() => setSubmitted(true)}>
      Enroll
    </button>
  );
};

// Correct: the action runs in the handler, where it happens, and nothing re-runs it.
const EnrollButton: FC<EnrollButtonProps> = ({ itemId, theme }) => {
  const handleEnroll = () => {
    enrollItem(itemId);
    showToast('Enrolled', theme);
  };
  return (
    <button type='button' onClick={handleEnroll}>
      Enroll
    </button>
  );
};
```
