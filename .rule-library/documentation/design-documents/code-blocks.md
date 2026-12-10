---
description:
  "A design document's code block states a contract, never a body, a check command or a list of
  commits, and may name the real code it proposes"
paths:
  - 'docs/engineering-journal/plans/**'
  - 'docs/engineering-journal/specs/**'
  - 'docs/engineering-journal/adr/**'
  - 'docs/engineering-journal/spikes/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.examples']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/design-documents/code-blocks.md -->

# Design Document Code Blocks

A plan, a spec, an ADR or a spike under `docs/engineering-journal/` proposes or records real code,
so a code block in one states a contract the work will honor. These requirements sit beside
`docs/wiki/practices/documentation/code-examples.md`, whose other sections bind the same blocks.

## A Block States a Contract

- **The requirements that an example is never cited from the tree, uses product-neutral names and
  survives a port to another codebase do not reach a block in a design document**, because a design
  names the declarations it proposes. Every other requirement of
  `docs/wiki/practices/documentation/code-examples.md` binds it.
- **A block states a contract**: a type or function signature, a data shape, a marked file tree or a
  text diagram.
- **A block never holds a function body, a full component, a check command or a list of commits.**
  An algorithm that is the decision is numbered prose or a `text` block of steps.

```typescript
// Correct: the contract the phase adds, with the part still open marked by its decision.
export interface ImportReport {
  readonly imported: number;
  readonly skipped: readonly SkippedRow[];
  // open: D4 decides whether a duplicate row is skipped or reported.
}

export declare function importOrders(source: OrderSource): Promise<ImportReport>;

// Disallowed: a body, which is a second copy of code the pull request will review.
export async function importOrders(source: OrderSource): Promise<ImportReport> {
  const rows = await source.read();
  return { imported: rows.length, skipped: [] };
}
```

- **A block runs to about 25 lines at most.** A longer contract is cut to the members the decision
  turns on, or split into one block per type, and a plan's contract that cannot be cut belongs in a
  spec.
- **Each contract has one home**, the page that owns it, and every other page links to that page.
- **A part still undecided is marked with its decision's number**, in a comment such as
  `// open: D4`, never with an elision.
- **Every language a design document's blocks use adds that language's code rules to the write
  hold**, so a block is written in a language only where the document needs it.

What each kind carries:

| Kind                  | Carries                                                                                                              | Never carries                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Plan index            | One text diagram of the whole change, and the one or two signatures the plan turns on                                | Per-phase detail, file trees                                              |
| Plan phase page       | The marked file tree, the signatures the phase adds, a configuration or frontmatter shape, a format before and after | Bodies, commit lists, check commands, a copy of a block another page owns |
| Plan decisions        | A block per option, only where the options differ in shape                                                           | Options described only in code                                            |
| Spec                  | The full type contract, schemas, error shapes and state tables, one block to each                                    | Function bodies, sequencing, file-by-file task lists                      |
| Architecture decision | One or two small blocks that state the decision itself                                                               | Anything that needs updating when the code moves                          |
| Spike                 | The commands run, their real output and the working manifests, verbatim                                              | Proposed designs, code nobody ran                                         |
