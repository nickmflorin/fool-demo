<!-- Rule-sync: eb8c84edd42f -->

<!-- cspell:ignore Artikel hinzufügen Ajouter -->

# Button Labels

This page argues why the English label of a button, an icon button or a call-to-action link is
written in Title Case as a short verb-and-object phrase with no article: what counts as a button
label, why the casing is the menu's casing, why a label carries no article, why the requirement
stops at the English string, and how the write gate finds a write that sets a label. The rule does
not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

## A Button Is a Command's Name

A button, like a menu item, names the command it runs. A reader scans a page of buttons for the one
they want and does not read them as prose, so the label has to work as a name. A name reads as one
when every entry has the same shape, and a product whose buttons mix sentence case, Title Case and
phrases with and without articles reads as unfinished.

The requirement reaches every control that shows such a label: a `Button`, a native `button`, an
icon button's visible text, a link that acts or navigates as the next step of the page, and an app
component that wraps one of them. Naming the construct by what it shows, and not by one component,
keeps a wrapper an app adds later inside the rule.

```tsx
// Correct: every button reads as the name of the command it runs.
<>
  <Button onClick={save}>Save Changes</Button>
  <Button onClick={add}>Add Item</Button>
</>;

// Disallowed: the buttons read as sentence fragments, and differ in shape from one another.
<>
  <Button onClick={save}>Save the changes</Button>
  <Button onClick={add}>Add an item</Button>
</>;
```

## The Casing Is the Menu's Casing

A button and a menu item are the same kind of thing to a reader: a short name for a command. The
rule therefore takes its casing from the menu rule and does not define a second one, which would let
the two drift apart the first time either is edited. Which words a label capitalizes, which stay
lowercase and why a fixed-casing word keeps its casing are argued in
`docs/wiki/practices/ui/components/menu-item-labels.md`, and this page does not repeat them.

## A Label Is a Verb and Its Object

A label names an action, so it is a verb followed by the thing the action is done to. An article
adds length and no information: `Add an Item` and `Add Item` name the same command, and the shorter
one fits a narrow button and reads faster in a row of them. A label also never carries an article
inside it, since `Open the Order` is a sentence about an order and `Open Order` is the name of a
command.

A command with no object, such as `Cancel` or `Retry`, is the bare verb. The rule does not invent an
object for it, because a label that does so (`Cancel Action`) says nothing the verb did not.

```typescript
// Correct: a verb and its object with no article, and the bare verb for a command with no object.
const labels = {
  addItem: t({ en: 'Add Item' }),
  cancel: t({ en: 'Cancel' }),
};

// Disallowed: an article, an invented object, and sentence case.
const labels = {
  addItem: t({ en: 'Add an item' }),
  cancel: t({ en: 'Cancel Action' }),
};
```

## The Requirement Stops at the English String

Title Case and the omitted article are English conventions. French and Spanish capitalize the first
word of a label and leave the rest lowercase, German capitalizes every noun by grammar, and each
language places its articles and objects by its own grammar. Applying the English shape to those
strings produces text a native reader takes for a mistake. The rule therefore governs the `en` entry
of a content dictionary alone, and every other locale follows its own language's convention.

```typescript
// Correct: the English label follows the rule, and the French one keeps French casing and its own
// article.
const addItem = t({
  en: 'Add Item',
  fr: 'Ajouter un article',
});

// Disallowed: the English shape is forced onto the French label.
const addItem = t({
  en: 'Add Item',
  fr: 'Ajouter Article',
});
```

## How the Write Gate Finds a Label

The write gate holds a write on this rule wherever the write could set a button's label. The rule
declares the `string` scope, so an edit that changes only a string literal, which is the shape an
edit to a label's casing takes, stays held on it. A label is written in one of two kinds of file:

1. **Component File**: a `.tsx` file in a frontend or in `@ui/base`, where the label is a literal
   child of a button or a link
2. **Content Dictionary**: a `.content.ts` file in the same workspaces, where the label is the `en`
   entry of a dictionary a button reads

No pattern over a file's text tells a button's label from any other string without missing some
writes, since a label is a literal child of any component that wraps a button, and a dictionary
entry shows nothing of the element that reads it. The gate therefore holds every write to a file the
rule's `paths` select, once per session, and a detector is proposed only once a route exists that
never misses a write the rule governs, as `docs/wiki/practices/ai/rule-granularity.md` requires.

## Applying the Convention

- Sentence-case and article-bearing button labels already in the frontends convert when a change
  edits them, never in a sweep, per `docs/wiki/practices/workflow/change-scope.md`.
- An edit to a content dictionary converts the button labels it adds or changes, never the rest of
  the file.
- A string that is not a button's label, such as a heading, a tooltip or an `aria-label`, is outside
  this rule, and a menu item's label is `docs/wiki/practices/ui/components/menu-item-labels.md`.
