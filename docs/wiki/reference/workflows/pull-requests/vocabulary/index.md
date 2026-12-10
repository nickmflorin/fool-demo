# Pull Request Review Vocabulary

This module defines the vocabulary of a pull request review: the severity ladder, the classification
tree, the properties a finding carries, how a severity is computed from them, the feedback item that
holds them, and how the state of a review decides what a review round may do.

## Sections

1. [Severity](./severity.md): The rungs of the severity ladder, their badges, and how a rung decides
   the review event
2. [Classifications](./classifications.md): The classification tree with each node's band, mode,
   floor and default exclusion, how a review selects tags, and the presets
3. [Finding Properties](./finding-properties.md): The item kinds and every answer of likelihood,
   impact, affects, authority and verdict
4. [Bands and Resolution](./bands-and-resolution.md): The order in which a severity is computed, the
   severity grid, the band that bounds a rating, the floors and the `affects` caps
5. [Feedback Item](./feedback-item.md): The fields of an item, its sources, how it renders in a
   review, and the ledger states and reply states it moves through
6. [Review State](./review-state.md): The facts the review-state classifier reads and the plan each
   combination of them gives a review round

## Content

Every page in this module states what the code holds, and the tables of values are generated from
the constants that declare them.

### What Belongs Here

This module holds the terms a review uses and every value each term can take, as the review's typed
constants declare them, and the decisions the review's code makes from those values.

### What Does Not

Two neighboring subjects have homes of their own:

- **How a reviewer classifies an item and how an item is answered**:
  [Feedback Classification](../../../../practices/workflow/feedback-classification.md)
- **How a review is run, posted and submitted**:
  [Code Review](../../../../practices/workflow/code-review.md)

## Generated Vocabulary Tables

`yarn docs:vocabulary` writes every generated region in this module from the vocabulary definitions
in `tooling/monorepo/src/config/vocabularies/`, and `yarn docs:vocabulary:check` fails when a
committed region differs. Each definition draws its rows and columns from the constants its page
names and holds the meaning of every row. A value added to a constant therefore fails to compile
until its definition gives it a meaning.
