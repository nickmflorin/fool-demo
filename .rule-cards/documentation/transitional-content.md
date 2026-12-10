<!-- Generated from .rule-library/documentation/transitional-content.md by `yarn rules:build` — edit the library file, never this one. Rule body: d46982e6bf77 -->

# Transitional Content

Every page under `docs/wiki/`, every rule under `.rule-library/` with its generated mirror, and
every `CLAUDE.md` describes the repository as it stands at the commit that contains it. A sentence,
table, tree or example that presents any other state as fact is a defect.

There are **two exceptions in text: a transitional region, and a `(planned)` mark on a page under
`docs/wiki/reference/` carrying no date, phase or order.** No other form admits non-current content
into these trees: not a caveat, a footnote, a "for now", a comment, or a page that calls itself
temporary. The `(planned)` mark names a part not yet built, as
`docs/wiki/practices/documentation/zone-separation.md` sets out. A generated diagram's marked
placeholder for a part that does not exist is the one thing a drawing may show, as
`docs/wiki/practices/documentation/diagrams.md` sets out.

## What Counts as Non-Current Content
- **A former state is non-current**: where something used to live, what it used to be called or what it replaced, in words such as "was renamed from", "moved out of" and "previously".
- **A target not yet reached is non-current**: where something is headed or what it will be once work lands, in words such as "headed for", "once the migration completes" and "will move to".
- **A mapping between the two is non-current**: a table or tree pairing current values with target values, or a status saying how far something is from its target.
- **A count or list of what is still pending, stated as a property of the repository, is non-current.**
- **A real path, name or value cited as an example of a state that will change is non-current**, such as a workspace in a legacy location used to illustrate the rule it breaks.

## What Is Never Written, Even in a Region
- **Never write finished history.**
- **Never write a plan.**
- **Never write tooling that does not exist yet.**

## The Region
- **A region fences the smallest block that carries the transitional content, which is a table, a tree, a passage, or a section when the whole section is transitional.**
- **The opening marker names a registered condition, never one that has no check, and the check is added in the same change as the first region that needs it.**
- **`refresh:` names the event that makes the region's content wrong while the transition continues, and the region is edited in the same change as that event.**
- **`expires:` states, in words, the condition under which the transition is finished.**
- **`then:` states exactly what the region becomes once it expires.**
- **The visible notice is the first content inside the region.**
- **The region ends with the closing marker `<!-- /transitional -->`, and is never nested inside another.**
- **Everything outside the region states the present.**

## Expiry Is a Failing Check
- **The change that completes a transition carries out every region's `then:` action, or it does not pass.**
- **Content generated into a page carries its region from the generator, and collapses by changing the generator.**
- **Every other refresh is the author's, made in the change that triggers it.**

## Where the Exception Does Not Reach
- **`docs/engineering-journal/` and `docs/protocols/` carry no regions.**
- **A code comment and a JSDoc block carry no transitional form.**

Full rule: .rule-library/documentation/transitional-content.md
