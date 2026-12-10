<!-- Generated from .rule-library/code-quality/react/content-dictionaries.md by `yarn rules:build` — edit the library file, never this one. Rule body: d4c22798a85d -->

# Content Dictionaries

A frontend's copy lives in one intlayer dictionary, `app/root.content.ts`, whose key is `root`. Text
specific to a domain sits under a section named for the domain, and every other text sits at its top
level. A UI package places its dictionaries otherwise, at the foot of this page, and names its keys
the same way.

## A Key Names What Its Text Says
- **Name every key for what it says, specifically enough that it would still be clear with its section removed.**
- **A section groups copy for the reader of the file; it never finishes a key's meaning.**
- **A key represents what its text says, its words, never the place the text is used or what it is used for**: the same word read in a breadcrumb, a badge and a heading is one entry.
- **A text of six words or fewer takes the camelCase of its English words as its key.**
- **A longer text (a sentence past six words, a paragraph) may take a shorter key that still represents its words or what it communicates**, never where or how it is used.
- **A key therefore never names a slot, an element or a role in the interface**: no `…Title`, `…Label`, `…Heading`, `…Description`, `…Body`, `…Button`, `…Placeholder`, `…Hint`, `…Toast` or `…Action`, and no prefix naming the surface (`revokeDialogTitle`, `navLabel`, `triggerLabel`), unless that word is part of what the text says.
- **Where one English text carries two meanings that translate differently, each entry's key adds a word for its meaning, never for its place.**
- **Text that surrounds a value is one entry with a placeholder**, never a prefix and a suffix.

## A Domain's Section Holds Only Its Own Text
- **Only text specific to a domain sits under that domain's section.**
- **Text that is not specific to the domain sits at the top level under its own words, even where one domain is its only reader today.**
- **The test: the text names the domain's subject, or says something true only of it.**
- **A word no domain owns (`You`, `Breadcrumb`, `Cancel`) is declared once, at the top level of the root, and every reader uses that entry.**
- **A section never carries its own copy of a general word**, and no other dictionary declares one the root already holds.

## Read the Root Dictionary by Its Literal Key
- **The key passed to `useIntlayer('root')` and `getIntlayer('root')` is always a string literal**, and a shared component never takes a dictionary key as a prop.
- **Each frontend reads its root dictionary through readers built on that literal call.**

## Older Copy Converts When a Change Touches It
- **No dictionary beside a component, in a group or beside a route is swept**, and each moves when a change already edits it or reads it.
- **A dictionary of twelve keys or fewer moves whole into the root**, and its file is deleted.
- **A larger dictionary gives up only the keys the change adds or reads**; the rest stay until a later change reaches them.
- **A key that moves takes all its readers with it**, so every other component reading it switches to the root in the same change and the word is never defined in two places.
- **A key a change adds or moves takes the name and the place the two sections above set.**
- **New copy is never added to a dictionary outside the root.**

## A UI Package Keeps Its Dictionaries Beside Their Readers
- **A dictionary read by one component sits beside it, in the same folder, named `[Component].content.ts`.**
- **A dictionary read by several components in one group folder sits at that group's root, named `<group>.content.ts`.**
- **A dictionary read by components across one feature sits at the root of the feature's `components/`, named `<domain>.content.ts`.**
- **A `content/`, `i18n/`, `locales/` or `dictionaries/` folder that gathers a package's dictionaries is disallowed, as is a dictionary under `lib/`**, because each puts the copy where none of its readers are.
- **A UI package's keys are named and placed as the root's are**: each key is its text's words, per _A Key Names What Its Text Says_, and a section inside a package dictionary holds only text specific to its domain, per _A Domain's Section Holds Only Its Own Text_.
- **`@ui/base` gains no dictionary, so no `*.content.ts` file is added under `ui/base/`.**
- **This section still places the dictionaries `@ui/base` already has, and every other UI package's.**

Full rule: .rule-library/code-quality/react/content-dictionaries.md
