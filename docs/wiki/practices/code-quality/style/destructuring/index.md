# Destructuring

This module governs how a destructuring pattern reads a value: which members reach the pattern, and
the name each one takes there.

## Sections

1. [Destructuring Member Reads](./destructuring-member-reads.md): A member of a call's result that
   is bound to a name is read by destructuring the call, nested where the member is nested, and a
   member used once, directly, may be read off the call
2. [Destructuring Renames](./destructuring-renames.md): A destructured property keeps its name, and
   only a name collision renames it

## Content

Both rules keep a pattern a plain statement of what its source holds. The first keeps the shape of
the source in the pattern, and the second keeps the source's names. They are two rules because they
govern two constructs: a member chained off a call, and a rename inside a pattern.

### What Belongs Here

This module decides how a member of a call's result is read and what a destructured property is
called, in every script file.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether a value already bound is destructured at all**:
  [Variable Economy](../../variable-economy.md)
- **How a pass-through prop is read**: [Prop Funneling](../../react/prop-funneling.md)
