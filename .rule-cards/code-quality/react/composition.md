<!-- Generated from .rule-library/code-quality/react/composition.md by `yarn rules:build` — edit the library file, never this one. Rule body: 722cdb8b92b7 -->

# Composition

Components are combined by naming what the caller wants. A flag that selects which component this is
gives way to explicit variants, a compound component's parts each sit in a file of their own, props
are typed as the combinations that are valid, markup arrives as children, and siblings share state
through a provider. What a boolean prop may mean, and how it is named, is
`docs/wiki/practices/code-quality/react/boolean-props.md`.

## Write the Variants Out
- **When a flag selects a variant, declare the variants as components.**
- **Variants are not duplication: they compose the same internals, each part a component in a file of its own**, so only the assembly differs.
- **A closed set of variants that genuinely shares one tree is a single discriminated `variant` prop rather than several booleans**, and every member is dispatched exhaustively, per `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.

## A Compound Component Is One File per Part
- **Each part is a component in a component file of its own**, named for the group and then the part: `ComposerInput.tsx` exports `ComposerInput` and nothing else, per `docs/wiki/practices/code-quality/code-organization/component-files.md`.
- **The parts read what they share from a context**, never from props threaded between them.
- **The context and its hook live in a hyphen-case module of their own**, such as `composer-context.ts`, and the provider is a component file like any part.
- **The hook throws when it is called outside the provider**, per _Lift Shared Sibling State Into a Provider_ below.
- **The parts sit together in one hyphen-case group folder.**
- **Where a UI package's `exports` entry resolves to the group folder, its `index.ts` re-exports each part by name.**
- **In a frontend, the group folder carries no index file**, and a consumer imports each part from its own path.
- **The parts are never gathered into one namespace object**, as `Composer.Input`, `export const Composer = { Input, Submit }` or `Object.assign(ComposerRoot, { Input })`, in a part file, the index or anywhere else.

### A Slot and Its Content Are Separate Parts
- **A compound component's layout slot, such as a header, a footer, an actions cluster or a body column, is a part of its own, and the content placed in it is a separate part.**
- **A content part never carries a slot's placement**: no `data-slot` naming the slot, none of the slot's layout classes (its flex row, its gap, its position in the parent), and no wrapping element that is the slot.
- **A slot part takes any children**, so a consumer can put other content in the slot, or the content part outside it, without taking a part apart.
- **Where a registry names a slot, as a shadcn registry's `CardFooter`, the placeholder maps it to the slot part, never to a content part**, per "An Owned Component Leaves a Placeholder" in `docs/wiki/practices/workspaces/ui/base/generated-components.md`.

## Props Encode Only the Valid Combinations
- **Where one prop's validity depends on another, the props type is the union of the shapes that are actually valid**, never independent optionals flattened side by side.
- **Splitting into components is the first answer, above.**
- **Where the variants genuinely share one implementation, type the surface instead.**
- **The same shape covers props that are optional as a group**: a controlled or uncontrolled component takes both halves together or neither.

### A Generic Where One Prop's Type Follows Another's
- **When two props must agree on a type rather than on presence, the component is generic.**
- **Widening them to a shared supertype is the flattening mistake in type-level form.**
- **A generic component is still an arrow, typed on its parameter rather than through `FC`**, per `docs/wiki/practices/code-quality/style/function-declarations.md`.

## Children, Not Render Callbacks
- **A `renderX` prop whose only job is to return markup is a slot.**
- **Express a `renderX` slot as `children`, or as a `ReactNode`-typed prop.**
- **A render prop is justified only when the callback receives something the caller could not otherwise obtain**, such as a row, an index or an internal state value.
- **A callback that takes no arguments is a slot.**
- **A function that a component calls for the node it returns, such as a `renderX()` helper, is governed by `docs/wiki/practices/code-quality/react/render-functions-are-components.md`.**

## Lift Shared Sibling State Into a Provider
- **When siblings need the same state, move it into a provider.**
- **Never thread the shared state through a parent that does not use it.**
- **Expose the context through a hook that throws when used outside its provider**, never one that returns `undefined` for every consumer to handle.
- **The provider's reach is its subtree, not the visual frame.**
- **A component rendered outside the composed markup but inside the provider reads the same context**, so a button or preview elsewhere in the layout consumes the hook directly rather than receiving a threaded callback prop.

## React 19 Forms
- **`forwardRef` is unnecessary**; `ref` is an ordinary prop.
- **`use(Context)` replaces `useContext(Context)`.**
- **`Context` is rendered directly**; `Context.Provider` is not needed.
- **A workspace naming `configs/react-18` keeps all three**, which are the correct and only forms there (`docs/wiki/practices/monorepo/guardrails/eslint.md`).

## Applying the Convention
- **A flag arriving on an existing component that changes what it renders is the signal to write the variants out, not to extend it.**

Full rule: .rule-library/code-quality/react/composition.md
