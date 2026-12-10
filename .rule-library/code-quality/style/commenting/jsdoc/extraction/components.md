---
description:
  'Extraction into a component: an explanation about an element (its height, overflow or stacking)
  lives on a module-local component that owns the element, never on a string constant'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
  text: ['jsdoc']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/components.md -->

# Components

This rule applies extraction to a component, the target for an explanation about markup (why an
element is shaped, sized or arranged the way it is) when the answer belongs to the element rather
than to a value in its attributes. A comment above a `<div>` is the same defect as one above a magic
number. The gate is `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`;
one class inside a `className` is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md`.

## An Element With a Reason Becomes a Component

- **A value in an attribute moves to a constant and the explanation moves with it.**

```tsx
// Disallowed: the value sits inline in the markup, explained by an inline comment.
const DescriptorField: FC<DescriptorFieldProps> = props => (
  // Stripe rejects a statement descriptor longer than 22 characters.
  <input {...props} maxLength={22} />
);
```

```tsx
// Correct: the value is pulled out and the reason lives in JSDoc on the declaration.
/**
 * Defines the longest statement descriptor the field accepts.
 *
 * Stripe rejects a longer descriptor outright rather than truncating it, so the limit is held here,
 * where the user is still typing.
 */
const StatementDescriptorMaxLength = 22;

const DescriptorField: FC<DescriptorFieldProps> = props => (
  <input {...props} maxLength={StatementDescriptorMaxLength} />
);
```

- **The constant form stops working once the explanation is about the element (its height, overflow,
  stacking, what it must not do when its contents change): a constant then names the characters and
  leaves the element behind.**

## A Local Component Is Not an Escalation

- **An extracted component is module-local by default, declared in the same file above its first use
  and not exported.** Exporting it is a separate question, answered by whether anything else needs
  it; `docs/wiki/practices/code-quality/react/class-name-abstraction.md` owns what a shared one
  becomes.
- **An extraction performed to satisfy this rule never widens a surface on its own.**

```tsx
// Disallowed: the region is exported although nothing outside this file imports it.
/**
 * Renders the status region of a {@link FileTile}.
 *
 * The region holds a floor height because a tile's status controls swap as an upload progresses,
 * and without the floor every tile beneath it jumps up the page mid-upload, so the remove control a
 * user is reaching for slides out from under the pointer.
 */
export const FileTileStatusRegion: FC<ComponentProps<'div'>> = ({
  children,
  className,
  ...props
}) => (
  <div {...props} className={cn('flex min-h-8 flex-col justify-center', className)}>
    {children}
  </div>
);
```

```tsx
// Correct: the region is a local component, so the height and its reason travel together and every
// use of the region gets both.
/**
 * Renders the status region of a {@link FileTile}.
 *
 * The region holds a floor height because a tile's status controls swap as an upload progresses,
 * and without the floor every tile beneath it jumps up the page mid-upload, so the remove control a
 * user is reaching for slides out from under the pointer.
 */
const FileTileStatusRegion: FC<ComponentProps<'div'>> = ({ children, ...props }) => (
  <div {...props} className={cn('flex min-h-8 flex-col justify-center', props.className)}>
    {children}
  </div>
);

export const FileTile: FC<FileTileProps> = ({ file, ...props }) => (
  <li {...props} className={cn('flex items-center gap-3', props.className)}>
    <FileTileStatusRegion>
      <FileTileStatus status={file.status} />
    </FileTileStatusRegion>
  </li>
);
```

## Which Target the Explanation Selects

- **A value outside a class list (a limit, a duration, a token passed as a prop) is extracted to a
  constant.**
- **An element (its height, overflow or stacking) or an arrangement of several elements is extracted
  to a component.**
- **One class in a list, and nothing else about it, goes to the class-lists page.**

Read the explanation and ask what its subject is:

| The explanation is about                                                    | The target  |
| --------------------------------------------------------------------------- | ----------- |
| A value outside a class list: a limit, a duration, a token passed as a prop | A constant  |
| An element: its height, overflow, or stacking                               | A component |
| An arrangement of several elements                                          | A component |
| One class in a list, and nothing else about it                              | Class Lists |

- **A constant standing in for a component is wrong whenever the sentence is about the element,
  because the block then describes an element the declaration does not contain.**

## The Component Does Not Rescue a Bad Explanation

- **A component extracted to carry a sentence that fails the derivation test in
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` is worse than the comment
  was.** The comment could be deleted, and the component has to be maintained.
- **Extracting markup answers an explanation that already had to be written, never makes one worth
  writing.**

```tsx
// Disallowed: the block says what the markup shows, so nothing was carried out of the body and a
// declaration now exists for no reason.
/**
 * Renders a row with an icon on the left and a label beside it.
 */
const FileTileHeader: FC<ComponentProps<'div'>> = ({ children }) => (
  <div className='flex items-center gap-2'>{children}</div>
);
```

```tsx
// Correct: the explanation was never a why, so the component is named and carries no block.
const FileTileHeader: FC<ComponentProps<'div'>> = ({ children }) => (
  <div className='flex items-center gap-2'>{children}</div>
);
```

- **An explanation that fails the repository test, or that a reader would not get anything wrong
  without, is not a why: it may still name the component, and it never earns the block.**
- **A why from outside the repository that changes what a reader does is extracted to a component
  and documented there; anything less is named or deleted.** One test applies from both sides.
