<!-- Generated from .rule-library/ui/styling/appearance/precedence.md by `yarn rules:build` — edit the library file, never this one. Rule body: 15fa56f3e1bc -->

# Precedence

- **Place a prop the caller passed after `className`**, so its classes win a conflict with a class the caller also wrote.
- **Place the default for a prop the caller omitted before `className`**, so any class the caller writes replaces it.
- **Order every appearance axis the same way: shape, size, weight and variant alike.**
- **An axis a component keeps as a `cva` record is outside `mergeAxes`, and the component orders that axis against `className` by hand, the default before it and an explicit value after it.**

## Let One Helper Order Every Axis
- **A component never orders its own `cn()` call over its axes.**
- **A component states each axis's record, value and default, and the helper orders them.**

## Report a Class the Merge Dropped
- **`mergeAxes` reports through the package's logger every class of the caller's that the merge dropped.**
- **It reports once per component, class and winning value**: a re-render stays silent, and a changed override is reported again.
- **A caller whose class lost passes the prop instead of the class when it means the override.**

## Teach the Merge Every Custom Class
- **Register every custom class the package adds, such as a control height or an icon size, with the merge configuration.**

## Leave an Axis Overridable, or Out of the Merge
- **State an axis with `value: undefined` when it has no prop of its own that a caller may still restyle, such as a text size.**
- **An axis passed a constant `value` is an explicit statement**, so it removes the caller's conflicting class and reports it.
- **Leave out of the object `mergeAxes` receives an axis that a variant does not take.**

## Pass a Custom Utility Whole
- **Leave a utility the stylesheet defines to set several properties at once (an `@utility`) out of every class group.**
- **Never register such a utility under a group it sets a property of**: `conflictingClassGroups` can only drop a class whole, so a caller's `rounded-full` would remove the bundle's border and background too.

## State an Override at Every Prefix the Base States
- **A caller overriding a hover state also states it at `dark:` and at every other prefix the base states it at.**

## Order Classes Inside `cn`
- **Place `leading-*` after the `text-*` size**: `text-base leading-[30px]` keeps both.

## Color Is the Exception
- **Color does not resolve through `mergeAxes`.**
- **Write a per-instance change to a color as a `--role-*` custom property written as a class, such as `[--role-fill:var(--brand-gold)]`, never a color utility**: the property class changes a role every part of the look reads, where a color utility paints one property.
- **A caller overriding a role also overrides the `-hover` and `-active` forms the color declares for it**, because a role's `-hover` and `-active` forms stay the color's own.

Full rule: .rule-library/ui/styling/appearance/precedence.md
