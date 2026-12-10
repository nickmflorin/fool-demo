<!-- Rule-sync: 722cdb8b92b7 -->

# Composition

This page sets how components are combined: explicit variants, compound components, props typed as
their valid combinations, children over render callbacks, and providers for shared state.

## Content

The shape of an API should say what is actually being expressed. A flag that decides which component
this really is says it through a configuration the component has to interpret, where a variant
component says it by name. A `renderX` callback taking no arguments is a slot pretending to be a
strategy. State threaded through a parent that never reads it is a provider pretending to be a prop.
In each case a plainer form exists and reads better. What a boolean prop may mean, and when a flag
is identity rather than state, is [Boolean Props](./boolean-props.md).

### What Belongs Here

This page sets when flags give way to explicit variants, how a compound component is split into
parts and keeps each slot apart from its content, how props encode only their valid combinations,
when children replace render props, and how siblings share state through a provider.

### What Does Not

Four neighboring subjects have pages of their own:

- **What a boolean prop may mean and how it is named**: [Boolean Props](./boolean-props.md)
- **How many components a feature is split into**: [Decomposition](./decomposition.md)
- **How a wrapper declares and forwards props it does not consume**:
  [Prop Funneling](./prop-funneling.md)
- **When a function that returns a node becomes a component**:
  [Render Functions Are Components](./render-functions-are-components.md)

## Explicit Variants Over Flags

When a flag selects a variant, write the variants out. Each one names what it renders, and the
caller stops passing configuration the component has to interpret:

```tsx
// Disallowed: the caller passes flags and the component decides what it is.
<Composer isThread channelId={channelId} />;

// Correct: the caller names what it wants, and the component has nothing to decide.
<ThreadComposer channelId={channelId} />;
```

Variants are not duplication. They compose the same internals, each part a component in a file of
its own, so the shared parts stay shared and only the assembly differs:

```tsx
const ChannelComposer: FC = () => (
  <ComposerFrame>
    <ComposerHeader />
    <ComposerInput />
    <ComposerFooter>
      <ComposerAttachments />
      <ComposerSubmit />
    </ComposerFooter>
  </ComposerFrame>
);

const EditComposer: FC = () => (
  <ComposerFrame>
    <ComposerInput />
    <ComposerFooter>
      <ComposerCancelEdit />
      <ComposerSaveEdit />
    </ComposerFooter>
  </ComposerFrame>
);
```

A closed set of variants that genuinely shares one tree is one discriminated `variant` prop rather
than several booleans, and it is then subject to [Exhaustiveness](../typescript/exhaustiveness.md),
so every member is handled explicitly:

```tsx
// Correct: one axis, a finite set of values, exhaustively handled.
interface BadgeProps {
  readonly variant: 'success' | 'warning' | 'error';
}

// Disallowed: one axis spread across three booleans, so `isSuccess` and `isError` can both be true
// and neither can be checked for exhaustiveness.
interface BadgeProps {
  readonly isError?: boolean;
  readonly isSuccess?: boolean;
  readonly isWarning?: boolean;
}
```

## A Compound Component Is One File per Part

The variants above are assembled from parts (a frame, a header, an input, a submit button), and a
component built from parts like those is a compound component. The caller arranges the parts it
needs, and each part reads what it shares with the others from a context. The alternative is one
component that owns every arrangement, and it is the component the rest of this page takes apart:
each optional piece arrives as a boolean, each replaceable region as a render callback, and the body
grows a conditional for every one of them.

```tsx
// Disallowed: one component owns every arrangement, so each option is a flag or a callback, and
// its body carries a branch for each.
<Composer hasAttachments renderActions={() => <ComposerSubmit />} />;

// Correct: the caller writes the arrangement, and no part decides what the others are.
<ComposerProvider>
  <ComposerFrame>
    <ComposerInput />
    <ComposerFooter>
      <ComposerAttachments />
      <ComposerSubmit />
    </ComposerFooter>
  </ComposerFrame>
</ComposerProvider>;
```

The parts share state the way any siblings do, through a provider and a hook that throws outside it,
as [Lift Shared State Into a Provider](#lift-shared-state-into-a-provider) sets out. A part that
received the draft and the submit action as props would need a parent to thread them, which is the
coupling the provider exists to remove.

### Each Part Is Its Own Component File

The part is the unit, and [Component Files and Folders](../code-organization/component-files.md)
already says what a unit gets: one exported component to a file, named for what it renders. A
compound component is no exception, so `ComposerInput.tsx` exports `ComposerInput` and nothing else.
The context is not a component, so the context and its hook live in a hyphen-case module of their
own, and the provider is a component file like any part:

```tsx
// composer/composer-context.ts
import { createContext, use } from 'react';

interface ComposerContextValue {
  readonly draft: string;
  readonly setDraft: (draft: string) => void;
  readonly submit: () => void;
}

export const ComposerContext = createContext<ComposerContextValue | null>(null);

export const useComposer = (): ComposerContextValue => {
  const value = use(ComposerContext);
  if (value === null) {
    throw new Error('useComposer is called outside a ComposerProvider.');
  }
  return value;
};

// composer/ComposerInput.tsx
// Correct: one part in its own file, reading the shared state through the hook.
export const ComposerInput: FC = () => {
  const { draft, setDraft } = useComposer();
  return <textarea onChange={event => setDraft(event.target.value)} value={draft} />;
};

// composer/Composer.tsx
// Disallowed: two parts in one file, exported as one object, so the file exports a value rather
// than a component and every edit reloads it whole.
const ComposerInput: FC = () => {
  const { draft, setDraft } = useComposer();
  return <textarea onChange={event => setDraft(event.target.value)} value={draft} />;
};

const ComposerSubmit: FC = () => {
  const { submit } = useComposer();
  return <button onClick={submit}>Send</button>;
};

export const Composer = { Input: ComposerInput, Submit: ComposerSubmit };
```

### No Namespace Object Gathers the Parts

The namespace object (`Composer.Input`, built as an object literal or with `Object.assign` onto a
root component) is the form this page rules out, and it costs more than a second export. The object
is a value rather than a component, and React Refresh hot-replaces only a module whose every export
is a component, so the file holding it reloads whole on every edit and every part it gathers loses
its state. That is the reason [Component Files and Folders](../code-organization/component-files.md)
gives a component file nothing but its component and its types to export, and parts split one to a
file stay hot-replaceable.

What the namespace buys is a shared prefix at the call site, and the part's own name already carries
it. `ComposerInput` reads as a piece of the composer as plainly as `Composer.Input` does, and it is
also the name the component carries in a stack trace and in the React tree, so a reader meets one
name for the part rather than two.

### The Group Folder Holds the Parts

The parts sit together in one hyphen-case group folder. Where a UI package's manifest exports that
folder, its `index.ts` re-exports each part by name, which is an index file a tree of components may
hold. In a frontend the group carries no index, and a consumer imports each part from its own path,
as every group folder's consumer does.

```text
Correct: each part is its own component file, the context is a module of its own, and the index
the package exports re-exports the parts by name.
  ui/kit/
  ├── package.json                  # exports "./components/composer"
  └── src/components/composer/
      ├── composer-context.ts       # the context and its hook
      ├── ComposerFrame.tsx
      ├── ComposerInput.tsx
      ├── ComposerProvider.tsx
      ├── ComposerSubmit.tsx
      └── index.ts                  # re-exports each part by name

Disallowed: every part in one file, exported as one object, so one component file exports them all.
  ui/kit/
  ├── package.json                  # exports "./components/composer"
  └── src/components/composer/
      ├── Composer.tsx              # export const Composer = { Provider, Frame, Input, Submit }
      └── index.ts                  # re-exports Composer
```

### A Slot and Its Content Are Separate Parts

A compound component has two kinds of part. A layout slot (a header, a footer, an actions cluster, a
body column) is a place in the frame: it owns the flex row, the gap and where it sits in its parent.
Content is what a consumer puts in that place. Each is a part of its own, because the two vary
independently: one card's footer holds a meta line, another's holds a meta line beside a badge, a
third's an action alone, and a meta line may sit at the top of a card as readily as at the bottom.

A part that merges the two answers both questions at once. Take a card whose meta line renders the
footer around itself, with the footer's `data-slot`, its flex row and its gap. Every footer is now a
meta line, and every meta line is a footer. The first consumer whose footer holds a badge, or whose
meta line sits at the top of the card, cannot compose its way there: it has to split the part first.
A slot that takes any children leaves both arrangements to the consumer, and a content part that
carries no placement renders correctly wherever it lands.

```tsx
// CardMeta.tsx
// Disallowed: the meta line renders the card's footer around itself, so a footer holds nothing but
// a meta line, and a meta line sits nowhere but the footer.
export const CardMeta: FC<CardMetaProps> = ({ children, ...props }) => (
  <div
    {...props}
    className={cn('flex items-center justify-between gap-2 border-t pt-3 text-xs', props.className)}
    data-slot='card-footer'
  >
    <span className='text-muted-foreground'>{children}</span>
  </div>
);

// CardFooter.tsx
// Correct: the footer is the slot, and it takes any children.
export const CardFooter: FC<CardFooterProps> = props => (
  <div
    {...props}
    className={cn('flex items-center justify-between gap-2 border-t pt-3', props.className)}
    data-slot='card-footer'
  />
);

// CardMeta.tsx
// Correct: the meta line is its text alone, at the card's text size, wherever the card places it.
export const CardMeta: FC<CardMetaProps> = props => (
  <span {...props} className={cn('text-xs text-muted-foreground', props.className)} />
);
```

Keeping a slot apart from its content is the compound-component case of
[Component Awareness](./component-awareness.md): a component's data attributes and classes describe
the component itself, never the parent it sits in, so a slot's `data-slot` and layout classes belong
to the slot part alone. The same split decides what a registry's slot name resolves to. Where a
shadcn registry item renders `CardFooter`, the placeholder answering that name, per
[An Owned Component Leaves a Placeholder](../../workspaces/ui/base/generated-components.md#an-owned-component-leaves-a-placeholder),
re-exports the slot part, because the generated markup uses `CardFooter` as a container for content
of its own, which only the slot part accepts.

## Props Encode Only the Valid Combinations

Splitting into components is the first answer when a flag selects a variant. Where the variants
genuinely share one implementation and the component stays whole, the discipline moves into the
type: a props declaration is the union of the shapes that are actually valid, never independent
optionals sitting side by side.

The disallowed `ComposerProps` under
[Boolean Props Select State, Never Identity](./boolean-props.md#boolean-props-select-state-never-identity)
is the flattened form, and its defect is not only the boolean count. `channelId` belongs with
`isThread` and `dmId` with `isDMThread`, but all four are declared independently, so
`{ isThread: true, dmId }` typechecks and the body needs an answer for it.

```tsx
// Correct: a discriminated union, so the target arrives with the kind that requires it.
type ComposerProps =
  | { readonly kind: 'channel'; readonly channelId: string }
  | { readonly kind: 'dm'; readonly dmId: string };

// Disallowed: `{ kind: 'channel', dmId }` compiles, and so does `{}`.
interface ComposerProps {
  readonly kind?: 'channel' | 'dm';
  readonly channelId?: string;
  readonly dmId?: string;
}
```

The flattened interface is not merely permissive; it relocates the specification. What the valid
combinations are stops being written in the type and becomes an emergent property of the branches
inside the body, discoverable only by reading the implementation and impossible for a caller's
compiler to check. Every reader who needs to know how to call the component has to reconstruct the
same knowledge, and every one of them can get it wrong.

### Props That Are Optional as a Group

A discriminated union also covers the controlled/uncontrolled pattern, where two props are optional
together but never separately:

```tsx
// Correct: `onOpenChange` cannot arrive without `isOpen`, which is what "controlled" means.
type ItemDialogProps = { readonly item: Item } & (
  | { readonly isOpen: boolean; readonly onOpenChange: (isOpen: boolean) => void }
  | { readonly isOpen?: never; readonly onOpenChange?: never }
);

// Disallowed: the halves are independent, so `{ item, onOpenChange }` compiles with no `isOpen`.
interface ItemDialogProps {
  readonly item: Item;
  readonly isOpen?: boolean;
  readonly onOpenChange?: (isOpen: boolean) => void;
}
```

Why `?: never` on the absent member is what closes the pair is
[Discriminated Unions](../typescript/discriminated-unions.md).

### A Generic Where One Prop's Type Follows Another's

Some dependencies are about type agreement rather than presence: a select's `value` and `onChange`
have to speak about whatever `options` contains. Widening all three to a shared supertype is the
same flattening mistake expressed at the type level. It compiles, and it pays for that by pushing a
coercion into every caller and a cast into the body.

```tsx
// Correct: one type parameter ties the three together, so the handler receives exactly what was
// selected.
interface ItemSelectProps<O extends { readonly id: string }> {
  readonly options: readonly O[];
  readonly value: O | null;
  readonly onChange: (value: O) => void;
}

export const ItemSelect = <O extends { readonly id: string }>({
  onChange,
  options,
  value,
}: ItemSelectProps<O>) => {
  /* ... */
};

// Disallowed: a caller may pass larder with a handler that takes rooms.
interface ItemSelectProps {
  readonly options: readonly { readonly id: string }[];
  readonly value: { readonly id: string } | null;
  readonly onChange: (value: { readonly id: string }) => void;
}
```

The generic component is still an arrow, typed on its parameter rather than through `FC`, as
[Function Declarations](../style/function-declarations.md) sets out.

For the discriminated union and the generic alike the payoff is the same, and it is not brevity. The
component stops having to handle cases that cannot occur. A body carrying no branch for "the kind
says channel but only a dm id arrived" is correct because the type refused that call, rather than
because someone remembered to guard against it. The guard that is never written is the one that
cannot rot.

The state analogue is [State Modeling](./state-modeling.md): one typed value rather than primitives
kept in sync, for the same reason and with the same payoff.

## Children Over Render Props

A `renderX` prop that exists only to inject markup is a slot. Express it as `children`, or as a
`ReactNode`-typed prop, so the caller composes normally:

```tsx
// Disallowed: a callback whose only job is to return markup the caller already holds.
<ItemList renderHeader={() => <ItemListHeader />} />;

// Correct: the header arrives as an element, so the caller composes it like any other child.
<ItemList header={<ItemListHeader />} />;
```

A render prop earns its keep only when the callback receives something the caller could not
otherwise obtain, such as a row, an index or an internal state value. If it takes no arguments, it
is a slot. A function the component calls itself for the node it returns, such as a `renderX()`
helper, is no prop at all, and
[Render Functions Are Components](./render-functions-are-components.md) governs it.

## Lift Shared State Into a Provider

When siblings need the same state, it moves into a provider rather than into a prop threaded through
a common ancestor. The provider becomes the only module that knows how the state is stored, so
swapping the implementation (`useState` to a reducer, a store, or a search parameter) touches one
file.

```tsx
// Disallowed: the layout holds state it does not use, purely to pass it down twice.
const ItemsLayout: FC = () => {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <ItemList selected={selected} onSelect={setSelected} />
      <ItemDetail selected={selected} />
    </>
  );
};

// Correct: the provider owns the state and both consumers read it directly.
const ItemsLayout: FC = () => (
  <SelectedItemProvider>
    <ItemList />
    <ItemDetail />
  </SelectedItemProvider>
);
```

Expose the context through a hook that throws when used outside its provider, rather than returning
`undefined` for every consumer to handle. A consumer rendered outside its provider is a wiring
mistake, and a throw reports it at the point of the mistake instead of pushing an impossible branch
into every call site.

The provider's reach is its subtree, not the visual frame. A component does not have to sit inside
the composed markup to share its state; it only has to sit inside the provider, so a submit button
in a dialog's action row, or a preview rendered beside the form it mirrors, consumes the hook
directly. The alternative is a callback prop threaded out of the component that owns the state,
which reintroduces exactly the coupling the provider dissolved: the owner grows API for every
outside consumer, and each new consumer means another prop.

```tsx
// Disallowed: the composer grows a prop to surface its own action to a button outside its markup.
<ComposerProvider>
  <ItemNoteComposer onSubmitAction={setSubmitAction} />
</ComposerProvider>;

// Correct: the button renders outside the composer's frame but inside its provider, and reads the
// action from context.
<ComposerProvider>
  <ItemNoteComposer />
  <DialogActions>
    <ComposerSubmitButton />
  </DialogActions>
</ComposerProvider>;
```

## Forms React 19 Makes Obsolete

The three React Router frontends run React 19, so three older forms are obsolete rather than merely
discouraged:

- `forwardRef` is unnecessary; `ref` is an ordinary prop.
- `use(Context)` replaces `useContext(Context)`.
- `Context` is rendered directly; `Context.Provider` is not needed.

```tsx
type ItemSearchProps = ComponentProps<'input'>;

// Correct: `ref` arrives as an ordinary prop, `use` reads the context, and the context renders
// directly as its own provider.
const ItemSearch: FC<ItemSearchProps> = ({ ref, ...props }) => {
  const room = use(RoomContext);
  return <input {...props} aria-label={`Search ${room.name}`} ref={ref} />;
};

const RoomShell: FC<RoomShellProps> = ({ children, room }) => (
  <RoomContext value={room}>{children}</RoomContext>
);

// Disallowed: `forwardRef` wraps a component whose `ref` is already a prop, `useContext` reads the
// context, and `.Provider` provides it, which are the three forms React 19 retires.
const ItemSearch = forwardRef<HTMLInputElement, ItemSearchProps>((props, ref) => {
  const room = useContext(RoomContext);
  return <input {...props} aria-label={`Search ${room.name}`} ref={ref} />;
});

const RoomShell: FC<RoomShellProps> = ({ children, room }) => (
  <RoomContext.Provider value={room}>{children}</RoomContext.Provider>
);
```

The `configs/react-19` overlay rejects all three in every workspace that loads it, at `error` except
where a workspace grandfathers a rule to `warn`, as `cookbook/web` and `ui/base` do for
`no-use-context`, `no-context-provider` and the `no-restricted-syntax` backstop.
`tooling/eslint/src/configs/public/react-19.mjs` sets `@eslint-react/no-forward-ref`,
`@eslint-react/no-use-context` and `@eslint-react/no-context-provider`, and backs the last with a
`no-restricted-syntax` selector on `<X.Provider>` because the plugin rule fires only when the
identifier ends in `Context`.

A workspace naming `configs/react-18` keeps all three, which is the point of naming the major: on 18
they are the correct and only forms
([ESLint Configuration Is Shared and Layered](../../monorepo/guardrails/eslint.md)).

## Applying the Convention

These rules govern new components and deliberate restructures. They do not reach a test file: a
`*.test.*` or `*.spec.*` file is outside them. Parts of the three React Router frontends predate
them; do not sweep the repository converting existing components as a side effect of unrelated work.
When a component's props are already being added to, or the component is being rewritten, bring it
into conformance as part of that change.

A flag arriving on an existing component that changes what it renders is the signal to write the
variants out, not to extend it.
