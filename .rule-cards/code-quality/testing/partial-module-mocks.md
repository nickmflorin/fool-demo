<!-- Generated from .rule-library/code-quality/testing/partial-module-mocks.md by `yarn rules:build` — edit the library file, never this one. Rule body: d09973d07fc8 -->

# Partial Module Mocks

A `vi.mock` call in a spec file replaces its module for every importer the test loads, the
components the test renders and the functions it calls included.

## A Shared Module Is Mocked in Part
- **Every `vi.mock` factory is a partial mock**, because no check can tell which modules other code the test renders or calls also imports, or will import later.
- **The factory of a partial mock takes `importOriginal`, spreads the real module as `...(await importOriginal<typeof import('<module>')>())`, and overrides only the members the test replaces.**
- **Never replace a module wholesale with a factory that returns only the members the test needs.**
- **A module only the unit under test imports, whose real code must never load (an SDK that opens connections on import), is the one exception.**

## What Enforces the Rule
- **The ESLint rule `larder/no-wholesale-module-mocks` reports a `vi.mock` factory that returns an object literal with no spread.**
- **A workspace whose specs still carry such a factory grandfathers the rule at the workspace level, per `docs/wiki/practices/code-quality/guardrails/eslint.md`, and removes the entry when its last factory is converted.**
- **The ESLint rule reports nothing for a factory that returns a call or a variable, and it never reports `vi.doMock` or a `vi.mock` with no factory.**

Full rule: .rule-library/code-quality/testing/partial-module-mocks.md
