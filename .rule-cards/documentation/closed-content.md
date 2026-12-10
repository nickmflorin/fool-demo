<!-- Generated from .rule-library/documentation/closed-content.md by `yarn rules:build` — edit the library file, never this one. Rule body: ed5e11dd9068 -->

# Content Closed to Additions

A correction to a finished page is always welcome; an **addition** is held on a page whose set is
fixed elsewhere: a module's pages, a taxonomy whose members are declared in a script, a boundary
statement complete by construction. A marker draws that line, and
`tooling/docs/src/wiki/hooks/docs-additions/hook.mts` holds the write that crosses it until the
developer approves it.

## The Marker
- **Write the marker as one line before the first heading, closing the file it sits in.**
- **The separator between `closed` and the reason is a colon.**
- **The same line in a module's `index.md` closes every page in that module.**
- **A pair around a passage closes that passage alone.**
- **The reason is required and names what fixes the content, never that it is fixed.**

## What Counts as an Addition
- **A write that creates a page in a closed module is held.**
- **A write that introduces a heading the document lacked is held.**
- **A write that adds a line to a closed region that it lacked is held.**
- **A write that lifts, rewrites or removes a marker line is held.**
- **A write that rewrites a sentence, a table cell or a claim passes.**
- **A write that restores a lifted marker around the same lines passes.**
- **A write that deletes content passes, as a closure is not a freeze.**
- **A region grows by the content lines it gains that it did not already carry, less the ones it loses, counted within that region alone:**
- **Blank lines and the markers themselves never count, and a fenced line inside a region does.**
- **A region whose marker is new in the write is measured against the whole document, so a marker put back around content that was there all along passes.**

## Lifting the Marker Is the Author's Call
- **Where content genuinely needs adding to a closed document, the developer approves an addition they asked for at the hook's approval prompt and declines anything else.**
- **An agent whose addition nobody asked for reports the prompt and never edits the marker to get past it.**
- **Lifting a marker for good, because the set it closes is no longer fixed, is a change of its own, made by whoever owns the declaration the reason names.**

## A Marker Is Not a Transitional Region
- **A region never carries both an additions marker and a transitional region.**

Full rule: .rule-library/documentation/closed-content.md
