<!-- Generated from .rule-library/ui/styling/appearance/colors.md by `yarn rules:build` — edit the library file, never this one. Rule body: ce837454d987 -->

# Colors

A color is a palette of purpose roles, declared once in the theme as CSS custom properties.

## What Changes Together
- **A `Color` member** needs its `[data-color]` block in `roles.css` and every palette step the block names: - A status tone declares `-vivid`, `-strong`, `-on-vivid`, `-muted` and `-subtle` in `status.css`; - An accent hue declares its anchor, and `-vivid`, `-strong` and `-on-vivid` under both `:root` and `.dark`, in `index.css`; - A color drawn from the page's tokens names tokens that exist in both modes
- **A `ColorVariant` member** needs its rule sets in `variants.css`: the resting rule and the hover and active rules, each reading the roles through the fallback chain.
- **A `BadgeVariant` surface member** needs the `variants.css` rule sets of the same value.
- **A `ColorRole` member** needs the `--role-*` property in every `[data-color]` block that declares it, and a declaration in `variants.css` that reads it.
- **A member with no counterpart fails silently.**

Full rule: .rule-library/ui/styling/appearance/colors.md
