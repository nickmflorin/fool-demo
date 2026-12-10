<!-- Generated from .rule-library/code-quality/style/lookup-misses.md by `yarn rules:build` — edit the library file, never this one. Rule body: d0e3b48fe066 -->

# Lookup Misses

When code cross-references one collection against another by id (`Map.get`, `find`, keyed record
access), a miss is never silently dropped. Every miss either throws or is logged with the dropped
ids before an explicit fallback. Which one depends on the strength of the guarantee behind the ids:

The third row has to be earned. It covers a lookup whose misses carry no information, such as an
optional enrichment most records legitimately lack. The reasoning is documented on the declaration
that takes the fallback. That declaration is a local at `values|local-variables` in
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`, and its why here is
a fact about the data in production:

The disallowed shape is the silent shrink (a lookup mapped over a list with the misses filtered
away):

A trailing `.filter(Boolean)` or `is`-guard filter directly after a lookup map is the silent shrink:
it discards misses without a trace. On seeing one in a cross-reference, decide which row of the
guarantee-to-response table applies and write that instead.

The chosen row follows the data's contract, never convenience. When the guarantee is unclear, throw.

- **A miss on ids guaranteed present (same source, referential integrity, seeded data) throws, naming the missing id.**
- **A miss on a soft reference (caches, eventual consistency, optional relations) warns with the dropped ids, then falls back.**
- **A miss that is expected (the absence is the normal case, not a signal) falls back silently.**

Full rule: .rule-library/code-quality/style/lookup-misses.md
