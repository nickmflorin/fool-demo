<!-- Rule-sync: de6003f516b7 -->

# Root Props

This page sets what a component's props interface is derived from, and what it costs to write one
out by hand.

## Content

A props interface is a promise about which of the underlying element's capabilities a caller can
reach. Writing that promise out by hand fixes it at whatever the author happened to think of on the
afternoon they wrote it (four props, say, chosen because four call sites existed). The fifth caller
needs `autoComplete`, or `aria-describedby`, or `form`, and the only way to get it is to edit the
component. React already publishes the complete, correct list for every element, so the interface
extends it instead and stops being a maintenance surface.

The default is therefore to extend, and the exceptions are real but narrow. This is a **strong
default rather than a mandate**: a component may restate its props, and when it does it says why.
Stating the reason keeps the review question answerable: "why is this interface not extended?" has
an answer a reviewer can read, in the component's body or in a block beside the interface, or the
interface is a defect.

### What Belongs Here

This page sets how a props interface is derived from the root element or the wrapped component, when
`Pick` or `Omit` narrowing applies instead, and what counts as a stated reason for restating props.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a wrapper forwards the props it does not consume**: [Prop Funneling](./prop-funneling.md)
- **What a boolean prop is allowed to mean**: [Boolean Props](./boolean-props.md)
- **The one prop the parent deliberately controls**: [The className Prop](./class-name.md)

## Extend the Root Element's Props

The interface extends `ComponentProps<'input'>` for a DOM element, and
`ComponentProps<typeof Child>` for a component:

```tsx
// Correct: the surface tracks React's own input type, so `aria-*`, `data-*`, `autoComplete`,
// `name`, `form` and `ref` all reach the root without this file being edited again.
export interface TranscriptSearchProps extends ComponentProps<'input'> {
  readonly onClear?: () => void;
}
```

The same shape holds over any element, a `div` as much as an `input`. The restated form compiles
perfectly well and quietly costs more every month:

```tsx
// Disallowed by default: four props restated, so the fifth one a caller needs is missing, and
// adding it is a change to this file rather than a change at the call site.
export interface TranscriptSearchProps {
  readonly className?: string;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly value?: string;
}
```

Two things are lost beyond the missing props. The first is drift: a retype upstream (React's own
types, or a wrapped component's) no longer surfaces in the restated interface as a compile error,
because there is no longer a connection to break. The second is documentation. Editor hover on
`autoComplete` shows React's JSDoc when the prop arrives through `ComponentProps`, and shows nothing
when it was retyped locally.

Under React 19 `ref` is an ordinary prop, so `ComponentProps<'button'>` already carries it.
`ComponentPropsWithRef` exists for the React 18 typings and adds nothing under React 19, and
`forwardRef` is obsolete for the same reason: the `configs/react-19` overlay rejects it at `error`
through `@eslint-react/no-forward-ref`, per [Composition](./composition.md).

## Extending and Funneling Are One Rule With Two Settings

[Prop Funneling](./prop-funneling.md) prescribes `Pick` and `Omit` for a wrapper's interface, and
this page prescribes `extends`. The two prescriptions read as rules competing for the same
declaration, and they are not: both forbid restating a prop, and the choice between them is decided
by the surface being exposed rather than by which page was read first.

- **Extend for the full surface**, where every prop of the root should stay reachable.
- **`Pick` or `Omit` where the narrowing is deliberate**:
  `extends Omit<ComponentProps<'p'>, 'children'>` where the component composes its own children, or
  `extends Pick<ComponentProps<typeof Button>, 'variant'>` where exactly one prop is exposed.

Extending and `Pick` or `Omit` narrowing are both derivations. A card drawn from a shared set of
content props uses both at once, composing those props with a DOM surface minus its one colliding
key:

```tsx
export interface SessionCardProps
  extends SessionCardContentProps, Omit<ComponentProps<'div'>, 'title'> {
  /* ... */
}
```

Extending obliges the body to rest-spread onto the root, in the order prop funneling sets: the
spread first, the component's own and derived props after it, so position shows which side wins.

## Stating the Reason

Two situations genuinely have no root whose props could be extended, and either is a sufficient
reason on its own:

- **No single root**: the component returns a fragment or several siblings, so no one element
  receives the props. Extending would be a lie about where they land.
- **The root is deliberately private**: the element is expected to change, and callers must not come
  to depend on it. Extending publishes it; withdrawing it later is a breaking change wearing a
  refactor's clothes.

The two reasons split on where a reader finds them. A component with no single root needs nothing
written, because the fragment in its body already is the reason, and a block repeating it would
narrate what the code shows. A deliberately private root is an intent about the element's future
that no code states, so its reason goes in JSDoc on the interface. That block clears the
`repository` radius (a why no code in the repository could supply) the props-interface leaf in
[Record Types](../style/commenting/jsdoc/applications/record-types.md) holds a why to, while any
other sentence about the code's own shape is narration and the block goes with it.

```tsx
/**
 * Defines the props of {@link ItemRosterPane}.
 *
 * The props are stated rather than extended from an element type, deliberately: the pane's root
 * element is expected to change, and callers must not come to depend on it.
 */
export interface ItemRosterPaneProps {
  readonly itemId: string;
}
```

What the requirement buys is a reviewable claim. An unstated restatement is indistinguishable from
an author who did not know the convention; a stated one is a decision a reviewer can read and
disagree with. The stated reason is the whole difference between a default and a mandate, and it is
why this rule is the former.

## Applying the Convention

This governs new components and deliberate restructures. Both React Router frontends predate it in
places; do not sweep the repository as a side effect of unrelated work. When a props interface is
already being added to or rewritten, derive it as part of that change. The convention does not reach
a test file: a `*.test.*` or `*.spec.*` file is outside it.
