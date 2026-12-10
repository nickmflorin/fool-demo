<!-- Generated from .rule-library/code-quality/iteration-passes.md by `yarn rules:build` — edit the library file, never this one. Rule body: 45f0bfb48928 -->

# Iteration Passes

Loop as little as the result needs. Work over one source is one pass: whenever code walks the same
values more than once, whether adjacent or a few lines apart, collapse the walks into one pass that
produces every result. Each extra traversal is one more thing a reader follows and one more place
the two can drift apart.

- **Every form of looping counts**: an array method or a chain of them, a `reduce`, a `for`, `for...of` or `while` loop, a recursion over the members, a spread or `Array.from` that copies a collection, and any other code that accumulates a result by walking values.
- **Before writing a loop, look for one already walking the same values, and do the work there.**
- **Two results built from one collection are accumulated in one pass.**
- **Two aggregates over one collection, such as a count and a total, are one `reduce`.**
- **A pass that maps a collection to a shape and a pass that then re-reads that shape to derive something are one pass where the derivation can run on the element.**
- **Two passes stay only where the sources differ, where the second pass needs the first pass's finished result (a total, a sorted order, a lookup built from every element), where one pass can stop early (`find`, `some`, `every`) and the other cannot, or where the collection is a small fixed set, such as a handful of literal members, whose chain stays in whatever form reads best.**
- **A chain is read for an intermediate array that exists only to be consumed by the next call, and that array is folded into the call.**
- **A `filter` whose output only feeds a `map`, `flatMap`, `find`, `some`, `every` or `forEach` is folded into one call.**
- **Feeding a `map` or a `flatMap`, the two become one `flatMap` that returns `[]` for a dropped element.**
- **Feeding a `find`, `some` or `every`, the predicate carries the filter's condition.**
- **Feeding a `forEach`, the callback tests the condition before acting.**
- **A spread into a new array only to run one method over it is the same throwaway array: call the method on the source, or iterate it directly.**
- **Two passes that build a collection and then test it are one where one pass can answer the question: a `Set` built only to ask whether any member matches is a `some`.**
- **A condition a loop cannot change is decided before the loop, per `docs/wiki/practices/code-quality/variable-economy.md`.**
- **Readability wins where folding hides a branch a reader needs.**

Full rule: .rule-library/code-quality/iteration-passes.md
