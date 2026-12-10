# Packages

This module holds the conventions that belong to one project in the `packages/` folder group and no
other: the fixed shape of a package its consumers depend on, and the vocabulary it declares for
them.

## Sections

1. [api-contract/](./api-contract/index.md): the contract package's fixed subpaths and its
   one-per-domain rule, and the error codes and reasons every workspace speaking the contract writes
   as members

## Structure

Child modules at this level are `[project]/`, one per project in the `packages/` folder group that
has conventions of its own, named for the project's directory at its target path. A convention every
package follows is a page under [monorepo/](../../monorepo/index.md) instead.

## Content

A project in the `packages/` folder group earns a module here only for a convention a second package
would not follow, as [Workspaces](../index.md) explains for every folder group.

### What Belongs Here

This module holds one module per package with conventions of its own, each stating and arguing them.

### What Does Not

Three neighboring subjects have homes of their own:

| Not this                                            | It goes here instead                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| A convention of a project in another group          | That folder group's module under [Workspaces](../index.md)                  |
| What a package may depend on                        | [Dependency Direction](../../monorepo/dependencies/dependency-direction.md) |
| What one of these packages does and how it is built | [Reference → Packages](../../../reference/workspaces/packages/index.md)     |
