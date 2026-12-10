<!-- Generated from .rule-library/monorepo/structure/apps/contract.md by `yarn rules:build` — edit the library file, never this one. Rule body: cdc58b999f4b -->

# The App Contract

An **app** stands alone (deployed, run or executed on its own) and is **never a dependency** of
another workspace. Which sub-type an app is, and what each settles, is
`docs/wiki/practices/monorepo/structure/taxonomy.md`; this rule states what binds every one of them.

## Nothing Imports an App
- **An app has no `exports` map.**
- **No package depends on an app, and no app does either, a harness included: `docs/wiki/practices/monorepo/structure/apps/harness/contract.md`.**

## A Surface Worth Importing Becomes a Package
- **Where something inside an app turns out to be worth importing, it moves into a package the app depends on.**
- **Never add an edge pointing at the app, and never keep a second copy in the workspace that wanted it.**
- **An edge points from the more specific workspace to the more general one, and an app is the most specific there is:**

Full rule: .rule-library/monorepo/structure/apps/contract.md
