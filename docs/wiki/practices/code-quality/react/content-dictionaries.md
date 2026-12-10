<!-- Rule-sync: d4c22798a85d -->

# Content Dictionaries

This page argues where a frontend's intlayer copy lives, how its keys are named, and why: in one
root dictionary, under keys named for the text's own words, read by a literal key, with the older
per-component dictionaries and keys converting as changes reach them. A UI package is the exception,
and the page closes on it. The rule does not reach a test file: a `*.test.*` or `*.spec.*` file is
outside it.

## Intlayer Leaves a Dictionary's Location Open

intlayer resolves a dictionary by its key. It reads every `*.content.ts` under the `contentDir`
entries a workspace's `intlayer.config.ts` names, and a component asks for copy with
`useIntlayer('root')`, naming the key and nothing about where the file is. Nothing in that mechanism
prefers one location over another, so the location is a decision this page makes.

Putting each dictionary beside the component that reads it keeps copy near its reader, and scatters
the same few words across the tree: "You" declared in one feature and again in the next,
"Breadcrumb" once per trail, each translated separately and each free to drift. Every new component
adds a dictionary for two strings. The cost of finding copy is not the problem with that layout; the
cost of declaring it again, and of keeping the copies in step, is.

## One Root Dictionary

A frontend's copy lives in `app/root.content.ts`, whose key is `root`. Text specific to a domain
sits under a section named for the domain, and every other text sits at its top level:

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
  content: {
    newOrder: t({ en: 'New order' }),
    you: t({ en: 'You' }),
  },
  key: 'order-list',
} satisfies Dictionary;
```

One file means one place to look and one place a word can be declared. The sections keep it
navigable: a reader editing order copy opens the `orders` section, and a translator reviewing a
domain reads one contiguous block.

### Naming a Root Key

With every domain in one dictionary, a key is read far from its section (in a component, in a review
diff, in a search result). So each key names what it holds specifically enough to stand alone:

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

`empty` and `notFound` read correctly in a dictionary holding one component's copy, where the file
says whose they are. In a shared dictionary every domain has an empty state and a not-found case,
and a key that leans on its section reads as the wrong one the moment the section is out of view.

A key represents what its text says, its words, never the place the text is used or what it is used
for. The same word read in a breadcrumb, a badge and a heading is one entry, so a key naming its
place is a second key waiting for the word's next use. The next reader, finding `ordersCrumb`,
declares an `ordersHeading` beside it rather than reading a key named for somewhere else. A key
named for its purpose fails the same way, and hides the text besides: a reviewer reading
`refundsTitle` in a component cannot tell what renders, where `refunds.seeYourNewRefunds` says it.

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

#### How Long a Key Is

A text of six words or fewer takes the camelCase of its English words as its key. The form leaves
nothing to judge, so two authors adding the same text arrive at the same key, and the second finds
the first entry rather than declaring another. Past six words a camelCase of every word stops
reading as a name, so a longer text (a sentence, a paragraph) may take a shorter key that still
represents its words or what it communicates, as `noOrdersFromCustomer` does for "This customer has
not placed an order yet.". The shortening never falls back on the place or the use, because that is
the failure the key's words exist to prevent:

```text
Correct: the shorter key keeps to what the sentence says.
  foxOverLog      A fox jumped over a log and swamp in the lake and then went to dry himself off.

Disallowed: the shorter key names the element the sentence fills.
  storyParagraph  A fox jumped over a log and swamp in the lake and then went to dry himself off.
```

#### No Slot, Element or Role in a Key

A key named for its words therefore never names a slot, an element or a role in the interface:
`…Title`, `…Label`, `…Heading`, `…Description`, `…Body`, `…Button`, `…Placeholder`, `…Hint`,
`…Toast` and `…Action` are all out, and so is a prefix naming the surface, such as
`revokeDialogTitle`, `navLabel` or `triggerLabel`. Each of those words describes the component that
reads the text today, which a redesign changes without touching the text. The one exception is a
word the text itself says: the text "Title" is the key `title`.

```text
Correct: the keys are the words, and `title` is a word the second text says.
  revokeAccess         Revoke access
  title                Title

Disallowed: the keys name the dialog and the slot the text fills.
  revokeDialogTitle    Revoke access
  titleLabel           Title
```

#### One Text With Two Meanings

Where one English text carries two meanings that translate differently, it is two entries, and each
key adds a word for its meaning, never for its place. "Record" as a noun is 記録 in Japanese, and as
a verb it is 録音する, so one entry would force one of the two wrong. Keys named for where each is
shown would split the meanings by accident, and the verb's next place would add a third entry for a
translation that already exists:

```typescript
// Correct: the noun and the verb translate differently, and each key names its meaning.
const content = {
  recordNoun: t({ en: 'Record', ja: '記録' }),
  recordVerb: t({ en: 'Record', ja: '録音する' }),
};

// Disallowed: each key names where its meaning is shown, so a third place adds a third entry.
const content = {
  recordHeading: t({ en: 'Record', ja: '記録' }),
  recordButton: t({ en: 'Record', ja: '録音する' }),
};
```

#### Text Around a Value

Text that surrounds a value is one entry with a placeholder, never a prefix and a suffix. Languages
order a sentence differently, so a pair split around the value holds, in some locales, an empty
prefix and a suffix that is not punctuation at all. Japanese puts the name before the verb, so
"Connecting to Sage…" is "Sageに接続中…", and the pair's halves become `''` and `'に接続中…'`.

```typescript
// Correct: one entry, and each language places the name where its grammar wants it.
const content = {
  connectingTo: t({ en: 'Connecting to {name}…', ja: '{name}に接続中…' }),
};

// Disallowed: two entries, whose Japanese halves are '' and 'に接続中…'.
const content = {
  connectingToPrefix: t({ en: 'Connecting to', ja: '' }),
  connectingToSuffix: t({ en: '…', ja: 'に接続中…' }),
};
```

### A Domain's Section Holds Only Its Own Text

Only text specific to a domain sits under that domain's section. A domain is a subject of the
product (larder, sessions, groundings) rather than necessarily a feature, and sections nest as deep
as the subjects do, as `orders.refunds.newRefund` does. Text that is not specific to the domain sits
at the top level under its own words, even where one domain is its only reader today. The test is
whether the text names the domain's subject or says something true only of it: "New refund" names
refunds, and "New" says nothing about them.

```text
Correct: 'New refund' names the domain's subject, and 'New' sits at the top level.
  orders.refunds.newRefund    New refund
  new                         New

Disallowed: nothing in 'New' is specific to orders or refunds.
  orders.refunds.new          New
```

Which components read a text today is the wrong test, because readers change and the text does not.
A general word filed under the one domain that reads it now leaves the second domain that needs it
two choices: reach into another domain's section, whose path then misstates what the text is about,
or declare the word again, which is the duplicate the top level exists to prevent. The section
follows a subject of the product rather than a feature because features are split, merged and moved,
while the subjects outlast them, so a key filed by subject survives a reorganization of the code
that reads it.

A word no domain owns is declared once, at the top level, and every reader uses that entry:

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

Two declarations of one word are two translations of it, and the second one exists only because the
first was hard to reach. The top level is where it is always reachable.

## Read the Root Dictionary by Its Literal Key

The build runs two passes over dictionaries: a purge that drops fields no component reads, and a
minification that renames fields to short names in both the dictionary and the code reading it. Both
find a component's reads by looking for `useIntlayer('root')` and `getIntlayer('root')` with the key
written as a string literal, and both skip a call whose key is a variable:

```tsx
const dictionary = 'root';

// Correct: the literal key is visible to the build, so every field it reads survives.
const content = useIntlayer('root');

// Disallowed: the build cannot see which dictionary this reads, so a production bundle renders
// nothing where development renders the text.
const content = useIntlayer(dictionary);
```

The failure is the dangerous kind: development runs neither pass, so the text renders locally and
disappears in a production build. That is why a shared component never takes a dictionary key as a
prop, and why the content readers each frontend declares are bound to `root` rather than generalized
over every dictionary.

Which of the root-bound content readers renders which copy is
[Prefer Content Text](./prefer-content-text.md).

## Older Copy Converts When a Change Touches It

The dictionaries beside components, in groups and beside routes predate this layout. Moving all of
them at once would rewrite dozens of components for no behavior change, so none is swept; each moves
when a change already edits it or reads it:

- **A dictionary of twelve keys or fewer** moves whole into the root, and its file is deleted.
- **A larger dictionary** gives up only the keys the change adds or reads; the rest stay until a
  later change reaches them.

The split keeps a change reviewable. A small dictionary is cheaper to move whole than to leave half
behind; a large one moved whole would bury the change's own diff under copy it never touched.

A key that moves takes all its readers with it, because the point of the move is that the word is
declared once. Copying a key into the root and leaving the original behind produces exactly the
duplication the root exists to end:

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

New copy is never added to a dictionary outside the root.

Keys named for their place, or placed under a domain they are not specific to, predate the naming
above in the same way and convert on the same terms. A key a change adds or moves takes the name and
the place the sections above set, and an existing key converts when a change edits its entry or
moves it, with every reader following the rename in that change. A sweep renaming every key would
touch every component that reads copy for no behavior change. A rename that rides on a change to the
entry is checked by the reviewer already reading that text, who can see whether the new key says
what the text says.

## A UI Package Keeps Its Dictionaries Beside Their Readers

A UI package has no root layout to hold a root dictionary, and it ships the same components to
several applications, each of which would otherwise have to carry the package's copy. So its copy
stays as close as possible to what reads it:

| The copy is read by                    | The dictionary sits                        | Named                    |
| -------------------------------------- | ------------------------------------------ | ------------------------ |
| One component                          | Beside it, in the same folder              | `[Component].content.ts` |
| Several components in one group folder | At that group's root                       | `<group>.content.ts`     |
| Components across one feature          | At the root of the feature's `components/` | `<domain>.content.ts`    |

```text
Correct: each of the package's dictionaries is one step from what reads it.
  src/features/billing/components/PastDueAlert.content.ts
  src/features/billing/components/cards/subscription-cards.content.ts

Disallowed: the package's dictionaries gathered where none of their readers are.
  src/content/billing.content.ts
  src/lib/billing/content.ts
```

The name says how many readers a package dictionary has (PascalCase for one component, hyphen-case
for a set), as [File Names](../code-organization/file-names.md) fixes beside the spec and the
stories. A `content/`, `i18n/`, `locales/` or `dictionaries/` folder that gathers a package's
dictionaries is disallowed, as is a dictionary under `lib/`: each puts the copy where none of its
readers are, and [UI Folders](../../monorepo/structure/ui-workspaces/folders.md) keeps `lib/` for
what renders nothing.

A UI package's keys are named and placed as the root's are: each key is its text's words, as
[Naming a Root Key](#naming-a-root-key) sets out, and a section inside a package dictionary holds
only text specific to its domain, as
[A Domain's Section Holds Only Its Own Text](#a-domains-section-holds-only-its-own-text) does. Where
the dictionary sits changes nothing about why: a key named for a slot hides its text in a package
dictionary as it does in the root, and the package's dictionary is read by every application that
renders the component.

`@ui/base` gains no dictionary, so no `*.content.ts` file is added under `ui/base/`. Its copy
belongs to the applications that render it, and a dictionary is the library's construct as much as
an import is: the copy a new `@ui/base` component needs is written in the frontend's own dictionary,
and the component takes it as props, as
[The Shared UI Package Depends on No Localization Library](../../workspaces/ui/base/localization-library-independence.md)
requires. This section still places the dictionaries `@ui/base` already has, and every other UI
package's.

```text
Disallowed: a new dictionary beside a component in the shared package.
  ui/base/src/components/feedback/EmptyState.content.ts

Correct: the frontend's own dictionary holds the copy, and its component passes it down.
  apps/storefront/app/root.content.ts
```
