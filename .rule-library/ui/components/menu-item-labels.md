---
description:
  'A menu item label is written in Title Case in English, every major word capitalized, never in
  sentence case'
paths:
  - '<frontend-workspace>/**/*.tsx'
  - '<ui-workspace>/**/*.tsx'
  - '<frontend-workspace>/**/*.content.ts'
  - '<ui-workspace>/**/*.content.ts'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  text: ['string']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.copy']
  - type: 'hold'
---

<!-- cspell:ignore Transkript herunterladen Télécharger -->

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/menu-item-labels.md -->

# Menu Item Labels

Write every menu item's English label in Title Case, never in sentence case.

- **A menu item** is any entry a menu lists: a `DropdownMenuItem`, `DropdownMenuCheckboxItem`,
  `DropdownMenuRadioItem` or `DropdownMenuSubTrigger`, a `MenuListItem` or an entry `MenuItems`
  renders, a context menu or menubar item, and an app component that wraps one of them.
- **Title Case capitalizes the first word, the last word and every major word**: the nouns, verbs,
  adjectives, adverbs and pronouns, a possessive name included.
- **Minor words stay lowercase unless they are first or last**: the articles (`a`, `an`, `the`), the
  short conjunctions (`and`, `but`, `or`, `nor`, `for`, `so`, `yet`) and the prepositions of four
  letters or fewer (`as`, `at`, `by`, `from`, `in`, `into`, `of`, `off`, `on`, `onto`, `to`, `up`,
  `with`).
- **A word with a fixed casing keeps it**: a product name, an acronym and an identifier are written
  as they are spelled everywhere else.
- **The requirement reaches the English (`en`) string alone.** Every other locale in a content
  dictionary follows its own language's casing convention.
- **The label is the text the menu item shows**: the `en` entry of the content dictionary the item
  reads, or a literal the item renders directly.

```typescript
// Correct: every major word is capitalized, the minor word inside a label stays lowercase, and the
// other locales keep their own casing.
const room = {
  downloadTranscript: t({
    de: 'Transkript herunterladen',
    en: 'Download Transcript',
    fr: 'Télécharger la transcription',
  }),
  endSession: t({ en: 'End Session' }),
  moveToTheTop: t({ en: 'Move to the Top' }),
  viewLarderJanesProfile: t({ en: "View Larder Jane's Profile" }),
};

// Disallowed: the English labels are in sentence case, and Title Case is forced onto a locale that
// does not use it.
const room = {
  downloadTranscript: t({
    de: 'Transkript herunterladen',
    en: 'Download transcript',
    fr: 'Télécharger La Transcription',
  }),
  endSession: t({ en: 'End session' }),
  moveToTheTop: t({ en: 'Move To The Top' }),
  viewLarderJanesProfile: t({ en: "View Larder Jane's profile" }),
};
```

```tsx
// Correct: a label the menu item renders directly is in Title Case.
<DropdownMenuItem onSelect={exportNotes}>Export Notes</DropdownMenuItem>;

// Disallowed: the same label in sentence case.
<DropdownMenuItem onSelect={exportNotes}>Export notes</DropdownMenuItem>;
```

## Applying the Convention

- The sentence-case menu labels already in the frontends, such as the session dropdown menu's
  `Download transcript` and `Item profile`, convert when a change edits them, never in a sweep.
- An edit to a content dictionary converts the menu item labels it adds or changes, never the rest
  of the file.
- A string that is not a menu item's label, such as a heading, a tooltip or an `aria-label`, is
  outside this rule, and a button's label is `docs/wiki/practices/ui/components/button-labels.md`.
