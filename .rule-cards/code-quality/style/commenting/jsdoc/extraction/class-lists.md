<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/extraction/class-lists.md by `yarn rules:build` — edit the library file, never this one. Rule body: 2b65893bdc6c -->

# Class Lists

This rule applies extraction to class names: it decides when a styling decision is worth explaining
and which declaration carries the explanation.
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/components.md` covers the
element; what a list becomes once extraction is settled is
`docs/wiki/practices/code-quality/react/class-name-abstraction.md`.

## The Threshold Is the Why-Bound One
- **A class list stays in the markup.**
- **A styling decision clears it in two cases and no third.**
- **The construction is genuinely nonstandard or complex: a token that resolves to the wrong value under a theme this repository does not own, an override that silently loses.**
- **Changing it without the reason would produce a critical defect: a control that cannot be reached, a recording that cannot be stopped, an interaction that fails silently.**
- **A visual regression (a misaligned element, a wrong gap, a panel that resizes) never clears the bar.**
- **Exactly three cases earn a name, and a list matching none stays in the markup.**
- **It carries a documented decision.**
- **It is read by more than one module.**
- **It is a distinct group inside a list long enough to be unreadable whole.**

### A Very Long List May Be Named by Group
- **Length never earns a block, but past a point it earns structure, and the first structure is the `cn()` grouping `docs/wiki/practices/code-quality/style/strings.md` prescribes.**
- **A list running to twenty-five or more utilities exhausts that grouping, and there a group may be lifted into a named constant for the name alone, with no block.**
- **The constant holds a coherent group, every class in it answering to one concern, never a slice taken to shorten a line.**

## Extract the Class Being Documented, Nothing Else
- **Where a constant is the answer, it holds only the class the block is about, never the element's list or the group the class sits in.**

## The Difference Is Whether the Block Can Be Deleted, Not Quality of Writing
- **Delete the block and ask what the reader lost.**
- **The block and the constant arrive together and leave together: once a block is not worth keeping, what remains is a name in front of a string, and the constant goes with it.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/extraction/class-lists.md
