# {{title}}

This is the design for issue {{issue}}.

<!-- A sentence linking the plan that carries this design out, where one exists, or the sentence
     "No plan carries this design out yet." The plan links back to this spec. -->

## Intent of the Design

<!-- Who needs the change and what they cannot do without it. -->

## Goals, Non-Goals and Anti-Goals

The design has these goals:

- <!-- A result the change delivers -->

The following work is out of scope:

- <!-- **Subject**: where it is handled instead -->

The change fails, even if it works, when any of these happens:

- <!-- An outcome the design rules out -->

## Constraints

- <!-- A fact from the tree or outside it that limits the design, with where it is stated -->

## Approaches Considered

The approaches weighed are listed with the reason each is chosen or declined:

1. **<!-- Approach -->**: <!-- what it does, and why it is chosen -->
2. **<!-- Approach -->**: <!-- what it does, and why it is declined -->

## Design of the Change

The diagram shows <!-- the parts and the direction of each arrow -->:

```text
caller ──► new part ──► existing part
```

<!-- The contract the design turns on: its types, schemas, error shapes and state tables, one block
     to each and no function body, per the code-blocks reference of docs-writing-design. A part left
     to the builder is marked as such in a comment beside it. -->

## Files

The tree marks each file the change adds `+`, changes `~`, moves `>` and deletes `-`:

```text
folder/
├── added-file.ext      + what the file holds
└── changed-file.ext    ~ what changes in it
```

## Decisions Left to the Builder

- <!-- A choice the design leaves open, and what bounds it -->
