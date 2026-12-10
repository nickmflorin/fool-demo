<!-- Rule-sync: 9892875c0b2f -->

# Prefer Content Text

A frontend renders its copy into JSX as a `<ContentText path='…' />` element, fills its placeholders
through `values`, wraps any element other than a `span` with `asChild`, and reads a string from
`useContentText()` only where JSX cannot go. Where the copy itself lives, and how its keys are
named, is [Content Dictionaries](./content-dictionaries.md).

## Every Localized Frontend Declares the Readers

Every reader is built on the literal `useIntlayer('root')` or `getIntlayer('root')` call that
[Content Dictionaries](./content-dictionaries.md) requires, and each takes a dot path the compiler
checks against the frontend's root dictionary:

| Reader                           | Serves                                                                                 |
| -------------------------------- | -------------------------------------------------------------------------------------- |
| `<ContentText path='…' />`       | Copy rendered into JSX, a child or a `ReactNode` prop, placeholders filled by `values` |
| `<ContentText asChild path='…'>` | The same copy, inside an element other than a `span`                                   |
| `useContentText()`               | A prop typed `string`, a computed value                                                |
| `readContentText(path, locale)`  | Copy on the server, outside a component                                                |

A frontend that renders localized copy and lacks the readers adds them, at the paths `kitchen` uses:
`app/components/typography/ContentText.tsx`, `app/hooks/use-content-text.ts` and
`app/lib/localization/content-text.ts`. Matching paths mean a reader moving between frontends finds
the readers where they expect them.

Each frontend keeps its own copy rather than importing a shared one, because the path type is
derived from that frontend's own root dictionary, and a shared reader would have to be generic over
every dictionary, which the build's
[dictionary purge](content-dictionaries.md#read-the-root-dictionary-by-its-literal-key) cannot see
through. Each consumer that needs localization declares them. A component still reading
`useIntlayer('root')` moves onto the readers whole once a change edits it, so no component reads
copy two ways.

## Copy Rendered Into JSX Is an Element

The element states the copy where it renders. A reader scanning the markup sees which entry fills
each position without tracing a `text` variable back to the top of the component, and a search for a
dot path lands on the element that shows it. A prop typed `ReactNode`, such as a card's `title` or a
field's `label`, accepts the element as readily as a string.

```tsx
// Correct: the copy is an element, as a child and as a prop typed `ReactNode`.
<ContentText path='larder.ourNetwork' />
<Card title={<ContentText path='larder.ourNetwork' />} />

// Disallowed: the copy is a string read from the hook and interpolated.
{text('larder.ourNetwork')}
<Card title={text('larder.ourNetwork')} />
```

### A Placeholder Is Filled Through `values`

Copy with a placeholder is still an element. `ContentText` takes a `values` prop typed from the text
at its path: required where that text carries a placeholder, refused where it carries none, so a
missing or misspelled value fails to compile. Each value lands where the translated text puts its
placeholder, because languages order a sentence differently.

```tsx
// Correct: the placeholder is filled through `values`, and the paragraph is the element.
<ContentText asChild path='helloName' values={{ name: user.name }}>
  <p className='text-xl' />
</ContentText>

// Disallowed: the hook's string, filled in code, is read into the paragraph.
<p className='text-xl'>{text('helloName', { name: user.name })}</p>
```

## Another Element Takes `asChild`

`ContentText` renders a `span`, which is wrong where the markup needs a heading, a paragraph or a
list item. Rather than fall back to the hook's string for those, the element is passed as the one
child with `asChild`, and `ContentText` renders the text inside it, merging its own props onto it.
The markup keeps the element the structure needs, and the copy stays stated where it renders.

```tsx
// Correct: the heading is the element, and `ContentText` fills it.
<ContentText asChild path='larder.ourNetwork'>
  <h2 className='text-lg' />
</ContentText>

// Disallowed: the hook's string is read into the heading.
<h2 className='text-lg'>{text('larder.ourNetwork')}</h2>
```

## The Hook Serves Only What Cannot Be JSX

An attribute or a prop typed `string` (`aria-label`, `title`, `placeholder`, `alt`) needs a string,
as does a value computed in code. Those, and only those, read from `useContentText()`.

```tsx
// Correct: `alt` takes a string, so the hook serves it.
<img alt={text('larder.itemPortrait')} src={portraitUrl} />

// Disallowed: an element where `alt` takes a string, which fails to type-check and would render
// "[object Object]".
<img alt={<ContentText path='larder.itemPortrait' />} src={portraitUrl} />
```

### One Hook Call per Component

`useContentText()` returns a plain function rather than the dictionary. The rules of hooks constrain
where a hook is called, not where the function it returns is called, so one call at the top of a
component lets every string be read inline, in either arm of a conditional or in a `.map` callback.

```tsx
// Correct: one call at the top, and the reader it returns is called inside the conditional.
const text = useContentText();
<Badge aria-label={isLive ? text('live') : undefined} />

// Disallowed: the hook runs only while `isLive`, so the hook count changes with it and React throws.
<Badge aria-label={isLive ? useContentText()('live') : undefined} />
```

### An Unstyled Slot Is Fixed in the Component

A compound component that leaves a `ContentText` element unstyled in a slot prop, such as a
message's `title`, is fixed in the component, per [Slot Props](slot-props.md). Passing the hook's
string at each call site to dodge it would move the defect into every caller.
