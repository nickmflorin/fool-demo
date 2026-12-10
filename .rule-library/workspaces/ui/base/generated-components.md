---
description:
  '@ui/base is the only workspace the shadcn CLI writes into: the generated layer is src/shadcn/, no
  export reaches it, each component is vendored with its in-place edits recorded or owned behind a
  placeholder, and a group re-exports or wraps it without reversing the registry'
paths:
  - 'ui/base/src/**/*.{ts,tsx}'
  - 'ui/base/components.json'
  - 'ui/base/package.json'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.boundaries', 'build.config']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/ui/base/generated-components.md -->

# Generated Components Live Only in `@ui/base`

- **`@ui/base`, at `ui/base`, is the only workspace the shadcn CLI writes components into and the
  only one that exposes generated components or primitives.**
- **No other UI package and no frontend runs the CLI, keeps a `components.json` or holds a generated
  layer.**
- **A component another workspace wants from the registry is generated into `@ui/base` and reaches
  that workspace through the component group that owns it.**
- No check enforces this: nothing fails when another workspace gains a `components.json`, and review
  holds it.

## Only `@ui/base` Holds the Generated Layer

- **The CLI's manifest, `components.json`, sits in `ui/base` and nowhere else.**
- **A consumer that needs a generated primitive imports the group that re-exports it.**

```text
Correct: the manifest, the generated file and the consumer's import all point at @ui/base.
  ui/base/components.json
  ui/base/src/shadcn/dialog.tsx
  import { Dialog } from '@ui/base/components/dialogs';

Disallowed: a frontend runs the CLI for itself, so the manifest, the generated file and the import
all point at the frontend.
  apps/kitchen/components.json
  apps/kitchen/app/shadcn/dialog.tsx
  import { Dialog } from '~/shadcn/dialog';
```

## The Generated Layer Is `src/shadcn/`

- **The CLI writes into `ui/base/src/shadcn/`, a sibling of `components/`, `features/` and `lib/`.**
- **The layer is never a folder inside `components/`.**
- **`ui/base/components.json` targets the layer through its `ui` alias, so a fresh generation lands
  there and nowhere else.**
- **The layer holds the files the CLI generates, each edited only as "A Vendored Component Is Edited
  in Place" below allows, and one hand-written placeholder for each component the package owns,
  under "An Owned Component Leaves a Placeholder" below.**

```text
Correct: the layer sits beside the folders the package writes by hand, named for what fills it.
  ui/base/src/shadcn/dialog.tsx

Disallowed: a folder inside components/ whose name says nothing a reader can use.
  ui/base/src/components/ui/dialog.tsx
```

```json
// Correct: the manifest's `ui` alias resolves to the generated layer.
{ "aliases": { "ui": "@/shadcn" } }

// Disallowed: the alias resolves into components/, where the next generation writes among the
// files the package maintains by hand.
{ "aliases": { "ui": "@/components/ui" } }
```

## No Export Reaches the Generated Layer

- **No key in `ui/base/package.json`'s `exports` targets `src/shadcn/`.**
- **A consumer reaches a generated primitive only through the component group that owns it.**

```json
// Correct: the group is the export, and the generated layer appears in no key.
{ "exports": { "./components/dialogs": "./src/components/dialogs/index.ts" } }

// Disallowed: the same group export, with the generated file published under a key of its own.
{
  "exports": {
    "./components/dialogs": "./src/components/dialogs/index.ts",
    "./dialog": "./src/shadcn/dialog.tsx"
  }
}
```

## Each Component Is Vendored or Owned

Every registry component the package uses is in exactly one of two modes:

| Mode                   | Its one implementation                              | What `src/shadcn/<name>.tsx` holds               |
| ---------------------- | --------------------------------------------------- | ------------------------------------------------ |
| Vendored (the default) | The CLI's file in `src/shadcn/`                     | The CLI's file, with its recorded in-place edits |
| Owned                  | The package's own file in `src/components/<group>/` | A placeholder that exports nothing               |

- **Every registry component the package uses is in exactly one of two modes.**
- **A vendored component's one implementation is the CLI's file in `src/shadcn/`, and its
  `src/shadcn/<name>.tsx` holds the CLI's file with its recorded in-place edits.**
- **An owned component's one implementation is the package's own file in `src/components/<group>/`,
  and its `src/shadcn/<name>.tsx` holds a placeholder that exports nothing.**
- **A component is vendored unless one of the two conditions under "An Owned Component Leaves a
  Placeholder" below holds.**
- **In either mode the component has one entry point: the group's PascalCase file, which re-exports
  it or wraps it to add the package's variations, under "A Group Re-Exports or Wraps the Primitives
  It Owns" below.**

### A Vendored Component Is Edited in Place

- **A small edit that changes neither the component's structure nor its props is made in the
  generated file itself.** These qualify:
  - removing or changing a registry class that conflicts with the package's styling
  - changing a default value
  - changing an import
  - a fix an ESLint rule or a committed rule asks for, such as converting
    `import * as React from 'react'` to named imports under
    `.rule-library/code-quality/react/named-imports.md`
- **A generated component keeps the destructure and the spread position its generator writes, and
  `.rule-library/code-quality/spread-order.md` binds the wrappers written around it.**
- **An edit that adds, removes or renames a prop is made in a wrapper, never in the generated
  file.**
- **A lint rule whose fix would change the interface, such as a boolean prop's name, is turned off
  for `src/shadcn/` in the workspace's lint configuration, and the wrapper applies the package's
  form.**
- **An edit that splits the component, or rewrites its structure, makes it owned.**
- **Every in-place edit other than a lint or committed-rule fix is recorded in
  `ui/base/shadcn-edits.json`, the ledger, in the same change as the edit.**
  - **The ledger is created with its first entry.**
  - **The ledger is one JSON object keyed by the generated file's path relative to `src/shadcn/`.**
  - **Each key holds an array of entries, and each entry has two string fields: `edit`, what the
    file carries that the registry's version does not, and `why`, the reason the package needs it.**
  - **A file with no recorded edit has no key, and an entry is deleted in the change that removes
    its edit.**
- **A lint or committed-rule fix is not recorded, because the rule that asked for it asks again
  after a refresh.**
- **No comment in the generated file marks an edit.** A comment in a node file is banned outside its
  three exemptions, per `.rule-library/code-quality/style/commenting/comments.md`.
- Nothing checks the ledger against the files; the refresh's diff and review hold it.

```tsx
// src/shadcn/textarea.tsx

// Correct: the registry's `md:text-sm` is removed in place, because the package's input surface
// sets the field's type size, and the ledger records the edit.
const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => (
  <textarea
    className={cn('flex field-sizing-content min-h-16 w-full px-3 py-2 text-base', className)}
    data-slot='textarea'
    {...props}
  />
);

// Disallowed: the same edit, marked with a comment, which a node file does not admit and the
// ledger already records.
const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => (
  // The package's input surface sets the type size, so `md:text-sm` is removed.
  <textarea
    className={cn('flex field-sizing-content min-h-16 w-full px-3 py-2 text-base', className)}
    data-slot='textarea'
    {...props}
  />
);
```

```json
// Correct: ui/base/shadcn-edits.json records the decision a refresh has to keep.
{
  "textarea.tsx": [
    {
      "edit": "removes the registry's `md:text-sm`",
      "why": "the package's input surface sets the field's type size at every width"
    }
  ]
}

// Disallowed: the entry records a named-imports conversion, which the committed rule asks for again
// after every refresh, so the entry is noise that hides the decisions.
{
  "textarea.tsx": [
    {
      "edit": "imports `ComponentProps` by name instead of `import * as React`",
      "why": "the named-imports rule"
    }
  ]
}
```

### An Owned Component Leaves a Placeholder

- **A component is owned when either condition holds.**
  - **It has to be split into parts the registry's single component cannot express, such as a
    registry button that becomes a shapeless base control and a button drawn over it.**
  - **Layering over it would mean reversing its classes or behavior rather than setting them, beyond
    what an in-place edit above fixes.**
- **The package writes an owned component under `src/components/<group>/`, where every rule for the
  package's own components binds it.**
- **`src/shadcn/<name>.tsx` becomes a hand-written placeholder whose entire content is `export {};`,
  so an import through it fails to compile, and it appears in no `exports` key.** A generated file
  that uses the item imports the owned component at its own path in `src/components/<group>/`.
- **`ui/base/eslint.config.mjs` restricts an import of the placeholder's path, with a message naming
  the group that owns the component.** A generated file the CLI writes, or a file an accepted
  overwrite recreates, that imports the placeholder fails lint until its author rewires it onto the
  owned component.
- **The placeholder takes the exact path the CLI writes the item to, `.tsx` extension included.**
  The CLI checks for that path, asks before replacing a file there and keeps it unless told
  otherwise, so no standalone copy of the registry's component is written beside the package's.
- A placeholder at any other path leaves the CLI's path free, and the next `shadcn add` of an item
  that lists the owned item among its registry dependencies writes the registry's component there.
- **An owned component has no ledger key.** It is the package's code, and the registry's version is
  read for reference only, through `shadcn add <name> --diff`.

```text
Correct: each placeholder sits at the CLI's own path, so the CLI finds a file there and keeps it.
  ui/base/src/components/buttons/legacy/Button.tsx    # the owned button
  ui/base/src/shadcn/button.tsx                       # export {};
  ui/base/src/components/badges/Badge.tsx             # the owned badge
  ui/base/src/shadcn/badge.tsx                        # export {};

Disallowed: the placeholder's extension differs from the CLI's, so the next `shadcn add input-group`
writes a standalone registry button at button.tsx beside it.
  ui/base/src/components/buttons/legacy/Button.tsx    # the owned button
  ui/base/src/shadcn/button.ts                 # export {};
```

```text
Correct: the package owns the split, and the layer holds only the placeholder.
  ui/base/src/components/buttons/BaseButton.tsx    # the owned base control
  ui/base/src/components/buttons/legacy/Button.tsx        # the owned button, drawn over the base
  ui/base/src/shadcn/button.tsx                    # the placeholder

Disallowed: the registry's button stays in the layer and both pieces are layered over it, which
leaves a standalone registry component that no consumer should render.
  ui/base/src/components/buttons/BaseButton.tsx    # wraps the registry's button
  ui/base/src/components/buttons/legacy/Button.tsx        # wraps it again
  ui/base/src/shadcn/button.tsx                    # the registry's button, edited
```

## A Group Re-Exports or Wraps the Primitives It Owns

- **A group under `src/components/<group>/` exposes each generated primitive it owns from a file of
  its own: one PascalCase file per primitive, named in the group's barrel.**
- **A primitive the package exposes as the vendored file defines it is a file whose entire content
  is the re-export.**
- **A primitive the package adds variations to is a wrapper in that same file, under "A Wrapper
  Sets, Never Reverses" below.**
- **The group is exported as `./components/<group>`.**
- **No generated file moves into a group, and no group holds a copy of a component whose generated
  file still stands: each component has one implementation, the vendored file or the owned one.**

```text
ui/base/src/
├── components/
│   └── dialogs/
│       ├── Dialog.tsx           # export { Dialog } from '../../shadcn/dialog';
│       ├── DialogContent.tsx    # export { DialogContent } from '../../shadcn/dialog';
│       └── index.ts             # names both, beside the group's own components
└── shadcn/
    └── dialog.tsx
```

```tsx
// src/shadcn/dialog.tsx, as the CLI wrote it.
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';

export const Dialog = (props: ComponentProps<typeof DialogPrimitive.Root>) => (
  <DialogPrimitive.Root {...props} />
);
```

```tsx
// src/components/dialogs/Dialog.tsx

// Correct: the file holds the re-export and nothing else, so the vendored file stays the one
// implementation and a refresh reaches every consumer.
export { Dialog } from '../../shadcn/dialog';

// Disallowed: the generated component copied into the group while src/shadcn/dialog.tsx still
// stands, so the component has two implementations and a refresh reaches only one of them.
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';

export const Dialog = (props: ComponentProps<typeof DialogPrimitive.Root>) => (
  <DialogPrimitive.Root {...props} />
);
```

### A Wrapper Sets, Never Reverses

- **A wrapper adds the package's variations to a vendored component: a renamed or added prop, a
  variant, a class the registry does not set.**
- **The group's PascalCase file for that primitive imports the generated component under a
  `Generated` prefix and renders it with the variation applied.**
- **A wrapper never undoes what the registry's component sets.**
- **Where layering would mean reversing a registry class or behavior, the fix is an in-place edit of
  the vendored file, or ownership where an in-place edit does not reach.**
- **Why a wrapper exists rather than an edit of the generated file is true of every wrapper, so it
  is stated here and in no wrapper's JSDoc block, per
  `.rule-library/code-quality/style/commenting/jsdoc/applications/components.md`.**
- Nothing checks that a wrapper only sets; review holds it.

```tsx
// src/components/composer/Textarea.tsx
import type { ComponentProps, FC } from 'react';

import { Textarea as GeneratedTextarea } from '../../shadcn/textarea';

export interface TextareaProps extends ComponentProps<typeof GeneratedTextarea> {
  readonly isConversation?: boolean;
}

// Correct: the wrapper sets the conversation type size, and the registry's competing `md:text-sm`
// was removed from src/shadcn/textarea.tsx in place, with a ledger entry.
export const Textarea: FC<TextareaProps> = ({ isConversation, ...props }) => (
  <GeneratedTextarea
    {...props}
    className={cn(isConversation && 'conversation-text', props.className)}
  />
);

// Disallowed: the wrapper adds `md:conversation-text` only to cancel the registry's `md:text-sm`
// at the same breakpoint, so the field's type size depends on two files fighting.
export const Textarea: FC<TextareaProps> = ({ isConversation, ...props }) => (
  <GeneratedTextarea
    {...props}
    className={cn(isConversation && 'conversation-text md:conversation-text', props.className)}
  />
);
```

```tsx
// Correct: the wrapper renames the generated flag, which sets the package's interface over the
// registry's without undoing anything the registry's component does.
// src/components/disclosures/AccordionTrigger.tsx
import type { ComponentProps, FC } from 'react';

import { AccordionTrigger as GeneratedAccordionTrigger } from '../../shadcn/accordion';

export interface AccordionTriggerProps extends Omit<
  ComponentProps<typeof GeneratedAccordionTrigger>,
  'showChevron'
> {
  readonly isChevronVisible?: boolean;
}

export const AccordionTrigger: FC<AccordionTriggerProps> = ({ isChevronVisible, ...props }) => (
  <GeneratedAccordionTrigger {...props} showChevron={isChevronVisible} />
);

// Disallowed: the same rename made in the generated file, which changes the component's props in
// place, so every refresh has to carry the rename against the registry's `showChevron` by hand.
// src/shadcn/accordion.tsx
export const AccordionTrigger = ({
  children,
  isChevronVisible = true,
  ...props
}: ComponentProps<typeof AccordionPrimitive.Trigger> & { isChevronVisible?: boolean }) => (
  <AccordionPrimitive.Trigger {...props}>
    {children}
    {isChevronVisible && <ChevronDownIcon />}
  </AccordionPrimitive.Trigger>
);
```

## Refreshing a Vendored Component

A refresh of a vendored component runs in this order:

1. **`shadcn add <name> --diff`, run from `ui/base`, shows what the registry's version differs by
   from the file in the layer.** It writes nothing.
2. **The registry's changes are merged into the file by hand.**
   - **Every hunk on the package's side is kept only where the ledger lists it or a lint or
     committed rule asks for it; any other is recorded if it qualifies as an in-place edit, and
     otherwise moves into a wrapper or makes the component owned.**
3. **The parity spec of each wrapper over the file, which pins that the wrapper still reaches the
   generated prop it maps, runs after the merge, so a prop the registry renamed or removed fails
   there rather than at a consumer.**

- **A refresh never runs `shadcn add --overwrite` or `shadcn init --reinstall`: both write the
  registry's files over the layer, which drops every recorded edit and replaces each placeholder
  with a standalone copy.**
- **Answer no when an add of another item asks before replacing a file the item lists among its
  registry dependencies.** That file is refreshed on its own through the steps above.

```bash
# Correct: the registry's textarea is compared against the vendored file, and nothing is written.
yarn exec shadcn add textarea --diff

# Disallowed: the registry's textarea is written over the vendored file, and its recorded edits go
# with it.
yarn exec shadcn add textarea --overwrite
```
