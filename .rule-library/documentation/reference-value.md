---
description:
  'Reference documentation is written only where what it buys outweighs what keeping it true costs;
  detail about one construct belongs on that construct'
paths:
  - 'docs/wiki/reference/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/reference-value.md -->

# Reference Value

A page under `docs/wiki/reference/` is kept in step with the code for as long as both exist, so
every paragraph added to it is a statement a later change can make false. Write reference
documentation only where what it buys a reader outweighs that cost, and put detail about a single
construct on the construct itself.

## What Earns a Place

Reference serves a reader, human or agent, who needs the shape of something no single file shows. It
earns its place as one of three things:

- **A concept with many players earns a reference page**: a flow spanning several workspaces,
  services or apps has no one declaration to be documented on, so the reference page is its single
  source of truth.
- **A shared structure many consumers build against earns a reference page**: a set of layout
  components every route of a frontend composes.
- **A surface that cannot document itself earns a reference page**: a `package.json` script takes no
  comment, so the scripts a workspace offers are listed in reference. A TypeScript declaration takes
  JSDoc and is documented there.

## What Does Not Earn One

Three kinds of documentation never earn a reference page:

- **One component, one hook, one function earns no reference page**: its props, what it renders and
  how it works belong in JSDoc on the declaration.
- **A restatement of the code earns no reference page**: a table of a component's props or a
  walkthrough of a function's branches.
- **An inventory of a directory earns no reference page**: a tree naming every file in a workspace
  is wrong the first time a file is added, renamed or moved. How a directory is drawn is
  `docs/wiki/practices/documentation/code-examples.md`, under _File Layouts Are Drawn as Trees_.

```text
Correct: a flow with three players and no single declaration to carry it.
  A reference page on how a conversation is opened, streamed, persisted and closed across the
  kitchen, the api and the voice agent.

Disallowed: one component, whose JSDoc already carries what the page would say.
  A reference page listing the props of `ConversationTranscript`, what it renders and how it
  scrolls.
```

## Weighing a Page

Before writing a reference page or a new section in one, answer six questions, and write it only
where the answers favor it:

1. **Weigh how often it will change, because documentation costs one edit per change to its
   subject.**
2. **Prefer a page generated from the code, or compared against it by a script or a test, to a
   hand-maintained one that drifts silently.** Ask whether a check can hold it true.
3. **The narrower the subject (one construct, one consumer), the stronger the case for JSDoc or a
   tag on the declaration, and the broader (a concept many consumers share), the stronger the case
   for reference.** Ask how specific it is.
4. **Why, how the pieces relate, or what no single file shows earns its maintenance, and
   regurgitating the code does not.** Ask whether it tells the reader anything.
5. **A subject otherwise scattered across workspaces, consumers or APIs is worth one page.** Ask
   whether it is one subject spread over many places.
6. **Where the subject can be documented on the thing itself (a JSDoc block, a tag, a schema
   description), that is its home.** Reference is for what has none. Ask whether there is a more
   specific home.

- **A subject that fails the weighing and still needs saying goes on the declaration it describes.**

## Held Directories Are Stricter

`docs/wiki/practices/documentation/reference-scope.md` holds certain reference directories, and
there net-new documentation waits for a request whatever this weighing concludes. Everywhere else
under `docs/wiki/reference/`, this weighing decides.
