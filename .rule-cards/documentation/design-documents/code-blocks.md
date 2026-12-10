<!-- Generated from .rule-library/documentation/design-documents/code-blocks.md by `yarn rules:build` — edit the library file, never this one. Rule body: 72acbe18e4a6 -->

# Design Document Code Blocks

A plan, a spec, an ADR or a spike under `docs/engineering-journal/` proposes or records real code,
so a code block in one states a contract the work will honor. These requirements sit beside
`docs/wiki/practices/documentation/code-examples.md`, whose other sections bind the same blocks.

## A Block States a Contract
- **The requirements that an example is never cited from the tree, uses product-neutral names and survives a port to another codebase do not reach a block in a design document**, because a design names the declarations it proposes.
- **A block states a contract**: a type or function signature, a data shape, a marked file tree or a text diagram.
- **A block never holds a function body, a full component, a check command or a list of commits.**
- **A block runs to about 25 lines at most.**
- **Each contract has one home**, the page that owns it, and every other page links to that page.
- **A part still undecided is marked with its decision's number**, in a comment such as `// open: D4`, never with an elision.
- **Every language a design document's blocks use adds that language's code rules to the write hold**, so a block is written in a language only where the document needs it.

Full rule: .rule-library/documentation/design-documents/code-blocks.md
