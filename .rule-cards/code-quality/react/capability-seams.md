<!-- Generated from .rule-library/code-quality/react/capability-seams.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9d374b6c05ec -->

# Capability Seams

`docs/wiki/practices/code-quality/react/decomposition.md` splits UI by zones of responsibility. This
page fixes the seam those zones run along, and the order the cuts are made in.

## Split by Capability, Before Visual or Reuse Instincts Vote
- **Anything mixing two of these capabilities is two components: rendering known content, waiting for data, containing a failure or a pending state, and handling interaction.**
- **"It looks like one card" and "this might be reused later" choose names and file locations, never the seam.**

## Decompose in Sequence
- **Make the cuts in this order, one file per split.**
- **Cut the frame first: everything known before any request (layout, chrome, headings, reserved dimensions).**
- **Cut the data next: one unit per source that waits on something.**
- **Cut the containment third: the Suspense and error boundaries drawn around those units.**
- **Cut the interactivity last: the client leaves (inputs, triggers, anything carrying a handler).**
- **Never start from interactivity.**

## A Composite Reassembles From Its Pieces in JSX
- **The call site must be able to rebuild the composite out of its parts.**
- **A config-object API is disallowed: an `items` array whose entries carry labels, handlers and data fuses every part's data requirement into one prop, so no part can carry a boundary, a lazy import or a loader of its own.**

## Skeletons Are Scoped and Colocated
- **A skeleton belongs to the frame seam, so it is never a branch inside the component it stands in for.**
- **Each component has one skeleton, in its own file beside it: `ItemList.tsx` and `ItemListSkeleton.tsx`.**
- **A page-level skeleton is disallowed: it replaces the container along with the content, discarding chrome known before the request started** (`docs/wiki/practices/ui/design/layout-stability/stable-region-containers.md`).

Full rule: .rule-library/code-quality/react/capability-seams.md
