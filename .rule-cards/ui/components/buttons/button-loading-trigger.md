<!-- Generated from .rule-library/ui/components/buttons/button-loading-trigger.md by `yarn rules:build` — edit the library file, never this one. Rule body: 7a0486fd6689 -->

# Button Loading Trigger

## A Button Loads Only for the Action Its Own Click Started
- **A fetcher only this button submits through** is read whole, keyed or not: its `state`, the revalidation that follows the button's own submission included, is the button's action.
- **A shared fetcher**, one another submission goes through, is narrowed to this button's submission: its `formData` carrying a field only this button submits.
- **The router's navigation** is narrowed to a navigation this button's click started: a mark the click sets, which clears when that navigation settles.
- **Every control the same condition gates** reads the narrowed condition, never the shared state: a sibling Cancel's `disabled`, and a dialog's `onOpenChange` guard.

Full rule: .rule-library/ui/components/buttons/button-loading-trigger.md
