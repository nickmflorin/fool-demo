<!-- Generated from .rule-library/ui/components/buttons/button-size-when-loading.md by `yarn rules:build` — edit the library file, never this one. Rule body: 031c4de4296d -->

# Button Size When Loading

`Button` and `IconButton` from `@ui/base/components/buttons`, and the legacy `Button` from
`@ui/base/components/buttons/legacy`, show a loading state through `isLoading` alone, and a call
site neither reimplements it nor lets it move the layout.
`.rule-library/ui/components/buttons/button-icons.md` covers how the icon is declared.

## A Loading State Moves Nothing
- **The label names the action, never its progress.**
- **No element enters or leaves beside the button.**
- **No change of size or variant, and no swap to another component** while the action runs.

Full rule: .rule-library/ui/components/buttons/button-size-when-loading.md
