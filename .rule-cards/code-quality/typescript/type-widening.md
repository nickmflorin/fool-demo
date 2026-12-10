<!-- Generated from .rule-library/code-quality/typescript/type-widening.md by `yarn rules:build` — edit the library file, never this one. Rule body: d8be12ae8b6a -->

# Type Widening

A declaration is never typed wider than the value it holds. Widening is any move that leaves the
compiler knowing less about a value than it did: an annotation naming a supertype of what is
assigned, `string[]` over a tuple, `Record<string, unknown>` over a known shape, `number` over
`1 | 2 | 3`, `readonly string[]` over the member list of an enum. An annotation over an inference is
at least as narrow as the inference, never wider.

Three neighboring subjects have pages of their own:

## The Rule
- **Put a cast on the value being tested and never on the source of truth, where the exact type refuses a comparison against an arbitrary string.**

## The Shapes It Takes
- **Annotate the return with what the body produces, never a type wider than what is returned.**

## A Parameter Admits Only What the Function Handles
- **Type a function's parameter as the values the function does its work for, and nothing wider.**
- **Never write a signature that accepts a member the body then refuses, by returning without doing anything, by logging and returning, or by throwing.**
- **Move the excluded case to the caller, which narrows before calling and decides what the member means there.**
- **Declare the subset from its parent, never restated.**
- **Accept more than the function handles only at a boundary receiving untrusted input, which validates and refuses before anything dispatches.**

## Code That Forwards a Value Keeps the Type It Was Handed
- **Type a parameter narrowed to what the function decides from.**
- **Give code that passes a value on without branching on it the type of its source, derived from the source's declaration and never narrowed to the members that arrive today.**
- **Derive the forwarded type from the source and never restate it.**

## An Argument Checked Against a Type Parameter Never Infers It
- **Mark an argument meant to be checked against a type parameter, not to define it, `NoInfer<T>`.**
- **Give a default, a selected value, an initial state and a key into a supplied record `NoInfer`, because each is drawn from the type parameter's set rather than defining it.**

## `satisfies` Checks Without Widening
- **Write a table whose literal values matter `as const satisfies`.**

## The One Permitted Widening Is Local, Temporary and Exact
- **Widen a binding only where it has to be wider than its initializer for the lines directly beneath it to compile, the binding is local to the function, nothing outside those lines reads it, and the type is the narrowest one that compiles, which is the exact union the reassignments need and never `string`.**
- **Never make the same move on anything with a longer reach: an exported constant, a member of a type, a parameter, a return type, a field.**

## Applying the Convention
- **A conversion removes the widening annotation and lets the inference stand.**

Full rule: .rule-library/code-quality/typescript/type-widening.md
