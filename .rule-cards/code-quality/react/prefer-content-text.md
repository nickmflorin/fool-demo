<!-- Generated from .rule-library/code-quality/react/prefer-content-text.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9892875c0b2f -->

# Prefer Content Text

Render copy into JSX as a `<ContentText path='…' />` element, filling its placeholders through
`values`. Where the copy belongs in an element other than a `span`, wrap that element with
`asChild`. Read a string from `useContentText()` only where JSX cannot go.

## Every Localized Frontend Declares the Readers
- **A frontend that renders localized copy declares four readers on its root dictionary, each taking a dot path the compiler checks against that dictionary.**
- **Use `<ContentText path='…' />` for copy rendered into JSX, a child or a prop typed `ReactNode`.**
- **Use `<ContentText asChild path='…'>` for the same copy inside an element other than a `span`.**
- **Fill a placeholder through `ContentText`'s `values` prop, which the path's text types: required where the text carries a placeholder, refused where it carries none.**
- **Use `useContentText()` for a prop typed `string` or a computed value.**
- **Use `readContentText(path, locale)` for copy on the server, outside a component.**
- **A frontend missing the readers adds them.**
- **Each frontend holds its own copy.**
- **A component still reading `useIntlayer('root')` moves onto the readers whole once a change edits it.**

## Copy Rendered Into JSX Is an Element
- **Render copy into JSX as a `<ContentText path='…' />` element, as a child and as a prop typed `ReactNode`.**

### A Placeholder Is Filled Through `values`
- **Fill a placeholder in copy rendered into JSX through `ContentText`'s `values` prop, never by reading the hook's string into the element.**
- **`values` is typed from the text at the path: required where it carries a placeholder, refused where it carries none.**

## Another Element Takes `asChild`
- **Where the copy needs a heading, a paragraph or any other element, pass that element as the one child with `asChild`, and `ContentText` renders the text inside it.**
- **Passing the element with `asChild` is preferred over reading the hook's string into the element.**

## The Hook Serves Only What Cannot Be JSX
- **`useContentText()` returns a string for a prop typed `string` (`aria-label`, `title`, `placeholder`, `alt`) and for a value computed in code.**

### One Hook Call per Component
- **The hook returns a plain function, so a component calls it once and reads any number of strings from it, inside conditionals and callbacks included.**

### An Unstyled Slot Is Fixed in the Component
- **A compound component that leaves a `ContentText` element unstyled in a slot prop is fixed in the component, per `.rule-library/code-quality/react/slot-props.md`, never worked around by passing the hook's string at the call site.**

Full rule: .rule-library/code-quality/react/prefer-content-text.md
