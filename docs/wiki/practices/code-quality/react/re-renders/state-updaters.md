<!-- Rule-sync: 635dee7c9465 -->

# Set State From Current State With an Updater

A next state that depends on the current state is set through the updater form.

## Content

When the next state depends on the current state, the setter takes an updater function. The
alternative, reading the state variable inside the callback, captures whichever render the callback
closed over, and that leaves two bad options: list the state as a dependency, recreating the
callback on every change and re-rendering everything it is passed to, or omit it and operate on a
stale value forever. The updater form dissolves the dilemma, because React hands it the current
value at call time; the callback keeps an empty dependency array and never goes stale.

```tsx
const [selected, setSelected] = useState<string[]>([]);

// Disallowed: the empty dependency array freezes `selected` at its initial value, so every toggle
// works from a stale list.
const toggleItem = useCallback((id: string) => {
  setSelected(
    selected.includes(id) ? selected.filter(memberId => memberId !== id) : [...selected, id],
  );
}, []);

// Correct: the updater receives the current value, and the callback never needs recreating.
const toggleItem = useCallback((id: string) => {
  setSelected(curr =>
    curr.includes(id) ? curr.filter(memberId => memberId !== id) : [...curr, id],
  );
}, []);
```
