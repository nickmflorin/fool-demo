<!-- Rule-sync: 09facecccddc -->

# Reference Value

This page argues when a reference page, or a new section in one, is worth what it costs to keep
true, and where the documentation that is not goes instead.

## Content

A reference page is not written once. It is kept in step with the code for as long as both exist, so
every paragraph added to one is a statement a later change can make false, and someone has to notice
and fix it when that happens. The reference tree is worth reading only while its pages are true and
findable, and both properties erode the same way: a page added for every new component buries the
pages about the flows that span the system, and each of those component pages drifts the first time
the component changes.

The question this rule settles is therefore not whether a piece of documentation would be useful
(nearly all of it would be, on the day it is written) but whether what it buys a reader outweighs
the maintenance it commits every later change to.

### What Belongs Here

This page decides what earns a place in `docs/wiki/reference/` and what does not, a directory
inventory included, sets the questions that weigh a page against its maintenance, and says where
documentation that fails the weighing goes.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which reference directories are held, and what a change may add to one unasked**:
  [Reference Scope](./reference-scope.md)
- **Which zone and which directory a page belongs in**:
  [Document Placement](./document-placement.md)
- **What a JSDoc block on a declaration says**: the commenting corpus under
  [style/commenting/](../code-quality/style/commenting/index.md)

## What Earns a Place

Reference documentation serves a reader, human or agent, who needs the shape of something no single
file shows. It earns its place as one of three things:

- **A concept with many players**: a flow spanning several workspaces, services or apps has no one
  declaration to be documented on, so the reference page is its single source of truth.
- **A shared structure many consumers build against**: a set of layout components every route of a
  frontend composes is read mostly by people who did not write it.
- **A surface that cannot document itself**: a `package.json` script takes no comment, so the
  scripts a workspace offers are listed in reference. A TypeScript declaration takes JSDoc, so it is
  documented there instead.

The three share one property: the documentation has nowhere closer to the code to live. A flow is
spread across files no one of which owns it, a shared structure is consumed far from where it is
declared, and a script has no syntax for a description. Reference is where that documentation goes
because it cannot go anywhere better.

## What Does Not Earn One

A single component, hook or function has somewhere better. Its props, what it renders and how it
works belong in JSDoc on the declaration, where an editor surfaces them at every use and where the
diff that changes the code is the diff that changes the description. A reference page about the same
component is read only by someone who went looking for it, and changes only if the author of the
next edit remembers it exists.

A restatement of the code fails for a different reason. A table of a component's props or a
walkthrough of a function's branches tells the reader nothing the code does not already say, so it
buys nothing and still costs its maintenance.

```text
Correct: a flow with three players and no single declaration to carry it.
  A reference page on how a conversation is opened, streamed, persisted and closed across the
  kitchen, the api and the voice agent.

Disallowed: one component, whose JSDoc already carries what the page would say.
  A reference page listing the props of `ConversationTranscript`, what it renders and how it
  scrolls.
```

An inventory of a directory fails both ways at once. A tree naming every file in a workspace
restates what the filesystem says, and the filesystem says it more currently: a reader who needs the
layout gets the true one from a single `ls`, and an agent does exactly that rather than trusting a
page it has to go looking for. The tree is also the most fragile thing a page can hold, because
every file added, renamed or moved makes it false, and a stale tree misleads with the authority of
documentation. [Code Examples](./code-examples.md#file-layouts-are-drawn-as-trees) states how a
directory is drawn, and every markdown file is held to it, not only a reference page.

## Weighing a Page

The line between what earns a place and what does not is rarely as clean as a flow set against a
single component, so a page or a section is weighed on six questions before it is written, and
written only where the answers favor it:

1. **How often will it change?** Documentation edited whenever its subject changes costs one edit
   per change to the subject. A description of a settled protocol costs little; a description of a
   component still finding its shape costs an edit every week.
2. **Can a check hold it true?** A page generated from the code, or compared against it by a script
   or a test, stays in sync for nothing, because drift fails a build rather than misleading a
   reader. A table of packages generated from their manifests is the model. A hand-maintained page
   drifts silently, so the generated or checked form is preferred wherever one is possible.
3. **How specific is it?** The narrower the subject (one construct, one consumer), the stronger the
   case for JSDoc or a JSDoc tag on the declaration. The broader the subject (a concept many
   consumers share), the stronger the case for reference.
4. **Does it tell the reader anything?** Documentation that says why, how the pieces relate, or what
   no single file shows earns its maintenance. Documentation that regurgitates the code does not,
   however accurate it is.
5. **Is it one subject spread over many places?** A subject otherwise scattered across workspaces,
   consumers or APIs is worth one page, because the page is the only place it is whole. This is the
   strongest single argument for a reference page, and the one a concept with many players earns its
   place on.
6. **Is there a more specific home?** Where the subject can be documented on the thing itself (a
   JSDoc block, a tag, a schema description), that is its home. Reference is for what has none.

A subject that fails the weighing and still needs saying goes on the declaration it describes. The
weighing decides where documentation lives, never whether a true and useful statement is made at
all.

## Held Directories Are Stricter

[Reference Scope](./reference-scope.md) holds certain reference directories, and there net-new
documentation waits for a request whatever this weighing concludes. The two rules answer different
questions: Reference Scope decides who may add to a held directory, and this rule decides what is
worth adding anywhere else under `docs/wiki/reference/`.

A review applies the same weighing to reference documentation a change adds, through the
documentation placement lens, the part of a pull request review that checks where each document a
change adds lands and weighs each reference addition on the six questions, in
`.rule-library/review-focus/documentation-placement.md`.
