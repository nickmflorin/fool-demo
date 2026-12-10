<!-- Rule-sync: cb00141c9c1e -->

# Generated Components Live Only in `@ui/base`

This page argues why `@ui/base` is the one workspace a code generator writes into, and how it holds
what the generator writes, so that the next generation lands where nothing depends on it. The rule
does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

## Content

The generator is the shadcn CLI, which writes component source from a registry into a package. What
it writes belongs to the registry as much as to the package: the registry keeps changing its
version, and the package keeps needing its own. The CLI does not merge the two. It asks before it
replaces a file and replaces it whole when told to, so the package decides how far each component
departs from the registry, and refreshes it by reading the registry's changes and merging them by
hand. Every component therefore sits in one of two modes: vendored, where the CLI's file stays the
implementation and carries small edits the package records, or owned, where the package writes the
component itself and the CLI's file becomes an empty placeholder.

Keeping a generated layer is a cost worth paying once. `@ui/base`, at `ui/base`, pays it, and is the
only workspace a generator writes components into and the only one that exposes generated components
or primitives. No other UI package and no frontend runs the CLI, keeps a `components.json` or holds
a generated layer. A component another workspace wants from the registry is generated into
`@ui/base` and reaches that workspace through the component group that owns it: a component group is
a folder under `src/components/`, exported under its own key, that a consumer imports one kind of
component from, such as every dialog.

That `@ui/base` alone holds a generated layer is a convention, and nothing enforces it. No check
fails when another workspace gains a `components.json` or a generated folder; review is what holds
the line. The rest of this page sets how `@ui/base` holds the layer it does have, and each
requirement on it names its own enforcement or says it has none.

## Only `@ui/base` Holds the Generated Layer

A generated layer is expensive to keep: a manifest, a registry dependency, and a re-export in a
component group for every primitive a consumer reaches. A second workspace holding one pays all of
it again and, worse, holds a second copy of primitives the first already has, each regenerated on
its own schedule and drifting from the other. The package every workspace already renders from is
the one place the registry's components are reconciled with the design system, so a component
another workspace wants is generated there once and exported through the group that owns it.

The manifest is the tell. `components.json` is what makes a directory a CLI target, so a workspace
without one cannot be written into by accident, and one with one has begun a second layer.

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

The CLI writes into `ui/base/src/shadcn/`, beside `components/`, `features/` and `lib/`, and named
for the generator rather than `src/components/ui/`. Two things follow from the placement:

- **A reader can tell what is generated from where it sits.** A folder named for the generator says
  that its files come from the registry and are rewritten from it. A folder called `ui` inside
  `components/` says nothing a reader can use, and sits among the folders the package writes by
  hand, so the boundary between the two is invisible.
- **The manifest targets it**, so a fresh generation lands in that folder and nowhere else, and
  nothing written by hand is in the path of the next one. In `ui/base/components.json` that is the
  `ui` alias.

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

The layer holds two kinds of file and nothing else: the files the CLI generates, carrying the
in-place edits a vendored component allows, and a hand-written placeholder at the CLI's own path for
each component the package owns. Both are set out under the two modes below. Keeping placeholders in
the layer is what keeps the CLI from writing a standalone copy of a component the package owns, and
a generated file that uses such a sibling, as an alert dialog uses the button, imports the package's
component at its own path.

Nothing enforces the folder or the alias; the CLI follows whatever the manifest says, so the
manifest is the one line to read in review.

## No Export Reaches the Generated Layer

No key in `ui/base/package.json`'s `exports` map targets `src/shadcn/`, so a consumer reaches a
generated primitive only through the component group that owns it. A generated file exported under
its own key is a public surface the registry decides: the next regeneration can rename a prop, add a
component or split a file, and every consumer importing that key follows wherever the registry went.
Nothing checks the map for this; a key into `src/shadcn/` is caught by reading the diff.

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

A registry component has one implementation, and one entry point that its variations centralize
around: the group's PascalCase file, which re-exports it or wraps it. What differs is whose file the
implementation is. Two modes exist:

1. **Vendored**: the CLI's file in `src/shadcn/` is the implementation, carrying small edits the
   package records, and it is the default
2. **Owned**: the package writes the implementation under `src/components/<group>/`, and the CLI's
   file becomes a placeholder that re-exports it

| Mode     | Its one implementation                              | What `src/shadcn/<name>.tsx` holds               |
| -------- | --------------------------------------------------- | ------------------------------------------------ |
| Vendored | The CLI's file in `src/shadcn/`                     | The CLI's file, with its recorded in-place edits |
| Owned    | The package's own file in `src/components/<group>/` | A placeholder that exports nothing               |

Vendored is the default because it keeps the registry's version close: a refresh is a merge of a
file that mostly matches. Owned is the exception because it gives that up, and earns its place only
where the registry's single component is the wrong shape for the package.

### A Vendored Component Is Edited in Place

A wrapper can set what the registry left open, but it cannot take out what the registry put in. A
class the registry sets that conflicts with the package's styling, a default the package needs
otherwise, an import a committed rule rewrites: each of these is one line in the generated file, and
anything a wrapper did instead would be a second rule undoing the first. So a small edit that
changes neither the component's structure nor its props is made in the generated file itself:

- removing or changing a registry class that conflicts with the package's styling
- changing a default value
- changing an import
- a fix an ESLint rule or a committed rule asks for, such as the conversion to named imports
  [Named Imports](../../../code-quality/react/named-imports.md) asks for whenever a change edits the
  file

The line falls at the props and the structure. A renamed, added or removed prop is the package's
interface, which a wrapper states over the registry's without undoing anything, and which the lint
configuration checks only outside the layer: the boolean-prop naming rule is turned off for
`src/shadcn/`, and the wrapper applies the package's form. An edit that splits the component or
rewrites its structure is no longer small, and makes the component owned.

A generated component keeps the destructure and the spread position its generator writes, as the
`({ className, ...props })` below does, and [Spread Order](../../../code-quality/spread-order.md)
binds the wrappers written around it.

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

#### Recording an In-Place Edit

An edit in a generated file has to survive the next refresh, and a refresh is a merge read off a
diff: every hunk on the package's side looks the same, whether it is a decision the package made or
a slip nobody meant. Something outside the file has to say which hunks are decisions. That is
`ui/base/shadcn-edits.json`, the ledger: one JSON object keyed by the generated file's path relative
to `src/shadcn/`, each key holding an array of entries with an `edit` and a `why`. An entry lands in
the change that makes the edit and leaves in the change that removes it, and the ledger is created
with its first entry.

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

Two other places were weighed and refused:

- **A comment at the edit**: a comment in a node file is banned outside three exemptions,
  [Comments and Deferred Work](../../../code-quality/style/commenting/comments.md) sets, and none of
  them reaches it. A comment saying what a line no longer holds is also history, which that page
  rules out separately.
- **A reference page**: the reference wiki describes what spans declarations and drops detail about
  a single one, so a list of per-file class edits is exactly what its sweep removes.

A lint or committed-rule fix is not recorded, because the rule that asked for it asks again after
the merge; recording it would bury the decisions among edits that need none. The ledger is a record
of intent, not a copy of the code: the file holds the edit, and the ledger holds that the edit is
deliberate and why, which nothing in the file states. Nothing checks one against the other. The
refresh's diff puts every hunk in front of the reader, and review matches each against the ledger.

### An Owned Component Leaves a Placeholder

Some registry components are the wrong shape for the package, and an edit of a few lines will not
fix that. A component is owned in two cases:

- **It has to be split into parts the registry's single component cannot express.** A registry
  button that the package needs as a shapeless base control, with a button drawn over it, is the
  case. Editing the registry's button and pointing both parts at it would leave a standalone
  registry component in the layer that no consumer should render.
- **Layering over it would mean reversing its classes or behavior**, beyond what an in-place edit
  fixes. A component the package would have to fight at every turn is a component the package should
  write.

The package writes an owned component under `src/components/<group>/`, where every rule for its own
components binds it. The CLI still writes a registry item's files to its own path wherever none
exists, so `src/shadcn/<name>.tsx` stays, as a hand-written placeholder whose whole content is
`export {};`. A generated file that uses the item imports the owned component at its own path, so an
import through the placeholder fails to compile, and the placeholder appears in no `exports` key. A
lint restriction on the placeholder's path reports an import the CLI writes into a new generated
file, or one an accepted overwrite recreates, and its author rewires it onto the owned component. A
generated dialog that uses the button therefore renders the package's button.

The placeholder's path is the CLI's own, extension included, because that is the one path the CLI
checks. Adding an item writes each file it lists, and its registry dependencies' files, to
`<ui alias>/<item>.tsx`; where a file already sits there, the CLI asks before replacing it and keeps
it on the default answer. A placeholder at that path is therefore never replaced by accident. A
placeholder anywhere else, `button.ts` beside the CLI's `button.tsx`, leaves the CLI's path free,
and the next add of an item that depends on the button writes the registry's standalone button
there. An owned component has no ledger entry: it is the package's code, and the registry's version
of it is read for reference only.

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

A component group under `src/components/<group>/` exposes each generated primitive it owns from a
file of its own (one PascalCase file per primitive, named in the group's barrel), and the group is
exported as `./components/<group>`. The group is where a consumer looks for a dialog, so a generated
dialog appears there beside the dialogs the package writes itself, under the same naming as every
other component file. A primitive the package exposes as the vendored file defines it takes a file
whose whole content is the re-export; one the package adds variations to takes a wrapper in that
same file, under _A Wrapper Sets, Never Reverses_ below.

No generated file moves into the group, and no group holds a copy of a component whose generated
file still stands. A copy beside the vendored file gives the component two implementations: a
refresh merges the registry's changes into one of them, and the two drift apart with nothing to say
which is current. Where the package genuinely needs its own implementation, that is ownership, and
the generated file gives way to a placeholder rather than staying beside the copy. A one-line
re-export is the smallest thing that puts a vendored primitive in the group, and a wrapper is the
smallest thing that does the same while adding to it. Nothing checks that a group's file is a
re-export or a wrapper rather than a copy; review does.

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

A wrapper adds the package's variations to a vendored component: a renamed or added prop, a variant,
a class the registry does not set. The group's PascalCase file for that primitive imports the
generated component under a `Generated` prefix, so a reader of the wrapper can tell the registry's
component from the package's at every use, and renders it with the variation applied.

What a wrapper never does is undo the registry. A class added only to cancel one the registry sets
makes the component's appearance the outcome of two files contending, which neither file shows and a
refresh can silently break: the registry changes its class, and the cancellation no longer matches.
Where layering would mean reversing a registry class or behavior, the fix is in the vendored file,
as an in-place edit, or, where an in-place edit does not reach, ownership. Nothing checks that a
wrapper only sets; review does.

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

Why a wrapper exists rather than an edit of the generated file is the same for every wrapper, which
is why it is stated here and in no wrapper's JSDoc block. A block that explains it restates this
page once per wrapper, and every copy is one more place to keep true when the CLI's behavior
changes; [Components](../../../code-quality/style/commenting/jsdoc/applications/components.md) holds
a component's block to the why that is the component's own.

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

A refresh is where the two modes pay off. A vendored file carries the registry's version plus a
recorded set of edits, so taking the registry's changes is a merge whose every hunk can be judged;
an owned component is the package's code, and its placeholder is not refreshed at all. A refresh of
a vendored component runs in three steps:

1. **Diff**: `shadcn add <name> --diff`, run from `ui/base`, shows what the registry's version
   differs by from the file in the layer, and writes nothing.
2. **Merge**: the registry's changes are merged into the file by hand. A hunk on the package's side
   is kept where the ledger lists it or a lint or committed rule asks for it. Any other is recorded
   if it qualifies as an in-place edit, and otherwise moves into a wrapper or makes the component
   owned.
3. **Parity spec**: the spec of each wrapper over the file, which pins that the wrapper still
   reaches the generated prop it maps, runs after the merge. A prop the registry renamed or removed
   then fails there, in the package, rather than at a consumer that passes the package's name for
   it.

```bash
# Correct: the registry's textarea is compared against the vendored file, and nothing is written.
yarn exec shadcn add textarea --diff

# Disallowed: the registry's textarea is written over the vendored file, and its recorded edits go
# with it.
yarn exec shadcn add textarea --overwrite
```

The two commands that write the registry's files wholesale are never part of a refresh.
`shadcn add --overwrite` and `shadcn init --reinstall` both replace what the layer holds with the
registry's version, which drops every recorded edit and turns each placeholder back into a
standalone copy of the component the package owns. The quieter route to the same loss is an add of
another item: an item lists the files it depends on, and the CLI asks before replacing each that
already exists. The answer to that question is no, and the dependency is refreshed on its own,
through the steps above. Nothing enforces any of this; the diff in review shows a wholesale rewrite
of a vendored file, or a placeholder turned back into a component, at a glance.
