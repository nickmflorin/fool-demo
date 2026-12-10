# Testing

This module holds the conventions that govern how test suites are structured.

## Sections

1. [Assertion Style](./assertion-style.md): `toStrictEqual` over `toEqual` always, one containment
   assertion over per-field checks, the full-literal boundary, and a nested matcher bound to
   `unknown`
2. [Comments in a Spec File](./comments.md): A spec takes no comment, and a doc only on a constant
   whose value carries a constraint the code does not state
3. [DOM Queries](./dom-queries.md): Elements are reached through Testing Library queries, never by
   walking the tree with `container.querySelector` or `.parentElement`
4. [Partial Module Mocks](./partial-module-mocks.md): A `vi.mock` of a module other code the test
   renders or calls also imports spreads the real module and overrides only what it replaces
5. [Safety Standards in Tests](./safety-standards.md): Tests never relax the safety standards that
   govern source (no assertions, no unsafe casts, no disabled safety rules)
6. [Spec Placement](./spec-placement.md): A new spec goes in the `tests/` folder of the unit it
   covers, even where the module's existing specs are colocated, which move only when the developer
   asks
7. [Spec Structure](./spec-structure.md): One spec file per tested unit, `it.each` tables over
   repeated cases, test components over render helpers

## Content

The pages in this module set how specs are placed, divided, named and parameterized, how their
bodies reach the elements under test, which matchers they assert with, how a shared module is
mocked, what a spec may carry as a comment or a doc, and the safety bar test code is held to.

### What Belongs Here

This module holds the rules about the shape of test suites: file boundaries and placement,
parameterization, harnesses, module mocks, how the DOM is queried, assertion style, comments and
docs inside a spec, and the standards test code shares with source.

### What Does Not

Three neighboring subjects are covered elsewhere:

| Not this                                 | It goes here instead                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| When the suites may be run               | [workflow/verification-commands](../../workflow/verification-commands.md) |
| How the code under test reads            | The sibling sections of [code-quality/](../index.md)                      |
| What a unit test may reach past its code | [testing/](../../testing/index.md)                                        |
