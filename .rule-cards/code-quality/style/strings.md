<!-- Generated from .rule-library/code-quality/style/strings.md by `yarn rules:build` — edit the library file, never this one. Rule body: 76f05e3d51ce -->

# Strings

## Quoting
- **String literals and JSX attributes use single quotes** (`.prettierrc.yaml`: `singleQuote`, `jsxSingleQuote`).
- **Prettier switches a literal to double quotes only to avoid escaping an inner quote, so the form is `"it's required"`, never `'it\'s required'`.**
- **Never hand-quote against the formatter; take Prettier's output.**

## An Apostrophe Is ASCII
- **A string literal carries the ASCII apostrophe, `'`, never the typographic `’`, and the literal then takes the double quotes Prettier chooses to avoid the escape.**

## Interpolation
- **Build an interpolated string with a template literal, never by concatenating values with `+`.**
- **`+` has one job in this repository: splitting a long static literal across lines**, per _The 100-Character Limit Applies to Strings_.

## The 100-Character Limit Applies to Strings
- **Wrap a literal that would push its line past 100 characters by hand, while it is written.**
- **Split the literal across lines and join the segments with `+`.**
- **Never use a backslash line continuation.**
- **Pack each segment as close to 100 characters as it goes before breaking to the next.**
- **Keep the separating space at the end of a segment, before the closing quote**, so the words stay separated once the segments are concatenated.
- **A template literal is subject to the same limit and cannot be split with `+` without losing its interpolation, so break the surrounding expression, extract the interpolated values into named constants above it, or pull the static prose into a named constant and interpolate that.**
- **A URL is left whole.**

## Tailwind Class Lists
- **A `className` value is a string literal and obeys the same limit.**
- **Split a long class list with `cn()` (from `@ui/base/lib`, or from its own `lib/` inside `@ui/base`), one line per logical group.**
- **Never split a class list with `+` concatenation or a backslash continuation, and never let the line run long.**
- **A conditional class is an object entry keyed by the class string, in its own `cn()` argument, never `condition && 'classes'` and never interpolated into a group; several conditionals share one object.**
- **Group classes by what they apply to, in this order where each is present: layout and positioning, sizing and spacing, color and typography, interactive states (`hover:`, `focus-visible:`, `disabled:`), validity and `data-*` state variants, dark mode, then responsive prefixes.**

## Test Titles Are Strings
- **A `describe` or `it` title obeys the same limit and is split the same way.**
- **Put the title on its own argument lines rather than letting it overflow beside the opening parenthesis.**

## Apply It While Writing
- **Wrap strings to fit while generating or editing the code, and again when preparing a pull request.**

Full rule: .rule-library/code-quality/style/strings.md
