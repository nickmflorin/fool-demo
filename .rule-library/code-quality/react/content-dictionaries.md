---
description:
  "A frontend's copy lives in its root dictionary, under keys named for the text's own words and
  never for where it is used, with only a domain's own text in its section, and is read by the
  literal key; a dictionary or a key a change touches converts; a UI package keeps its dictionaries
  beside the components that read them"
paths:
  - '**/*.content.<typescript>'
  - '**/components/**/*.tsx'
  - '**/features/**/*.tsx'
  - '**/routes/**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.copy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/content-dictionaries.md -->

# Content Dictionaries

A frontend's copy lives in one intlayer dictionary, `app/root.content.ts`, whose key is `root`. Text
specific to a domain sits under a section named for the domain, and every other text sits at its top
level. A UI package places its dictionaries otherwise, at the foot of this page, and names its keys
the same way.

```typescript
// Correct: a general word once at the top level, and a domain's copy under its section.
const rootContent = {
  content: {
    breadcrumb: t({ en: 'Breadcrumb' }),
    orders: {
      newOrder: t({ en: 'New order' }),
      noOrdersFromCustomer: t({ en: 'This customer has not placed an order yet.' }),
    },
    you: t({ en: 'You' }),
  },
  key: 'root',
} satisfies Dictionary;

// Disallowed: each component's dictionary declares its own copy, so `you` is declared, and
// translated, twice.
const cartContent = {
  content: { you: t({ en: 'You' }) },
  key: 'cart',
} satisfies Dictionary;

const orderListContent = {
  content: { newOrder: t({ en: 'New order' }), you: t({ en: 'You' }) },
  key: 'order-list',
} satisfies Dictionary;
```

## A Key Names What Its Text Says

- **Name every key for what it says, specifically enough that it would still be clear with its
  section removed.**
- **A section groups copy for the reader of the file; it never finishes a key's meaning.**

```text
Correct: each key says what it holds on its own.
  orders.noOrdersFromCustomer
  orders.orderNotFound
  customers.ourCustomers

Disallowed: each key means something only beside its section, and collides with the next domain's.
  orders.empty
  orders.notFound
  customers.kicker
```

- **A key represents what its text says, its words, never the place the text is used or what it is
  used for**: the same word read in a breadcrumb, a badge and a heading is one entry.

```text
Correct: the key is the text.
  orders.orders                 Orders
  shipped                       Shipped
  refunds.seeYourNewRefunds     See Your New Refunds

Disallowed: the key is where the text happens to be shown, or what it is shown for.
  orders.ordersCrumb            Orders
  orders.shippedOrderBadge      Shipped
  refundsTitle                  See Your New Refunds
```

- **A text of six words or fewer takes the camelCase of its English words as its key.**
- **A longer text (a sentence past six words, a paragraph) may take a shorter key that still
  represents its words or what it communicates**, never where or how it is used.

```text
Correct: the shorter key keeps to what the sentence says.
  foxOverLog      A fox jumped over a log and swamp in the lake and then went to dry himself off.

Disallowed: the shorter key names the element the sentence fills.
  storyParagraph  A fox jumped over a log and swamp in the lake and then went to dry himself off.
```

- **A key therefore never names a slot, an element or a role in the interface**: no `…Title`,
  `…Label`, `…Heading`, `…Description`, `…Body`, `…Button`, `…Placeholder`, `…Hint`, `…Toast` or
  `…Action`, and no prefix naming the surface (`revokeDialogTitle`, `navLabel`, `triggerLabel`),
  unless that word is part of what the text says.

```text
Correct: the keys are the words, and `title` is a word the second text says.
  revokeAccess         Revoke access
  title                Title

Disallowed: the keys name the dialog and the slot the text fills.
  revokeDialogTitle    Revoke access
  titleLabel           Title
```

- **Where one English text carries two meanings that translate differently, each entry's key adds a
  word for its meaning, never for its place.**

```tsx
// Correct: the noun and the verb translate differently, and each key names its meaning.
recordNoun: t({ en: 'Record', ja: '記録' }),
recordVerb: t({ en: 'Record', ja: '録音する' }),

// Disallowed: each key names where its meaning is shown, so a third place adds a third entry.
recordHeading: t({ en: 'Record', ja: '記録' }),
recordButton: t({ en: 'Record', ja: '録音する' }),
```

- **Text that surrounds a value is one entry with a placeholder**, never a prefix and a suffix.

```tsx
// Correct: one entry, and each language places the name where its grammar wants it.
connectingTo: t({ en: 'Connecting to {name}…', ja: '{name}に接続中…' }),

// Disallowed: two entries, whose Japanese halves are '' and 'に接続中…'.
connectingToPrefix: t({ en: 'Connecting to', ja: '' }),
connectingToSuffix: t({ en: '…', ja: 'に接続中…' }),
```

## A Domain's Section Holds Only Its Own Text

- **Only text specific to a domain sits under that domain's section.** A domain is a subject of the
  product, not necessarily a feature, and sections nest as deep as the subjects do:
  `orders.refunds.newRefund`.
- **Text that is not specific to the domain sits at the top level under its own words, even where
  one domain is its only reader today.**
- **The test: the text names the domain's subject, or says something true only of it.**

```text
Correct: 'New refund' names the domain's subject, and 'New' sits at the top level.
  orders.refunds.newRefund    New refund
  new                         New

Disallowed: nothing in 'New' is specific to orders or refunds.
  orders.refunds.new          New
```

- **A word no domain owns (`You`, `Breadcrumb`, `Cancel`) is declared once, at the top level of the
  root, and every reader uses that entry.**
- **A section never carries its own copy of a general word**, and no other dictionary declares one
  the root already holds.

```typescript
// Correct: one declaration, read by the order page and by the invoice page alike.
const content = {
  orders: { thisOrderIsNoLongerAvailable: t({ en: 'This order is no longer available' }) },
  you: t({ en: 'You' }),
};

// Disallowed: the same word under two sections, which drift apart the first time one is edited.
const content = {
  invoices: { you: t({ en: 'You' }) },
  orders: { you: t({ en: 'You' }) },
};
```

## Read the Root Dictionary by Its Literal Key

- **The key passed to `useIntlayer('root')` and `getIntlayer('root')` is always a string literal**,
  and a shared component never takes a dictionary key as a prop. The build's dictionary purge and
  field minification skip a call whose key is a variable, so the fields it reads are stripped or
  renamed in a production build while development renders them correctly.

```tsx
const dictionary = 'root';

// Correct: the literal key is visible to the build, so every field it reads survives.
const content = useIntlayer('root');

// Disallowed: the build cannot see which dictionary this reads, so a production bundle renders
// nothing where development renders the text.
const content = useIntlayer(dictionary);
```

- **Each frontend reads its root dictionary through readers built on that literal call.** Which
  reader renders which copy is `.rule-library/code-quality/react/prefer-content-text.md`.

## Older Copy Converts When a Change Touches It

Dictionaries beside components, in groups and beside routes predate this layout, and keys named for
their place or placed under a domain they are not specific to predate the two sections above.

- **No dictionary beside a component, in a group or beside a route is swept**, and each moves when a
  change already edits it or reads it.
- **A dictionary of twelve keys or fewer moves whole into the root**, and its file is deleted.
- **A larger dictionary gives up only the keys the change adds or reads**; the rest stay until a
  later change reaches them.
- **A key that moves takes all its readers with it**, so every other component reading it switches
  to the root in the same change and the word is never defined in two places.
- **A key a change adds or moves takes the name and the place the two sections above set.** An
  existing key converts when a change edits its entry or moves it, with every reader following the
  rename in that change, and no key is renamed in a sweep.
- **New copy is never added to a dictionary outside the root.**

```text
Correct: the change reads a key from a large dictionary, so that key moves, renamed for its words,
with every reader.
  routes/invoices/_index.content.ts    loses heading: 'Saved invoices'
  root.content.ts                      gains invoices.savedInvoices
  every component reading heading      reads invoices.savedInvoices

Disallowed: the key is copied into the root and left behind, so it is now defined twice.
  routes/invoices/_index.content.ts    keeps heading: 'Saved invoices'
  root.content.ts                      gains invoices.savedInvoices
```

## A UI Package Keeps Its Dictionaries Beside Their Readers

A UI package has no root layout and ships to several applications, so its copy sits as close as
possible to what reads it:

| The copy is read by                    | The dictionary sits                        | Named                    |
| -------------------------------------- | ------------------------------------------ | ------------------------ |
| One component                          | Beside it, in the same folder              | `[Component].content.ts` |
| Several components in one group folder | At that group's root                       | `<group>.content.ts`     |
| Components across one feature          | At the root of the feature's `components/` | `<domain>.content.ts`    |

- **A dictionary read by one component sits beside it, in the same folder, named
  `[Component].content.ts`.**
- **A dictionary read by several components in one group folder sits at that group's root, named
  `<group>.content.ts`.**
- **A dictionary read by components across one feature sits at the root of the feature's
  `components/`, named `<domain>.content.ts`.**

```text
Correct: each of the package's dictionaries is one step from what reads it.
  src/features/billing/components/PastDueAlert.content.ts
  src/features/billing/components/cards/subscription-cards.content.ts

Disallowed: the package's dictionaries gathered where none of their readers are.
  src/content/billing.content.ts
  src/lib/billing/content.ts
```

- **A `content/`, `i18n/`, `locales/` or `dictionaries/` folder that gathers a package's
  dictionaries is disallowed, as is a dictionary under `lib/`**, because each puts the copy where
  none of its readers are.
- **A UI package's keys are named and placed as the root's are**: each key is its text's words, per
  _A Key Names What Its Text Says_, and a section inside a package dictionary holds only text
  specific to its domain, per _A Domain's Section Holds Only Its Own Text_.
- **`@ui/base` gains no dictionary, so no `*.content.ts` file is added under `ui/base/`.** The copy
  a new `@ui/base` component needs is written in the frontend's own dictionary, and the component
  takes it as props, per `.rule-library/workspaces/ui/base/localization-library-independence.md`.
- **This section still places the dictionaries `@ui/base` already has, and every other UI
  package's.**

```text
Disallowed: a new dictionary beside a component in the shared package.
  ui/base/src/components/feedback/EmptyState.content.ts

Correct: the frontend's own dictionary holds the copy, and its component passes it down.
  apps/storefront/app/root.content.ts
```
