<!-- Generated from .rule-library/code-quality/react/text-formatters-are-components.md by `yarn rules:build` — edit the library file, never this one. Rule body: 054ead2330f0 -->

# Text Formatters Are Components

A function, or a constant map that feeds one, whose every consumer renders its result into JSX as
text is a component. The component takes the value in the form callers hold it, formats it itself,
and renders a `span`, or the child element under `asChild`.

- **The call sites decide: where every call puts the result inside JSX, the helper is a component.**
- **The name is the value, never the verb.**
- **The value arrives as callers hold it.**
- **`asChild` places the text in the caller's element.**
- **A component that always renders phrasing content marks itself with `markPhrasingContent`.**
- **A label map for a set lives in the component that renders it.**
- **The set's type lives in `domain/<domain>/types.ts`.**
- **A domain-free component lives in `@ui/base/components/typography`, and a domain-bound one in `features/<domain>/components/typography/`.**
- **A helper with no JSX consumer stays a util: a filename builder, a serializer, a log line.**
- **An existing util converts in a change that already edits it, never in a sweep.**

Full rule: .rule-library/code-quality/react/text-formatters-are-components.md
