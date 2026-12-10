<!-- Rule-sync: 72acbe18e4a6 -->

# Design Document Code Blocks

A code block in a design document states a contract the work will honor. This page argues what such
a block holds and why the requirements for an example on a living page do not all reach it.

## Why Design Documents Differ

A plan, a spec, an ADR or a spike is written to propose or record real code, so its blocks name the
declarations being proposed, and the requirements that an example be written for the page in
product-neutral names, and survive a port, cannot hold for it. Those requirements exist because a
citation in a living page goes stale silently, and a design document is dated rather than kept
current, so the citation is the content rather than a claim about the disk. Every other section of
[Code Examples](../code-examples.md) still binds a design document's blocks: they are tagged, they
parse, and a verdict in one still has its pair.

## A Contract, Never an Implementation

What a design document's block can say and stay true is the contract: a signature, a type, a data
shape, a marked file tree or a text diagram. A function body or a whole component is a second copy
of code that the pull request will review anyway, and the copy is wrong the day the implementation
settles a detail differently. A correct implementation then reads as partial against the plan,
because the block fixed a file, a name or a branch the work had good reason to change. A check
command and a list of commits are the pull request's steps, which [Plan Content](./plan-content.md)
keeps out of a plan altogether.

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

Where the algorithm is itself the decision, numbered prose or a `text` block of steps states it
without fixing the code that will carry it out.

## Short Blocks, One Home Each

A block of about 25 lines holds a contract a reader can check against the decision it serves. A
longer one is usually a whole module, and the members the decision turns on are lost among the ones
it does not. Each contract also has one home, the page that owns it, because two pages carrying the
same block drift apart as soon as one is amended, and every other page links to the home. A part
still undecided names its decision's number in a comment, such as `// open: D4`, so the reader knows
where the answer will come from, where an elision says only that something was left out.

## What Each Kind Carries

Each kind of design document carries different code, because each answers a different question:

| Kind                  | Carries                                                                               | Never carries                                    |
| --------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Plan index            | One text diagram of the whole change, and the one or two signatures the plan turns on | Per-phase detail, file trees                     |
| Plan phase page       | The marked file tree, the signatures the phase adds, a configuration shape, a format  | Bodies, commit lists, check commands, copies     |
| Plan decisions        | A block per option, only where the options differ in shape                            | Options described only in code                   |
| Spec                  | The full type contract, schemas, error shapes and state tables, one block to each     | Function bodies, sequencing, file-by-file tasks  |
| Architecture decision | One or two small blocks that state the decision itself                                | Anything that needs updating when the code moves |
| Spike                 | The commands run, their real output and the working manifests, verbatim               | Proposed designs, code nobody ran                |

A spike is the one kind whose blocks are evidence rather than proposal: what was run and what it
printed, untidied, because a reader judges the finding by them.

## Every Language Widens the Hold

A design document is held on the code rules of every language its blocks are written in, so a plan
with one `typescript` block meets the TypeScript rules that bind a design, and one that adds
`python` and `rust` blocks meets three families of them. A block is written in a language only where
the document needs it, and a contract that a sentence states as well stays a sentence.
