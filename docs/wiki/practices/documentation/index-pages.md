<!-- Rule-sync: 19b013ca3cfd -->

# Index Page Structure

Every `index.md` in the repository follows one shape, in every tree and at every depth.

## Content

The value of a fixed shape is that a reader who opens any index already knows where to look. Two
questions get asked of an index page far more than any other — _what is in here?_ and _does my page
belong here?_ — so both are answered at fixed addresses rather than wherever the author happened to
put them.

The contents come **before** the argument. A directory's table of contents is the thing most readers
arrive for, and burying it under several paragraphs of boundary reasoning makes the common case pay
for the rare one.

### What Belongs Here

This page sets the shape every `index.md` takes, gives the reason each element of it is fixed, and
decides how an index names the axis its child modules are organized on.

### What Does Not

Three neighboring subjects have pages of their own:

- **Where a new page or module goes**: [Document Placement](./document-placement.md)
- **How the body of a section is arranged**: [Section Structure](./section-structure.md)
- **How the prose of an index is worded**: [Prose Style](./prose-style.md)

## The Shape Every Index Takes

Every index takes this shape, in full:

```markdown
# The Title

Brief description of the module and what it is for.

## Sections

1. [Child Page](./child-page.md): brief description
2. [Child Module](./child-module/index.md): brief description

## Structure

Child modules at this level are `[domain]/`, one per subject area the rules govern. A new kind of
rule inside an existing domain is a page within it, never a sibling here.

## Content

Brief explanation.

### What Belongs Here

...

### What Does Not

...
```

Each element of the shape is fixed for a reason:

1. **The title** is the module's name, not a sentence.
2. **The description** is one short paragraph directly under the title, carrying no heading of its
   own. It says what the module is for.
3. **`## Sections`** is the table of contents: every child page and child module, as a **numbered**
   list, each entry a link followed by a colon and a brief description. It is numbered rather than
   bulleted because an index is an enumeration: the count is information, and a reader can refer to
   an entry by position.
4. **`## Structure`** names the axis the child modules are organized on, in the placeholder form
   _The Axis Is Named, Never Enumerated_ sets out. It is required of every index whose directory
   holds at least one child directory, and it sits between the contents and the argument because it
   is read with the contents rather than after them.
5. **`## Content`** carries the substance: a brief explanation, then `### What Belongs Here` and
   `### What Does Not` as third-level headings beneath it.
6. **Everything else** opens a new second-level heading after `## Content`.

`### What Belongs Here` and `### What Does Not` follow the sections list in every `index.md` under
`docs/`, where `yarn docs:boundaries:check` fails a directory without them, and outside `docs/`
whenever the boundary is relevant to the module, which is nearly always and is the assumption unless
there is a reason otherwise. They are what makes the tree navigable: a reader holding a new page
determines its home by reading boundary statements, so an index that omits them is the hole that
reader falls through.

### Forms the Shape Rules Out

The shape rules out five forms an index is sometimes written in:

- A bulleted `## Sections` list
- A table of contents placed after the boundary statements
- Boundary statements promoted to second-level headings, which puts them in the same visual rank as
  the sections list and hides where the substance starts
- A `## Structure` section that lists the child modules that exist rather than naming the axis they
  sit on
- An index that carries substantive content a child page should own, since an index names and links
  its children and does not implement them

What a module index may carry is the **contract its children share** and no one child could own: a
terminology every page in the module depends on, an invariant every leaf answers to, the thresholds
and the taxonomy the leaves are filed under. Take a module of commenting rules whose every page uses
the word `comment` in one fixed sense: that definition is decided by the module rather than by any
one page, so the module's index carries it. The test is whether moving the content to any child
would leave its siblings citing that child for something the module as a whole decided; where it
would, the content is the module's and sits in the index after `## Content`.

A workspace's reference module is the one exception to an index that only names its children. Its
`index.md` is also the workspace's primary page, so after `## Content` it carries the workspace's
stack, commands, boundary, source layout and consumers, as
[Workspace Documentation](./workspace-documentation.md) states. It names its source arrangement
`## Source Layout`, because `## Structure` is this page's heading for the axis of child modules.

## The Axis Is Named, Never Enumerated

An index that only frames its theme and links its pages tells a reader what exists. It does not tell
them what _class_ of thing a sibling would be, so the next person adding a page infers the
organizing axis from the existing names, and inference is what produces a tree where some children
are split by domain, some by lifecycle, and some by file type. The failure is quiet: nothing breaks,
each page is defensible on its own, and the structure degrades one reasonable-looking addition at a
time.

`## Structure` replaces that inference with a stated axis, written as a decision procedure:

```markdown
<!-- Correct: the slot is named, so the next addition is mechanical rather than a judgment call. -->

## Structure

Child modules at this level are `[domain]/`, one per technology or subject area the rules govern. A
new kind of rule inside an existing domain is a page within it, not a sibling here.
```

```markdown
<!-- Disallowed: a list of what has been filled decides nothing about what may be added next. -->

## Structure

The children are `react/`, `typescript/` and `testing/`.
```

Three properties make the declaration work, and dropping any one of them returns the index to
inference:

1. **The axis is a placeholder, not an enumeration.** `[domain]/` says what the slot _is_; listing
   `react/` and `typescript/` says only what has been filled so far. Write the placeholder in
   backticks, in lowercase hyphen-case, with the trailing slash that marks it a module rather than a
   page: `[zone]/`, `[workspace]/`, `[procedure-family]/`. The backticks are load-bearing twice
   over: bare `[domain]` renders as a broken markdown link reference, and the form inside backticks
   is what `yarn docs:axes:check` reads.
2. **Each level declares its own axis, and levels may differ.** `docs/wiki/` is organized by voice,
   `[division]/`, while `docs/wiki/practices/` beneath it is organized by `[domain]/`. That shift is
   correct and is stated at **both** levels — the parent says its children re-organize below, the
   child says what it re-organized onto. A shift nobody wrote down reads as an inconsistency and
   gets "fixed".
3. **The declaration includes the negative case.** What does _not_ earn a child module matters more
   than what does, because that is the boundary people actually get wrong. Name the thing that looks
   like a sibling and is really a page, or a directory one level further down.

`## Structure` is required of every index whose directory holds at least one child directory, and it
is the axis of the **children**, never of the module itself. An index with no child modules may
state the axis its pages sit on and is not obliged to; a placeholder with a trailing slash there
would claim child modules that do not exist.

`yarn docs:axes:check` enforces the requirement.
`tooling/docs/src/wiki/validation/validate-docs-structure/exec.mts` fails any index that parents
child modules and carries no `## Structure` section, and fails one whose section names no
`` `[placeholder]/` ``. The two failures are reported separately, because writing the section and
naming the slot are different edits. Subtrees named in that script's `AxisRolloutPending` array are
held at a note rather than an error while their declarations are written; the entry is deleted as
each subtree complies, and an empty array is the finished state.
