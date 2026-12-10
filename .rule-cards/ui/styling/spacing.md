<!-- Generated from .rule-library/ui/styling/spacing.md by `yarn rules:build` — edit the library file, never this one. Rule body: e0aac51875a5 -->

# Spacing

Siblings are spaced by a gap on the container that holds them, never by a margin on the children.
That rules out `space-x-*` and `space-y-*` as well as a hand-placed `mt-*` or `ml-*`.

Neighboring subjects:

## The Rule
- **A `flex` or `grid` container carries `gap-*`, and its children carry no spacing utility of their own.**
- **`space-x-*` and `space-y-*` are never written to space siblings apart, and a margin never separates two siblings.**
- **The one exception is the negative forms that make siblings overlap, under _What a Margin Is Still For_ below.**

## A Gap Forces the Group Into a Node
- **A group of siblings is spaced by one `gap-*` on the node that holds them, never by a margin on each member.**

## What a Margin Is Still For
- **Wrap the siblings and give the wrapper the gap, never keep the margin because the wrapper would be one more element.**
- **A margin may be an optical correction, such as a negative `-ml-1` pulling an icon's built-in padding back into alignment with the text beside it, or a `mt-px` nudging a baseline.**
- **A margin may be a deliberate overlap, such as a stack of portraits or a fan of cards, where a negative `-space-x-2` on the stack or a `-ml-2` on every member after the first is the overlap itself.**
- **Write an overlap as the overlap it is, never as a stand-in for a gap that could have been positive.**

## Applying the Convention
- **A `space-x-*` or `space-y-*` is rewritten when the markup around it is edited.**

Full rule: .rule-library/ui/styling/spacing.md
