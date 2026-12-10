---
description:
  'A flag that selects a variant becomes explicit variant components; compound components one part
  per file with no namespace export and each slot apart from its content, props typed as their valid
  combinations, children over render callbacks, and providers for shared sibling state'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/composition.md -->

# Composition

Components are combined by naming what the caller wants. A flag that selects which component this is
gives way to explicit variants, a compound component's parts each sit in a file of their own, props
are typed as the combinations that are valid, markup arrives as children, and siblings share state
through a provider. What a boolean prop may mean, and how it is named, is
`docs/wiki/practices/code-quality/react/boolean-props.md`.

## Write the Variants Out

- **When a flag selects a variant, declare the variants as components.** The caller names what it
  wants and the component has nothing to decide.
- **Variants are not duplication: they compose the same internals, each part a component in a file
  of its own**, so only the assembly differs.

```tsx
// Disallowed: the caller passes flags and the component works out what it is.
<Composer isThread channelId={channelId} />;

// Correct: the caller names what it wants.
<ThreadComposer channelId={channelId} />;
```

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

- **A closed set of variants that genuinely shares one tree is a single discriminated `variant` prop
  rather than several booleans**, and every member is dispatched exhaustively, per
  `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.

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

A **compound component** is built from parts the caller arranges, such as a frame, an input and a
submit button, that share state. It replaces a component that takes an identity boolean or a
zero-argument render callback for each optional piece, and each variant above is one arrangement of
its parts. The requirements are:

- **Each part is a component in a component file of its own**, named for the group and then the
  part: `ComposerInput.tsx` exports `ComposerInput` and nothing else, per
  `docs/wiki/practices/code-quality/code-organization/component-files.md`.
- **The parts read what they share from a context**, never from props threaded between them.
- **The context and its hook live in a hyphen-case module of their own**, such as
  `composer-context.ts`, and the provider is a component file like any part.
- **The hook throws when it is called outside the provider**, per _Lift Shared Sibling State Into a
  Provider_ below.
- **The parts sit together in one hyphen-case group folder.**
- **Where a UI package's `exports` entry resolves to the group folder, its `index.ts` re-exports
  each part by name.**
- **In a frontend, the group folder carries no index file**, and a consumer imports each part from
  its own path.
- **The parts are never gathered into one namespace object**, as `Composer.Input`,
  `export const Composer = { Input, Submit }` or `Object.assign(ComposerRoot, { Input })`, in a part
  file, the index or anywhere else.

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

### A Slot and Its Content Are Separate Parts

- **A compound component's layout slot, such as a header, a footer, an actions cluster or a body
  column, is a part of its own, and the content placed in it is a separate part.**
- **A content part never carries a slot's placement**: no `data-slot` naming the slot, none of the
  slot's layout classes (its flex row, its gap, its position in the parent), and no wrapping element
  that is the slot. This is the content part's case of
  `docs/wiki/practices/code-quality/react/component-awareness.md`.
- **A slot part takes any children**, so a consumer can put other content in the slot, or the
  content part outside it, without taking a part apart.
- **Where a registry names a slot, as a shadcn registry's `CardFooter`, the placeholder maps it to
  the slot part, never to a content part**, per "An Owned Component Leaves a Placeholder" in
  `docs/wiki/practices/workspaces/ui/base/generated-components.md`.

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

## Props Encode Only the Valid Combinations

- **Where one prop's validity depends on another, the props type is the union of the shapes that are
  actually valid**, never independent optionals flattened side by side.
- **Splitting into components is the first answer, above.**
- **Where the variants genuinely share one implementation, type the surface instead.**

```tsx
// Correct: a discriminated union, so the target comes with the kind that needs it and neither can
// arrive without the other.
type ComposerProps =
  | { readonly kind: 'channel'; readonly channelId: string }
  | { readonly kind: 'dm'; readonly dmId: string };

// Disallowed: four optionals, so `{ kind: 'channel', dmId }` and `{}` both compile, and the body
// needs a branch for each.
interface ComposerProps {
  readonly kind?: 'channel' | 'dm';
  readonly channelId?: string;
  readonly dmId?: string;
}
```

- **The same shape covers props that are optional as a group**: a controlled or uncontrolled
  component takes both halves together or neither.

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
`docs/wiki/practices/code-quality/typescript/discriminated-unions.md`.

### A Generic Where One Prop's Type Follows Another's

- **When two props must agree on a type rather than on presence, the component is generic.**
- **Widening them to a shared supertype is the flattening mistake in type-level form.**

```tsx
// Correct: `value` and `onChange` are pinned to the option type, so the caller's handler receives
// exactly what it selected.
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

// Disallowed: the three props no longer agree, so a caller can pass larder and a handler taking
// rooms, and the body has to coerce what it hands back.
interface ItemSelectProps {
  readonly options: readonly { readonly id: string }[];
  readonly value: { readonly id: string } | null;
  readonly onChange: (value: { readonly id: string }) => void;
}
```

- **A generic component is still an arrow, typed on its parameter rather than through `FC`**, per
  `docs/wiki/practices/code-quality/style/function-declarations.md`. The state analogue, one typed
  value rather than primitives kept in sync, is
  `docs/wiki/practices/code-quality/react/state-modeling.md`.

## Children, Not Render Callbacks

- **A `renderX` prop whose only job is to return markup is a slot.**
- **Express a `renderX` slot as `children`, or as a `ReactNode`-typed prop.**

```tsx
// Disallowed: a callback that takes no arguments and returns markup the caller already holds.
<ItemList renderHeader={() => <ItemListHeader />} />;

// Correct: the header is a `ReactNode` prop, so the caller passes the element itself.
<ItemList header={<ItemListHeader />} />;
```

- **A render prop is justified only when the callback receives something the caller could not
  otherwise obtain**, such as a row, an index or an internal state value.
- **A callback that takes no arguments is a slot.**
- **A function that a component calls for the node it returns, such as a `renderX()` helper, is
  governed by `docs/wiki/practices/code-quality/react/render-functions-are-components.md`.**

## Lift Shared Sibling State Into a Provider

- **When siblings need the same state, move it into a provider.**
- **Never thread the shared state through a parent that does not use it.**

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

- **Expose the context through a hook that throws when used outside its provider**, never one that
  returns `undefined` for every consumer to handle.
- **The provider's reach is its subtree, not the visual frame.**
- **A component rendered outside the composed markup but inside the provider reads the same
  context**, so a button or preview elsewhere in the layout consumes the hook directly rather than
  receiving a threaded callback prop.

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

## React 19 Forms

The three React Router frontends run React 19, where three older forms are obsolete:

- **`forwardRef` is unnecessary**; `ref` is an ordinary prop.
- **`use(Context)` replaces `useContext(Context)`.**
- **`Context` is rendered directly**; `Context.Provider` is not needed.
- **A workspace naming `configs/react-18` keeps all three**, which are the correct and only forms
  there (`docs/wiki/practices/monorepo/guardrails/eslint.md`).

## Applying the Convention

- **A flag arriving on an existing component that changes what it renders is the signal to write the
  variants out, not to extend it.**
