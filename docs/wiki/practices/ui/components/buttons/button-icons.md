<!-- Rule-sync: 9c1fd9ba92f0 -->

# Button Icons

`Button` from `@ui/base/components/buttons/legacy` takes its icon as a **prop**. The prop is the
form a call site of it uses. Two other forms render an icon in a button, and each exists for
something the prop cannot reach rather than as an alternative to it. This page's rule does not reach
a test file: a `*.test.*` or `*.spec.*` file is outside it.

The three forms exist as a tiered set because the alternative was a breaking change. A loading state
that only worked through a new prop would have left every existing call site without one until each
was rewritten; the tiers let a button gain a loading state by setting one flag, and let a call site
adopt the better behavior when it is convenient rather than when the library demands it.

## Declare the Icon as a Prop

`icon` takes the icon component itself or rendered output, and `iconPosition` places it before or
after the label. The button owns the slot, so while `isLoading` it swaps the icon for a spinner and
leaves the label readable:

```tsx
// Correct: the button owns the slot, so the spinner stands where the icon stood and the label is
// still there to read.
<Button icon={Upload} isLoading={isUploading}>
  Upload a document
</Button>

// Disallowed: nothing stops the prop reaching this button, so a `ButtonIcon` child is a second
// spelling of the icon, outside the two cases it exists for.
<Button isLoading={isUploading}>
  <ButtonIcon icon={Upload} />
  Upload a document
</Button>

// Correct: `iconPosition` is the whole of what placement takes.
<Button icon={ArrowRight} iconPosition='right' isLoading={isContinuing}>
  Continue
</Button>

// Disallowed: the icon is placed by writing it after the label, so the button cannot see it and
// falls back to hiding it.
<Button isLoading={isContinuing}>
  Continue
  <ArrowRight />
</Button>
```

The prop is preferred over the other two forms for one reason: it is the only form in which the
button knows where the icon is. Knowing that, it can replace exactly the icon and leave everything
else alone: no overlay, no hidden label, no guessing.

`isLoading` also stops the button's clicks, keeping it focusable, and marks it `aria-disabled` and
`aria-busy`, so neither `disabled` nor `aria-busy` is written at the call site:

```tsx
// Disallowed: `isLoading` already does both, and a second `disabled` drifts from it.
<Button disabled={isUploading} icon={Upload} isLoading={isUploading}>
  Upload a document
</Button>
```

## A ButtonIcon Child Covers What the Prop Cannot Reach

`ButtonIcon` from `@ui/base/components/buttons/legacy` reads the button's loading state from context
and swaps itself where it sits. Reach for it in exactly two situations:

- The button renders through `asChild`, so the markup is the caller's and the prop never reaches it.
- The icon is composed into markup a single prop cannot express.

```tsx
// Correct: `asChild` hands the markup to the caller, so the icon declares itself inside it.
<Button asChild isLoading={isNavigating}>
  <Link to={documentsPath(locale)}>
    <ButtonIcon icon={ArrowRight} />
    Continue
  </Link>
</Button>

// Disallowed: a bare icon in the caller's markup is out of the button's reach, and a slotted root
// gets no fallback spinner, so the icon never becomes one while the button loads.
<Button asChild isLoading={isNavigating}>
  <Link to={documentsPath(locale)}>
    <ArrowRight />
    Continue
  </Link>
</Button>
```

Reading the state downward is what makes `ButtonIcon` work at any depth. A button cannot introspect
its own children to find an icon (a fragment, a conditional or a wrapper component all hide it, and
`asChild` puts it inside markup the button never renders), so the icon finds the button rather than
the other way round.

`ButtonIcon` takes `icon` or a single element as `children`, never both; the two are exclusive in
its type, so the ambiguous call does not compile:

```tsx
// Correct: the icon arrives through `icon` alone, so there is one thing to swap.
<ButtonIcon icon={ArrowRight} />

// Disallowed: an `icon` and a child at once, which the props type of `ButtonIcon` rejects.
<ButtonIcon icon={ArrowRight}>
  <ArrowRight />
</ButtonIcon>
```

`ButtonIcon` adds no wrapper element, because the size variants pad on `has-[>svg]`, which keys on
an SVG that is a **direct** child of the button: a wrapper would move a button's padding by 8px the
moment its icon was declared this way. Rendered outside any button it shows its icon rather than
throwing, so a shared subcomponent may use it without knowing where it will be mounted.

## A Bare Icon Child Is Legacy

An icon passed as a plain child still works, and a button in that shape still reports loading
through the fallback tier: the button hides the icon and the label in place and overlays a spinner,
at the width it already had. Nothing needs changing for a button to gain a loading state.

A bare icon child is not the form new code takes. The button cannot see the icon, so it falls back
to hiding everything and drawing over it. The result is correct, and strictly worse than a swap.

```tsx
// Disallowed in new code: the icon is invisible to the button, so the fallback tier has to hide it
// with CSS rather than swapping it.
<Button isLoading={isSaving}>
  <Save />
  Save
</Button>

// Correct: the same button, with the icon declared where the button can reach it.
<Button icon={Save} isLoading={isSaving}>
  Save
</Button>
```

## Never Combine the Forms

A button declares one icon, in one way. A button carrying both an `icon` prop and an icon child
renders two, and a button carrying both an `icon` prop and a `ButtonIcon` child renders two of which
only one swaps:

```tsx
// Disallowed: two icons, and only the prop's becomes the spinner.
<Button icon={Save} isLoading={isSaving}>
  <Save />
  Save
</Button>

// Correct: one icon, declared by the prop.
<Button icon={Save} isLoading={isSaving}>
  Save
</Button>
```

## `asChild` Admits Exactly One Child

Radix's `Slot` renders the single child it is given, so the button injects nothing into it: no icon,
and no fallback spinner. Under `asChild` the `icon` prop is silently inert:

```tsx
// Disallowed: `icon` reaches a slotted root that renders only its own child, so no icon appears.
<Button asChild icon={ArrowRight} isLoading={isNavigating}>
  <Link to={path}>Continue</Link>
</Button>

// Correct: the icon goes in the caller's markup, where `ButtonIcon` can swap it.
<Button asChild isLoading={isNavigating}>
  <Link to={path}>
    <ButtonIcon icon={ArrowRight} />
    Continue
  </Link>
</Button>
```

A slotted root taking nothing injected is why the `ButtonIcon` tier exists at all rather than being
a redundant second spelling of the prop: `asChild` forecloses both of the tiers that inject a
sibling, and leaves the one that swaps itself in place.

`disabled` is not set on a slotted root either: an anchor takes no such attribute. A loading button,
slotted or native, reports the state through `aria-disabled`, which the disabled styling keys on
alongside `disabled`. A slotted root dims and stops taking pointer events while loading, exactly as
a native button does. `aria-busy` is set in both cases.

While loading, the button's own click guard stops the `onClick` passed to `Button`, a handler the
slotted child declares itself and the anchor's default navigation, keyboard activations included,
because Enter and Space reach it as clicks. `Slot` runs the child's own handler before the guard it
composes with, so the guard that stops it is a capture-phase handler, which runs before every
handler on the slotted child.

## An Icon That Renders Nothing Is No Icon

`icon` admits any node, so `null`, `false`, `undefined` and a blank string all arrive as legitimate
values that put nothing on the page. The button tests whether the icon **renders**, not whether one
was passed, so a button given `icon={null}` gets the fallback tier's overlaid spinner rather than
showing neither an icon nor a spinner. Code deciding the same question uses `iconRenders` from
`@ui/base/lib/icons` rather than a presence check:

```tsx
// Disallowed: `icon={null}` passes this and renders nothing.
const hasIcon = icon !== undefined;

// Correct: a component is taken on trust, and a node is tested for renderable content.
const hasIcon = iconRenders(icon);
```

A component is taken on trust because deciding otherwise would mean rendering it to see, which a
predicate cannot do. Everything else is output already, so the question is whether that output has
renderable content, which is the same question the layout frame asks before it renders an optional
slot.

## Applying the Convention

[Button Size When Loading](./button-size-when-loading.md) covers how a loading state is shown
without moving the layout, and [Button Loading Trigger](./button-loading-trigger.md) covers when a
button may load at all.
