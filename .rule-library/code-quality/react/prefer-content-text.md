---
description:
  'A frontend renders copy into JSX as a ContentText element, wrapping any other element with
  asChild, and reads the useContentText string only where a string is required'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.copy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/prefer-content-text.md -->

# Prefer Content Text

Render copy into JSX as a `<ContentText path='…' />` element, filling its placeholders through
`values`. Where the copy belongs in an element other than a `span`, wrap that element with
`asChild`. Read a string from `useContentText()` only where JSX cannot go.

## Every Localized Frontend Declares the Readers

A frontend that renders localized copy declares four readers on its root dictionary, each taking a
dot path the compiler checks against that dictionary:

| Reader                           | Serves                                                                                 |
| -------------------------------- | -------------------------------------------------------------------------------------- |
| `<ContentText path='…' />`       | Copy rendered into JSX, a child or a `ReactNode` prop, placeholders filled by `values` |
| `<ContentText asChild path='…'>` | The same copy, inside an element other than a `span`                                   |
| `useContentText()`               | A prop typed `string`, a computed value                                                |
| `readContentText(path, locale)`  | Copy on the server, outside a component                                                |

- **A frontend that renders localized copy declares four readers on its root dictionary, each taking
  a dot path the compiler checks against that dictionary.**
- **Use `<ContentText path='…' />` for copy rendered into JSX, a child or a prop typed
  `ReactNode`.**
- **Use `<ContentText asChild path='…'>` for the same copy inside an element other than a `span`.**
- **Fill a placeholder through `ContentText`'s `values` prop, which the path's text types: required
  where the text carries a placeholder, refused where it carries none.**
- **Use `useContentText()` for a prop typed `string` or a computed value.**
- **Use `readContentText(path, locale)` for copy on the server, outside a component.**
- **A frontend missing the readers adds them.** `kitchen` declares its own in
  `app/components/typography/ContentText.tsx`, `app/hooks/use-content-text.ts` and
  `app/lib/localization/content-text.ts`.
- **Each frontend holds its own copy.** Each consumer that needs localization declares them, since
  the path type derives from its own root dictionary.
- **A component still reading `useIntlayer('root')` moves onto the readers whole once a change edits
  it.**

## Copy Rendered Into JSX Is an Element

- **Render copy into JSX as a `<ContentText path='…' />` element, as a child and as a prop typed
  `ReactNode`.**

```tsx
// Correct: the copy is an element, as a child and as a prop typed `ReactNode`.
<ContentText path='larder.ourNetwork' />
<Card title={<ContentText path='larder.ourNetwork' />} />

// Disallowed: the copy is a string read from the hook and interpolated.
{text('larder.ourNetwork')}
<Card title={text('larder.ourNetwork')} />
```

### A Placeholder Is Filled Through `values`

- **Fill a placeholder in copy rendered into JSX through `ContentText`'s `values` prop, never by
  reading the hook's string into the element.**
- **`values` is typed from the text at the path: required where it carries a placeholder, refused
  where it carries none.**

```tsx
// Correct: the placeholder is filled through `values`, and the paragraph is the element.
<ContentText asChild path='helloName' values={{ name: user.name }}>
  <p className='text-xl' />
</ContentText>

// Disallowed: the hook's string, filled in code, is read into the paragraph.
<p className='text-xl'>{text('helloName', { name: user.name })}</p>
```

## Another Element Takes `asChild`

`ContentText` renders a `span`.

- **Where the copy needs a heading, a paragraph or any other element, pass that element as the one
  child with `asChild`, and `ContentText` renders the text inside it.**
- **Passing the element with `asChild` is preferred over reading the hook's string into the
  element.**

```tsx
// Correct: the heading is the element, and `ContentText` fills it.
<ContentText asChild path='larder.ourNetwork'>
  <h2 className='text-lg' />
</ContentText>

// Disallowed: the hook's string is read into the heading.
<h2 className='text-lg'>{text('larder.ourNetwork')}</h2>
```

## The Hook Serves Only What Cannot Be JSX

- **`useContentText()` returns a string for a prop typed `string` (`aria-label`, `title`,
  `placeholder`, `alt`) and for a value computed in code.**

```tsx
// Correct: `alt` takes a string, so the hook serves it.
<img alt={text('larder.itemPortrait')} src={portraitUrl} />

// Disallowed: an element where `alt` takes a string, which fails to type-check and would render
// "[object Object]".
<img alt={<ContentText path='larder.itemPortrait' />} src={portraitUrl} />
```

### One Hook Call per Component

- **The hook returns a plain function, so a component calls it once and reads any number of strings
  from it, inside conditionals and callbacks included.**

```tsx
// Correct: one call at the top, and the reader it returns is called inside the conditional.
const text = useContentText();
<Badge aria-label={isLive ? text('live') : undefined} />

// Disallowed: the hook runs only while `isLive`, so the hook count changes with it and React throws.
<Badge aria-label={isLive ? useContentText()('live') : undefined} />
```

### An Unstyled Slot Is Fixed in the Component

- **A compound component that leaves a `ContentText` element unstyled in a slot prop is fixed in the
  component, per `.rule-library/code-quality/react/slot-props.md`, never worked around by passing
  the hook's string at the call site.**
