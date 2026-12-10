<!-- Generated from .rule-library/code-quality/react/class-name-abstraction.md by `yarn rules:build` — edit the library file, never this one. Rule body: 846fd1d37eb2 -->

# Class Name Abstractions

A class list pulled out of markup is a value, and two questions decide what it becomes: how many
modules read it, and what kind of element each puts it on.

Whether a class list leaves the JSX at all is settled first, by
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md`: it leaves only
when it carries context a reader cannot obtain from the code. A long list is not a reason for a
block; past what `cn()` grouping keeps legible it earns a named group with no block, and nothing
more. This rule decides what the lists that do leave become.

## A Component When Several Modules Share One Element
- **The class list is read by more than one module.**
- **Every use applies it to the same general element type**, every one a `span` or every one a `div`.
- **Where both hold, the classes go inline in the component with its `cn()` merge, never into a constant the component then reads.**
- **Key `data-slot` through a `Record` over the union**, so a kind added later fails to compile at the record.
- **The threshold is duplication a reader would notice.**

## Styles Are Shared Through Components, Never Through Exported Constants
- **A class list read by more than one module is never shared as an exported constant**, whatever elements the modules render.
- **The modules share the component that applies the treatment**, so the classes, the element and the merge have one definition.
- **The one exception is a treatment no single element owns**, such as a focus ring or a press state that any control wears.

## A Constant Survives Only Where There Is No Element to Own
- **Sharing decides whether the component form is required; at a single call site the component is still preferred**, because an explanation about how an element behaves belongs on the element.
- **A constant survives only where the file renders no element to own**: the decision applies to markup another module owns and this file only configures.
- **A class list that cleared no bar in `class-lists.md` never becomes a documented constant.**
- **A class list becomes an undocumented constant in exactly one case**: a group named out of a list too long for `cn()` grouping to keep legible, per _A Very Long List May Be Named by Group_ in `class-lists.md`.
- **A constant carries the class being documented and nothing else**, which `class-lists.md` decides.

## A Class List Never Lives in a types.ts
- **A class list never lives in a `types.ts`**: a `types.ts` holds types, and a class list is a `string`.
- **`constants.ts` is the fallback rather than the destination**: check the two conditions above first, and use it only for a value that is not a class list shared on one element type, such as a duration, a breakpoint or a threshold.

## Applying the Convention
- **Converting an existing constant into a component applies the two questions above to it.**

Full rule: .rule-library/code-quality/react/class-name-abstraction.md
