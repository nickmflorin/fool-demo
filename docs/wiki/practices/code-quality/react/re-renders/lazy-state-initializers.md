<!-- Rule-sync: b8c9af2d22ad -->

# Initialize Expensive State With a Function

An initial state that is expensive to compute is passed to `useState` as a function.

## Content

`useState` evaluates its argument on every render and uses the result only on the first, so an
expensive initializer written as a plain argument is recomputed and discarded on each subsequent
render. Passing a function instead makes React call it once. The distinction matters only when the
initializer does real work (parsing, building an index, reading storage); `useState(0)` and other
cheap literals gain nothing from the function form.

```tsx
// Disallowed: the draft is re-parsed on every render and the result discarded.
const [draft, setDraft] = useState(parseStoredDraft(itemId));

// Correct: parsed once, on the initial render only.
const [draft, setDraft] = useState(() => parseStoredDraft(itemId));
```
