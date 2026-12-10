<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/extraction/components.md by `yarn rules:build` — edit the library file, never this one. Rule body: 7b0709b94171 -->

# Components

This rule applies extraction to a component, the target for an explanation about markup (why an
element is shaped, sized or arranged the way it is) when the answer belongs to the element rather
than to a value in its attributes. A comment above a `<div>` is the same defect as one above a magic
number. The gate is `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`;
one class inside a `className` is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md`.

## An Element With a Reason Becomes a Component
- **A value in an attribute moves to a constant and the explanation moves with it.**
- **The constant form stops working once the explanation is about the element (its height, overflow, stacking, what it must not do when its contents change): a constant then names the characters and leaves the element behind.**

## A Local Component Is Not an Escalation
- **An extracted component is module-local by default, declared in the same file above its first use and not exported.**
- **An extraction performed to satisfy this rule never widens a surface on its own.**

## Which Target the Explanation Selects
- **A value outside a class list (a limit, a duration, a token passed as a prop) is extracted to a constant.**
- **An element (its height, overflow or stacking) or an arrangement of several elements is extracted to a component.**
- **One class in a list, and nothing else about it, goes to the class-lists page.**
- **A constant standing in for a component is wrong whenever the sentence is about the element, because the block then describes an element the declaration does not contain.**

## The Component Does Not Rescue a Bad Explanation
- **A component extracted to carry a sentence that fails the derivation test in `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` is worse than the comment was.**
- **Extracting markup answers an explanation that already had to be written, never makes one worth writing.**
- **An explanation that fails the repository test, or that a reader would not get anything wrong without, is not a why: it may still name the component, and it never earns the block.**
- **A why from outside the repository that changes what a reader does is extracted to a component and documented there; anything less is named or deleted.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/extraction/components.md
