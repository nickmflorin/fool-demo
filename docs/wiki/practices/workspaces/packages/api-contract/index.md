# @larder/api-contract

<!-- illustrative-names: @larder/api-contract -->

<!-- illustrative-paths: packages/api-contract/src -->

This module holds the rules of the contract package: how `packages/api-contract/src` is laid out,
what each subpath export of `@larder/api-contract` may hold, how every workspace speaking the
contract writes its error codes and reasons, and how the api and the frontend apps hold a concept
the contract defines.

## Sections

1. [The API Contract Package Layout](./layout.md): the fixed subpaths and one per api domain; the
   root exports types alone, `contracts/index.ts` never re-exports a domain, a domain mirrors its
   api module, and the errors import no domain at runtime
2. [API Error Codes and Reasons](./error-codes-and-reasons.md): every error an api sends carries a
   `StandardErrorCode` and a refusal may carry a domain reason, both sent, compared and declared as
   members, never as strings, in the contract package and every workspace that depends on it
3. [A Contract's Definition Is the Model](./contract-models.md): where the contract defines a
   concept, the service that decides it returns that definition, no second type or converter is
   declared for it, and a fact about the domain is decided by the service that owns it

## Content

The module's rules sit with the contract package because both sides of the api import it: the api
implements its schemas, returns its types and sends its codes, and every consumer imports its
subpaths, reads its types and compares its codes. The mistakes the rules guard against are silent: a
module placed in the wrong subpath compiles everywhere, a code written as a string on both sides is
a contract nothing checks, and a second type with a converter for one concept compiles as long as
the converter keeps up. Each is therefore written down as a rule rather than left to a description.

### What Belongs Here

This module holds two kinds of convention: where a module in the contract package goes and what a
subpath exports, and the contract's own vocabulary and models, which bind the workspaces that depend
on the package. The second kind reaches past the package because the contract is what both sides
import: `yarn workspaces:globs:check` derives its dependents from the manifests and fails
[API Error Codes and Reasons](./error-codes-and-reasons.md) where its `paths` miss one. The check
names that rule by its stem, so a second rule of the kind joins it only by being named in the check
too.

### What Does Not

A neighboring subject is covered elsewhere:

| Not this                       | It goes here instead                                                           |
| ------------------------------ | ------------------------------------------------------------------------------ |
| What the package may depend on | [Dependency Direction](../../../monorepo/dependencies/dependency-direction.md) |
