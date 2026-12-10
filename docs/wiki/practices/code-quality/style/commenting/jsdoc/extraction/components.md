<!-- Rule-sync: 7b0709b94171 -->

# Components

A **component** is the extraction target for an explanation about markup (why an element is shaped,
sized or arranged the way it is) when the answer belongs to the element rather than to a value
inside its attributes. This page does not reach a test file: a `*.test.*` or `*.spec.*` file is
outside it.

## Content

Markup is where the extraction gate feels least applicable and is needed most. A comment above a
`<div>` does not look like a missing declaration, because the surrounding lines are not code in the
shape the gate was learned on, and an explanation that would never have survived above a constant
survives above an element.

### What Belongs Here

This page sets what markup carrying an explanation becomes: when an element earns a component, where
that component lives, and why a component beats a constant for a decision about an element.

### What Does Not

Three neighboring subjects have pages of their own:

- **The class list itself, and how much of it comes out**: [Class Lists](./class-lists.md)
- **Logic inside a handler**: [Functions](./functions.md)
- **Which abstraction a shared class list becomes**:
  [Class Name Abstractions](../../../../react/class-name-abstraction.md)

## An Element With a Reason Becomes a Component

The simplest form is a value in an attribute, where the value moves to a constant and the
explanation moves with it:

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

The constant works because the explanation really is about the value. It stops working the moment
the explanation is about the **element** (its height, its overflow, its stacking, what it must not
do when its contents change). A constant then names the characters and leaves the element behind, so
the block ends up attached to a string while the decision it describes belongs to a `<div>`.

## A Local Component Is Not an Escalation

The objection to extracting a component is that it feels heavier than the problem. It is not, and
the reason is that a component does not have to leave the file or the module to do its job.

An extracted component is **module-local by default**, declared in the same file above its first
use, and not exported. Nothing about it is public, no other file learns it exists, and the whole
cost is the declaration itself. What it buys is that the explanation sits on the thing it is about,
and no caller can build that element without meeting it.

```tsx
// Disallowed: the region is exported although nothing outside this file imports it, so an
// extraction made to carry one reason has widened the module's surface on its own.
/**
 * Renders the status region of a {@link FileTile}.
 *
 * The region holds a floor height because a tile's status controls swap as an upload progresses —
 * a progress bar gives way to a shorter action row — and without the floor every tile beneath it
 * jumps up the page mid-upload, so the remove control a user is reaching for slides out from under
 * the pointer and the tap lands on the next file's.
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

export const FileTile: FC<FileTileProps> = ({ file, ...props }) => (
  <li {...props} className={cn('flex items-center gap-3', props.className)}>
    <FileTileIcon kind={file.kind} />
    <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
      <p className='truncate text-sm font-medium'>{file.name}</p>
      <FileTileStatusRegion>
        <FileTileStatus status={file.status} />
      </FileTileStatusRegion>
    </div>
  </li>
);
```

```tsx
// Correct: the region is module-local and unexported, so the extraction costs only its declaration
// and widens no surface, while the height and its reason still travel together to every use.
/**
 * Renders the status region of a {@link FileTile}.
 *
 * The region holds a floor height because a tile's status controls swap as an upload progresses — a
 * progress bar gives way to a shorter action row — and without the floor every tile beneath it
 * jumps up the page mid-upload, so the remove control a user is reaching for slides out from under
 * the pointer and the tap lands on the next file's.
 */
const FileTileStatusRegion: FC<ComponentProps<'div'>> = ({ children, ...props }) => (
  <div {...props} className={cn('flex min-h-8 flex-col justify-center', props.className)}>
    {children}
  </div>
);

export const FileTile: FC<FileTileProps> = ({ file, ...props }) => (
  <li {...props} className={cn('flex items-center gap-3', props.className)}>
    <FileTileIcon kind={file.kind} />
    <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
      <p className='truncate text-sm font-medium'>{file.name}</p>
      <FileTileStatusRegion>
        <FileTileStatus status={file.status} />
      </FileTileStatusRegion>
    </div>
  </li>
);
```

Exporting it is a separate question, answered by whether anything else needs it, and
[Class Name Abstractions](../../../../react/class-name-abstraction.md) owns what a shared one
becomes. An extraction performed to satisfy this page never widens a surface on its own.

## Which Target the Explanation Selects

A constant and a component are both legitimate targets, and the explanation chooses between them.
Read the explanation and ask what its subject is:

| The explanation is about                                                    | The target                      |
| --------------------------------------------------------------------------- | ------------------------------- |
| A value outside a class list: a limit, a duration, a token passed as a prop | A constant                      |
| An element: its height, overflow, or stacking                               | A component                     |
| An arrangement of several elements                                          | A component                     |
| One class in a list, and nothing else about it                              | [Class Lists](./class-lists.md) |

The failure to watch is a constant standing in for a component. It reads as the lighter option and
is the wrong one whenever the sentence is about the element, because the block then describes an
element the declaration does not contain, and every future reader has to reconstruct which element
it meant.

## The Component Does Not Rescue a Bad Explanation

A component extracted to carry a sentence that fails the derivation test in
[What a Block Says](../content.md) is worse than the comment was: the comment could be deleted, and
the component has to be maintained. Extracting markup is the answer to an explanation that already
had to be written, never a way to make one worth writing.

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

An explanation that code in the repository already states, or that a reader would not get anything
wrong without, is not a why. It may still name the component where the name can carry what it said
(a row that is always the tile's header is `FileTileHeader` with nothing above it), and it never
earns the block. That component stops at the first rung of
[the extraction ladder](./index.md#naming-comes-first-and-extraction-is-the-second-rung), naming,
rather than the second, extracting and documenting, and a block written to justify the extraction is
the rescue [Applications](../applications/index.md) rules out. The two pages agree because they
apply one test from two sides: a why from outside the repository that changes what a reader does is
extracted to a component and documented there; anything less is named or deleted.
