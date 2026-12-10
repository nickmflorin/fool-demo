---
description:
  'A button declares its icon as the icon prop, ButtonIcon covers only what the prop cannot reach,
  and a bare icon child is legacy'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.feedback', 'ux.accessibility', 'architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/buttons/button-icons.md -->

# Button Icons

<!-- illustrative-paths: docs/wiki/reference/ui/components/buttons.md -->

`Button` from `@ui/base/components/buttons/legacy` takes its icon as a **prop**, and that is the
form a call site of it uses. Two other forms exist for what the prop cannot reach, and neither is an
alternative to it. `docs/wiki/reference/ui/components/buttons.md` describes the components, their
props and tiers included.

## Declare the Icon as a Prop

- **`icon` takes the icon component itself or rendered output, and `iconPosition` places it before
  or after the label.**
- **Icon placement takes nothing else than `iconPosition`.**
- The button owns the slot, so while `isLoading` it swaps the icon for a spinner and leaves the
  label readable.
- `isLoading` also stops the button's clicks, keeping it focusable, and marks it `aria-disabled` and
  `aria-busy`.
- **Neither `disabled` nor `aria-busy` is written at the call site.**

```tsx
// Correct: the button owns the slot, so the spinner stands where the icon stood and the label is
// still there to read.
<Button icon={Upload} isLoading={isUploading}>
  Upload a document
</Button>

// Disallowed: `isLoading` already does both, and a second `disabled` drifts from it.
<Button disabled={isUploading} icon={Upload} isLoading={isUploading}>
  Upload a document
</Button>
```

```tsx
// Correct: `iconPosition` places the icon, and the button can see it.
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

## A ButtonIcon Child Covers What the Prop Cannot Reach

`ButtonIcon` from `@ui/base/components/buttons/legacy` reads the button's loading state from context
and swaps itself where it sits.

- **`ButtonIcon` is written in exactly two situations: when the button renders through `asChild`, so
  the markup is the caller's and the prop never reaches it, and when the icon is composed into
  markup a single prop cannot express.**
- **`ButtonIcon` takes `icon` or a single element as `children`, never both.**
- **`ButtonIcon` adds no wrapper element**, because the size variants pad on `has-[>svg]`, which
  keys on an SVG that is a **direct** child of the button.
- Rendered outside any button, `ButtonIcon` shows its icon rather than throwing.

## A Bare Icon Child Is Legacy

- **A bare icon child is not the form new code takes.**

An icon passed as a plain child still works, and a button in that shape still reports loading: the
button hides the icon and the label in place and overlays a spinner, at the width it already had.
Nothing needs changing for such a button to gain a loading state.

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

- **A button declares one icon, in one way.**

An `icon` prop beside an icon child, or beside a `ButtonIcon` child, renders two icons, and only the
prop's becomes the spinner.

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

Radix's `Slot` renders the single child it is given, so under `asChild` the button injects nothing:
no icon and no fallback spinner, and the `icon` prop is silently inert.

- **Under `asChild`, the icon goes in the caller's markup as a `ButtonIcon`.**

```tsx
// Disallowed: `icon` reaches a slotted root that renders only its own child, so no icon appears.
<Button asChild icon={ArrowRight} isLoading={isNavigating}>
  <Link to={path}>Continue</Link>
</Button>

// Disallowed: a bare icon in the caller's markup is out of the button's reach, so it never becomes
// a spinner while the button loads.
<Button asChild isLoading={isNavigating}>
  <Link to={path}>
    <ArrowRight />
    Continue
  </Link>
</Button>

// Correct: the icon goes in the caller's markup, where `ButtonIcon` can swap it.
<Button asChild isLoading={isNavigating}>
  <Link to={path}>
    <ButtonIcon icon={ArrowRight} />
    Continue
  </Link>
</Button>
```

- **A slotted root takes no `disabled`, because an anchor has no such attribute.** A loading button
  reports the state through `aria-disabled`, slotted or native, which the disabled styling keys on
  alongside `disabled`: the root dims and stops taking pointer events while loading, as a native
  button does. `aria-busy` is set in both cases.
- While loading, the button's own click guard stops the `onClick` passed to `Button`, a handler the
  slotted child declares itself and the anchor's default navigation, keyboard activations included:
  a capture-phase handler stops the click before `Slot` runs the child's handler.

## An Icon That Renders Nothing Is No Icon

`icon` admits any node, so `null`, `false`, `undefined` and a blank string all put nothing on the
page. The button tests whether the icon **renders**, so `icon={null}` falls back to the spinner tier
rather than showing neither an icon nor a spinner.

- **Code deciding whether an icon renders uses `iconRenders` from `@ui/base/lib/icons`, never a
  presence check.**

```tsx
// Disallowed: `icon={null}` passes this and renders nothing.
const hasIcon = icon !== undefined;

// Correct: a component is taken on trust, and a node is tested for renderable content.
const hasIcon = iconRenders(icon);
```
