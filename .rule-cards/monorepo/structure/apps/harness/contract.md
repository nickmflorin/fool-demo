<!-- Generated from .rule-library/monorepo/structure/apps/harness/contract.md by `yarn rules:build` — edit the library file, never this one. Rule body: 28466a645e3b -->

# Harnesses

A **harness** is a runner that exercises the deployed apps and is never deployed itself. It is an
app because it stands alone rather than being consumed, and
`docs/wiki/practices/monorepo/structure/apps/contract.md` carries what being an app settles.

What a harness changes about the shape every workspace carries:

- **A harness extends `@tooling/tsconfig/tsconfig.base.json` and no other shared config.**
- **A harness roots at `tests/` and has no `src/`.**
- **A harness declares no producing task, no `exports` and no deployment.**

## A Harness Depends on No App
- **A harness never imports an app.**
- **A harness reaches a running application over the network, at a URL its configuration names.**
- **A harness reaches a shared contract through a package both it and the application depend on.**
- **A spec checking the running app against a declaration the app's source holds (a map, a list, a constant) imports it and derives its expectation, rather than transcribing a copy.**
- **A fixture, a scenario table or an expected page copy is the spec's own data and mirrors nothing, so it stays.**
- **The spec imports the declaration and never the behavior under test.**
- **The import goes by relative path, never a `workspace:*` dependency**, which would publish an app's internal module to every workspace.

Full rule: .rule-library/monorepo/structure/apps/harness/contract.md
