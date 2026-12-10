---
description:
  'The design of each component the diff adds or changes: its structure, its props, and whether it
  knows where it is used'
paths:
  - '**/*.tsx'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components']
    severity:
      - when: ['**/*.tsx']
        min: 'nit'
        max: 'blocking'
    grounded-in:
      - 'docs/wiki/practices/code-quality/react/decomposition.md'
      - 'docs/wiki/practices/code-quality/react/component-awareness.md'
---

# The Design of Each Component the Diff Adds or Changes

This lens has one subject, the design of a component. The general question it asks of every
component in scope is whether the component is a unit that stands alone: it is one thing in one
file, its props describe what it does and draws, it reuses what exists, it obtains its own data, it
reads true in every branch, and nothing in it assumes the page or the parent it sits in. A design
fault that no row below lists is ruled on by that question, and is raised at the rating of the
nearest row.

The **sweep** has no rule: the same short list is run over every component a pull request adds, so a
god component is caught while it is new, and the awareness group is also run over every existing
component whose props interface, JSDoc or root class list the diff changes, so a component that
knows where it is used is caught when it is written or rewritten. Each item cites the rule that
decides it. Read the rule for the verdict, and use the sweep for the enumeration.

## The Structure Items

The sweep asks ten things of each added component, in this order:

1. **One component, one file, named for it**: a PascalCase file exporting exactly one component,
   with its props interface and supporting types allowed alongside, in hyphen-case folders, none of
   which stands in for a component file (`code-quality/code-organization/file-names.md`,
   `code-quality/code-organization/component-files.md`)
2. **A hook is camelCase and a component is PascalCase**: a module-scope `const` bound to a function
   is named as a function, and declaring it with `const` never makes it a PascalCase constant
   (`code-quality/style/variable-naming.md`, `code-quality/style/function-declarations.md`)
3. **The props interface extends its root**: `ComponentProps<'div'>` for a DOM root,
   `ComponentProps<typeof Child>` for a component root, and `Pick` or `Omit` where the narrowing is
   deliberate, with the rest funnelled onto the root and `className` merged last. A component that
   renders a root element and declares none of its props is the shape to catch, and where no root
   exists the reason belongs in JSDoc on the interface (`code-quality/react/root-props.md`,
   `code-quality/react/prop-funneling.md`, `code-quality/react/class-name.md`)
4. **Every declared property carries `readonly`** (`code-quality/typescript/types-interfaces.md`)
5. **An existing primitive is checked for**: the shared UI package and the workspace's own
   `components/` are searched for a primitive that already renders this shape, and for a sibling
   that already owns the logic. A hand-styled notice where a message primitive exists, and a second
   copy of a button's dialog wiring, are the shapes to catch (`ui/components/placement.md`,
   `code-quality/reuse-before-creating.md`)
6. **The wires are counted**: a prop that exists to relay a value or a callback to a child, rather
   than to render something, is a wire, and a second callback prop arriving is the signal to look
   for one (`code-quality/react/component-independence.md`)
7. **The data is obtained where it is rendered**: a parent deriving a value only to hand it down is
   the shape to catch, and two props derived from one source are one value
   (`code-quality/react/decomposition.md`, `code-quality/react/composition.md`)
8. **The booleans are counted**: a third boolean is the signal to split
   (`code-quality/react/boolean-props.md`)
9. **Every branch reads true**: each conditional branch is read as a user meets it, text and
   controls together. Copy that tells the reader to act, rendered in a branch that withholds the
   control to act with, is the shape to catch, and no rule states it
10. **The split signals are looked for**: each one `code-quality/react/decomposition.md` lists means
    split rather than extend (`code-quality/react/decomposition.md`)

## The Awareness Items

A component that knows where it is used encodes its consumer's arrangement in its own props, docs or
root. The awareness group asks six things of each added component and of every existing component
whose props interface, JSDoc or root class list the diff changes, in this order, numbered on from
the structure items:

11. **Each prop names what the component does or draws**, never what the consumer puts around,
    beneath or beside it. `isInSidebar`, `hasHeaderAbove`, `isOverlaid` and `hasPicture` are the
    shapes to catch (`code-quality/react/component-awareness.md`)
12. **A finite set of modes is a string enum**, and the prop is typed as the enum, or as
    `` `${Enum}` `` on a component a UI package exposes (`code-quality/react/enum-props.md`)
13. **A boolean whose `false` is a second thing rather than an absence** is a union-typed prop
    (`code-quality/react/boolean-props.md`)
14. **The JSDoc blocks, constants, data attributes and type names describe the component itself**,
    never the page or the parent it sits in (`code-quality/react/component-awareness.md`)
15. **The root sets no outer margin and no position relative to its siblings**: the parent owns
    placement (`code-quality/react/class-name.md`, `ui/styling/spacing.md`)
16. **The substitution test**: every prop name, doc sentence and class stays true when a different
    consumer renders the component in a different layout, and a piece that would not belongs to the
    consumer (`code-quality/react/component-awareness.md`)

The awareness items are not ruled on a component declared in a `*.test.*` or `*.spec.*` file,
because `code-quality/react/component-awareness.md` does not reach a test file. A stub or a harness
component a spec declares is not swept for items 11 to 16, and the structure items still apply to it
where the diff adds it.

## The Table Is Built Before Any Component Is Ruled On

One row per swept component, one column per item of the sweep, filled before a finding is written. A
cell holds `✓`, `-` where the item does not apply, or the finding in a few words:

```text
| Component   | Root props    | Primitive            | Wires | Data              | Branches          |
| ----------- | ------------- | -------------------- | ----- | ----------------- | ----------------- |
| QuotaNotice | None extended | Message, ShareButton | 2     | Derived in parent | Pitch, no control |
| QuotaBadge  | ✓             | ✓                    | 0     | ✓                 | ✓                 |
```

The awareness items add their own columns to the same table, and an existing component swept only
for them holds `-` in every structure column:

```text
| Component        | Prop names   | Modes   | Booleans     | Docs               | Spacing | Swap  |
| ---------------- | ------------ | ------- | ------------ | ------------------ | ------- | ----- |
| ProductThumbnail | `hasImage`   | Boolean | Two variants | Names detail pane  | `mt-6`  | Fails |
| StatusBadge      | ✓            | ✓       | ✓            | ✓                  | ✓       | ✓     |
```

The cells holding a finding reach the review, and where every cell is `✓` or `-`, the body's closing
table carries one row, `Component design ✅`. A sweep whose table was never built is recorded as not
run.

## Rating

- **A finding on item 6, the wires, is `fix` or `blocking`, and never a `nit`.** It is `blocking`
  where a second consumer cannot render the component without a parent relaying its state, and `fix`
  otherwise.
- **A finding on an awareness item, 11 to 16, is `fix` or `blocking`, and never a `nit`**, with the
  two exceptions in the next two bullets. It is `blocking` where the consumer's arrangement is
  encoded so deeply that a second consumer cannot render the component without editing it, and `fix`
  otherwise.
- **A finding in a JSDoc block is a `nit`**, including a doc sentence that fails the substitution
  test.
- **A finding on item 12 or 13 alone is floored at `nit` and capped at `fix`**, the band the boolean
  count of item 8 has. An inline union or a two-mode boolean that names no consumer encodes no
  arrangement. Where the same prop also fails item 11 or 16, the awareness bullet above rates it.
- **Every other finding is floored at `nit` and capped at `fix`**: these findings cost readability
  and future edits, so none reaches `blocking`.
- **Where one of these produces an actual defect**, such as a component redeclared inside another,
  remounting its subtree and destroying state every render, that is a correctness finding rated on
  what it breaks, not a design nit, and this band does not apply to it.

## What Not to Raise

- **Existing components the diff merely touched.** `workflow/change-scope.md` scopes every rule
  cited above to new components and the code a change already adds to, moves or rewrites. A
  component that gained one import is not being rewritten, and a component whose props interface,
  JSDoc and root class list the diff leaves alone is not swept for the awareness items.
- **A slot or role prop that names what the component renders into it**, such as `media`, `trail` or
  `header`. It describes the component's own structure, not the consumer's arrangement.
- **The wires a parent relays to a child under an awareness item.** Item 6 and
  `code-quality/react/component-independence.md` own them, so the same finding is never raised
  twice.
- **Structure a rule does not govern.** Where none of the citations above decides it, what is left
  is taste.
