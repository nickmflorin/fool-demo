---
description:
  'A document marked closed to additions admits a correction and holds a new section or page; the
  marker names its reason, and a hook puts the write to the developer for approval'
paths:
  - 'docs/**/*.md'
  - '.rule-library/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/closed-content.md -->

# Content Closed to Additions

A correction to a finished page is always welcome; an **addition** is held on a page whose set is
fixed elsewhere: a module's pages, a taxonomy whose members are declared in a script, a boundary
statement complete by construction. A marker draws that line, and
`tooling/docs/src/wiki/hooks/docs-additions/hook.mts` holds the write that crosses it until the
developer approves it.

## The Marker

One line, before the first heading, closing the file it sits in:

```markdown
<!-- additions: closed: the buckets are declared in tooling/monorepo/src/config/component-buckets.mts -->
```

- **Write the marker as one line before the first heading, closing the file it sits in.**
- **The separator between `closed` and the reason is a colon.** The hook still reads an em dash or
  `--` on a marker written before this form, and a new marker is written with the colon.
- **The same line in a module's `index.md` closes every page in that module.**
- **A pair around a passage closes that passage alone.**

  ```markdown
  <!-- additions: closed: the six sub-types are fixed; a seventh is a decision, not an edit -->

  | Sub-type | Folder group |
  | -------- | ------------ |

  <!-- /additions -->
  ```

- **The reason is required and names what fixes the content, never that it is fixed.** "This section
  is complete" is not a reason; "the members are declared in `<module>`" is.

## What Counts as an Addition

The test is mechanical, and each of these writes is held or passes, with no third outcome:

| The write                                         | Verdict                              |
| ------------------------------------------------- | ------------------------------------ |
| Creates a page in a closed **module**             | Held                                 |
| Introduces a heading the document lacked          | Held                                 |
| Adds a line to a closed **region** that it lacked | Held                                 |
| Lifts, rewrites or removes a marker line          | Held                                 |
| Rewrites a sentence, a table cell or a claim      | Passes                               |
| Restores a lifted marker around the same lines    | Passes                               |
| Deletes content                                   | Passes, as a closure is not a freeze |

- **A write that creates a page in a closed module is held.**
- **A write that introduces a heading the document lacked is held.**
- **A write that adds a line to a closed region that it lacked is held.**
- **A write that lifts, rewrites or removes a marker line is held.**
- **A write that rewrites a sentence, a table cell or a claim passes.**
- **A write that restores a lifted marker around the same lines passes.**
- **A write that deletes content passes, as a closure is not a freeze.**
- **A region grows by the content lines it gains that it did not already carry, less the ones it
  loses, counted within that region alone:** a rewritten line passes, and a deletion in one region
  never pays for an addition in another.
- **Blank lines and the markers themselves never count, and a fenced line inside a region does.**
- **A region whose marker is new in the write is measured against the whole document, so a marker
  put back around content that was there all along passes.**

```text
Correct: the claim was wrong, and the correction changes it in place.
  - `packages/*` is every reusable package
  + `packages/*` is every reusable package that has reached its target

Disallowed: a new section, in a document whose sections are the set it documents.
  + ## A Seventh Sub-Type
```

## Lifting the Marker Is the Author's Call

- **Where content genuinely needs adding to a closed document, the developer approves an addition
  they asked for at the hook's approval prompt and declines anything else.**
- **An agent whose addition nobody asked for reports the prompt and never edits the marker to get
  past it.** The hook holds the marker edit itself.
- **Lifting a marker for good, because the set it closes is no longer fixed, is a change of its own,
  made by whoever owns the declaration the reason names.**

Every hook's switch is `docs/wiki/reference/ai/settings/hooks/overrides.md`. `DOCS_ADDITIONS_MODE`
takes four values:

| Value           | Effect                                                   |
| --------------- | -------------------------------------------------------- |
| `ask` (default) | Puts the addition to the developer for approval          |
| `deny`          | Refuses every addition outright                          |
| `warn`          | Injects the reason as context and lets the write through |
| `off`           | Silences the hook                                        |

## A Marker Is Not a Transitional Region

`docs/wiki/practices/documentation/transitional-content.md` governs content that is **temporarily
true** and expires on a registered condition. This marker governs content that is **settled** and
expires when someone decides to unsettle it. A region never carries both.

- **A region never carries both an additions marker and a transitional region.**
