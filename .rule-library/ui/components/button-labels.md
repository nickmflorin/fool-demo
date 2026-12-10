---
description:
  "A button, icon button or call-to-action link's English label is Title Case and a short
  verb-and-object phrase with no article, as in Save Changes"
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

<!-- cspell:ignore Artikel hinzufügen Ajouter -->

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/button-labels.md -->

# Button Labels

Write the English label of every button, icon button and call-to-action link in Title Case, as a
short verb-and-object phrase with no article.

- **A button label** is the text a button shows: a `Button`, a native `button`, an icon button's
  visible text, and an app component that wraps one of them.
- **A call-to-action link** is a link that acts or navigates as the next step of the page, such as a
  `Button` rendering a link with `asChild`, and its label is held to the same requirement.
- **The casing is Title Case as `docs/wiki/practices/ui/components/menu-item-labels.md` defines
  it**: which words are capitalized, which stay lowercase, and why a fixed-casing word keeps its
  casing.
- **The label is a verb followed by its object**, such as `Save Changes`, `Add Item` and
  `Open Order`.
- **No article leads or sits inside the label**: never `a`, `an` or `the`, so `Add an Item` becomes
  `Add Item`.
- **A label that has no object is the bare verb**, such as `Cancel` and `Retry`.
- **The requirement reaches the English (`en`) string alone.** Every other locale in a content
  dictionary follows its own language's casing and phrasing convention.
- **The label is the text the element shows**: the `en` entry of the content dictionary the element
  reads, or a literal the element renders directly.
- **An `aria-label`, a heading, a tooltip and a menu item's label are outside this rule.** A menu
  item's label is `docs/wiki/practices/ui/components/menu-item-labels.md`.

```typescript
// Correct: a verb and its object in Title Case with no article, and the other locales keep their
// own phrasing.
const order = {
  addItem: t({
    de: 'Artikel hinzufügen',
    en: 'Add Item',
    fr: 'Ajouter un article',
  }),
  cancel: t({ en: 'Cancel' }),
  openOrder: t({ en: 'Open Order' }),
};

// Disallowed: sentence case, an article, and Title Case forced onto a locale that does not use it.
const order = {
  addItem: t({
    de: 'Artikel hinzufügen',
    en: 'Add an item',
    fr: 'Ajouter Un Article',
  }),
  cancel: t({ en: 'cancel' }),
  openOrder: t({ en: 'Open the Order' }),
};
```

```tsx
// Correct: a label the button renders directly is a verb and its object in Title Case.
<Button onClick={save}>Save Changes</Button>;

// Disallowed: the same label in sentence case, and with an article.
<Button onClick={save}>Save the changes</Button>;
```

## Applying the Convention

- Sentence-case and article-bearing button labels already in the frontends convert when a change
  edits them, never in a sweep.
- An edit to a content dictionary converts the button labels it adds or changes, never the rest of
  the file.
