<!-- Rule-sync: ff3fb9fad418 -->

# Setter Callbacks

A callback whose only job is one state-setter call is written inline at its single site, never named
and passed as a prop

## Content

A callback whose body is one state-setter call carries no logic of its own, so naming it adds a
declaration without adding meaning. The name restates the call it holds, and a reader who meets
`onOpen={openPanel}` opens `openPanel` to learn that it sets a flag. Written at the site, the same
call reads in place: `onOpen={() => setIsOpen(true)}` says what the prop does and needs no lookup.

```tsx
const [isOpen, setIsOpen] = useState(false);

// Disallowed: the name restates the one call it holds, and a reader opens it to learn that.
const openPanel = (): void => setIsOpen(true);
<Panel onOpen={openPanel} />;

// Correct: the call sits at the site that needs it.
<Panel onOpen={() => setIsOpen(true)} />;
```

## When the Setter Is the Prop

A setter already has the shape of a callback. Where the receiving prop passes the same arguments the
setter takes, the setter is passed as it is, and no arrow wraps it.

```tsx
// Disallowed: the arrow only forwards the argument the setter already takes.
<Panel onToggle={next => setIsOpen(next)} />;

// Correct: `onToggle` takes the boolean the setter takes, so the setter is the prop.
<Panel onToggle={setIsOpen} />;
```

## When a Name Is Earned

A named callback is right in two cases. The first is a body that does more than call a setter: it
sets two values, reads an argument to decide what to set, or starts a side effect. The second is a
callback used at more than one site, where the name stands for one definition shared by several
readers. A callback that fails both tests is a wrapper, and the rule removes it.

## What the Rule Does Not Govern

Two neighboring pages cover related subjects. The memoization of a callback is
[Memoization Cost](./re-renders/memoization-cost.md), and a callback prop that exists only to relay
an interaction between components is [Component Independence](./component-independence.md). This
page governs the one construct neither names: a local function whose entire body is a single setter
call.
