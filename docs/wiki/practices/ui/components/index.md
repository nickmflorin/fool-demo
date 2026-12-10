# Components

How a component is filed and named, when it moves into the shared package, and which form to reach
for in each shared component family.

## Sections

1. [Button Labels](./button-labels.md): A button, icon button or call-to-action link's English label
   is Title Case and a short verb-and-object phrase with no article
2. [Buttons](./buttons/index.md): A button loads only for the action its own click started; the icon
   prop is the default, `ButtonIcon` covers what a prop cannot reach, and a bare icon child is
   legacy
3. [Component Placement and Naming](./placement.md): A component is what it puts on screen; that
   decides its reserved bucket, its name and its file name, which wrappers are looked through, and
   when a group outside the reserved set is earned
4. [Flat Component Buckets](./flat-component-buckets.md): Every bucket and every group but one
   holding a large component or a UI package submodule is a direct child of a `components/` folder
   and a bucket never holds another; a consumer bucket never holds submodules, and a subject with
   components, hooks or types of its own is a feature of its own
5. [Graduating a Component](./graduation.md): Dependencies and specificity decide whether a
   component moves into the shared UI package, never a count of the apps using it
6. [The Layout Module](./layout.md): Which sidebar slot a rail belongs in, where `min-w-0` goes, who
   owns scroll, and where the page gutter is declared
7. [Menu Item Labels](./menu-item-labels.md): A menu item's English label is written in Title Case,
   every major word capitalized, never in sentence case
8. [Page Structure Belongs to the Route](./page-structure.md): The route renders a page's frame,
   splits, panes and columns, and features fill them; a feature holds structure only as a slot
   layout several routes share and no route can hold
9. [Replacing a Component Under Its Own Name](./replacement.md): The replacement keeps the name and
   the export path, and the component it replaces waits under a temporary `legacy` subpath
10. [Scroll Regions](./scroll-regions.md): A region that scrolls beneath a fixed part is a `Section`
    with the fixed part as its header, or a `Panel`, never `overflow` classes written by hand

## Structure

Child modules at this level are `[component-family]/`, one per shared component family whose rules
split into several pages, each page governing one construct of that family. A family with a single
rule is a page here, never a directory.

## Content

The pages divide on scope. Some bind every component in the repository (where it is filed, how the
folders holding it nest, what it is called, whether it belongs in a shared package, how a shared one
is replaced, and whether it may draw a page's structure), and the rest bind one shared component
family each, stating which form to reach for and what is disallowed.

Every page in this module mirrors into both rule trees, so each is written to stand alone: a rule
names the props, spells out the disallowed combinations, and cites the reference page rather than
depending on it.

### What Belongs Here

This module holds the prescriptions about components: where one is filed and what it is called,
whether it is shared, and how a shared component family is composed (the preferred form, the forms
kept for compatibility, the combinations that are disallowed, and what a consuming surface must not
do).

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                                                      | It goes here instead                                     |
| ----------------------------------------------------------------------------- | -------------------------------------------------------- |
| A rule that would hold for any React component                                | [code-quality/react/](../../code-quality/react/index.md) |
| A design pattern or UX decision that spans many components and no one of them | [design/](../design/index.md)                            |
