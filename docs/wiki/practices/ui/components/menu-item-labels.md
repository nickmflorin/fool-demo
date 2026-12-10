<!-- Rule-sync: b7f06bee0402 -->

# Menu Item Labels

This page argues why every menu item's English label is written in Title Case: what counts as a menu
item, which words a label capitalizes, why the requirement stops at the English string, and how the
write gate finds a write that sets a label. The rule does not reach a test file: a `*.test.*` or
`*.spec.*` file is outside it.

## A Menu Item Is a Command's Name

A menu lists commands and destinations side by side, and a reader scans it for the one they want
rather than reading it as prose. Title Case marks each entry as the name of a command, the way a
window's title is a name, and it sets the entries apart from the sentence-case text around the menu:
a description, a tooltip or a confirmation. A product that mixes the two styles across its menus
reads as unfinished.

The requirement reaches every entry a menu lists, whichever component draws it: a
`DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioItem` or `DropdownMenuSubTrigger`,
a `MenuListItem` or an entry `MenuItems` renders, a context menu or menubar item, and an app
component that wraps one of them. Naming the construct by what it shows rather than by one component
keeps a wrapper an app adds later inside the rule.

```tsx
// Correct: the entries read as the names of the commands they run.
<DropdownMenuContent>
  <DropdownMenuItem onSelect={download}>Download Transcript</DropdownMenuItem>
  <DropdownMenuItem onSelect={endSession}>End Session</DropdownMenuItem>
</DropdownMenuContent>;

// Disallowed: the entries read as sentence fragments, and differ in style from every other menu.
<DropdownMenuContent>
  <DropdownMenuItem onSelect={download}>Download transcript</DropdownMenuItem>
  <DropdownMenuItem onSelect={endSession}>End session</DropdownMenuItem>
</DropdownMenuContent>;
```

## Which Words a Label Capitalizes

A label capitalizes its first word, its last word and every major word: the nouns, verbs,
adjectives, adverbs and pronouns, a possessive name included. The minor words stay lowercase inside
a label, because capitalizing them makes the short connecting words compete with the words a reader
scans for. The minor words are the articles (`a`, `an`, `the`), the short conjunctions (`and`,
`but`, `or`, `nor`, `for`, `so`, `yet`) and the prepositions of four letters or fewer (`as`, `at`,
`by`, `from`, `in`, `into`, `of`, `off`, `on`, `onto`, `to`, `up`, `with`). A product name, an
acronym and an identifier keep the casing they have everywhere else, since a label that changes the
casing of one names something that does not exist.

```typescript
// Correct: the minor words inside the labels stay lowercase, and the possessive's noun is
// capitalized.
const labels = {
  moveToTheTop: t({ en: 'Move to the Top' }),
  viewLarderJanesProfile: t({ en: "View Larder Jane's Profile" }),
};

// Disallowed: every minor word is capitalized, and the possessive's noun is left in sentence case.
const labels = {
  moveToTheTop: t({ en: 'Move To The Top' }),
  viewLarderJanesProfile: t({ en: "View Larder Jane's profile" }),
};
```

## The Requirement Stops at the English String

Title Case is an English typographic convention. French and Spanish capitalize the first word of a
menu item and leave the rest lowercase, and German capitalizes every noun by grammar whatever the
style, so English Title Case applied to those strings produces text a native reader takes for a
mistake. The rule therefore governs the `en` entry of a content dictionary alone, and every other
locale follows its own language's convention.

```typescript
// Correct: the English label is in Title Case, and the French one keeps French casing.
const downloadTranscript = t({
  en: 'Download Transcript',
  fr: 'Télécharger la transcription',
});

// Disallowed: the English casing is forced onto the French label.
const downloadTranscript = t({
  en: 'Download Transcript',
  fr: 'Télécharger La Transcription',
});
```

## How the Write Gate Finds a Label

The write gate holds a write on this rule wherever the write could set a menu item's label. The rule
declares the `string` scope, so an edit that changes only a string literal, which is the shape an
edit to a label's casing takes, stays held on it. A label is written in one of two kinds of file:

1. **Component File**: a `.tsx` file in a frontend or in `@ui/base`, held where it carries a menu
   item token
2. **Content Dictionary**: a `.content.ts` file in the same workspaces, held on every write

### Component File

The gate holds a write to a component file that carries a menu item token anywhere in the file, such
as `DropdownMenuItem`, `MenuListItem`, `MenuItems`, `SubTrigger`, `ContextMenu` or `Menubar`. The
test reads the whole file rather than the statements the write touches, because a label kept in a
module-scope constant sits in a different statement from the menu item that renders it. A label
passed into a menu item from another component file is not found there, and the content dictionaries
close that gap: a frontend's user-facing text lives in its dictionaries, which the gate always
holds.

### Content Dictionary

No pattern can tell a menu item's label from any other string in a content dictionary, so the gate
holds every write to one, once per session.

## Applying the Convention

- The sentence-case menu labels already in the frontends, such as the session dropdown menu's
  `Download transcript` and `Item profile`, convert when a change edits them, never in a sweep, per
  `docs/wiki/practices/workflow/change-scope.md`.
- An edit to a content dictionary converts the menu item labels it adds or changes, never the rest
  of the file.
- A string that is not a menu item's label, such as a heading, a tooltip or an `aria-label`, is
  outside this rule, and a button's label is `docs/wiki/practices/ui/components/button-labels.md`.
