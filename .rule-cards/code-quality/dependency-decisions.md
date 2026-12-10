<!-- Generated from .rule-library/code-quality/dependency-decisions.md by `yarn rules:build` — edit the library file, never this one. Rule body: 34cc3def4683 -->

# Dependency Decisions

Before hand-rolling a utility, look for a reputable, maintained, safe npm package that already does
it. Before installing one, cost it. The comparison runs in **both** directions, neither is the
default, and it is made before either line of code exists. A dependency is paid for in supply-chain
exposure, upgrade churn, bundle weight and audit surface, and it earns that price on breadth or on
depth:

Installing lodash to get `groupBy`, `uniq` and `chunk` is the canonical miss:

- **Add a package that applies across the codebase, not only the call site that prompted it.**
- **Add a package that replaces logic too large or complex to maintain and test by hand.**
- **Hand-roll helpers that are a few lines each with a test, where a package would supply only three or four of them.**

## Absence From the Manifest Is Not a Cost
- **Neither absence from the manifest nor a rule recording the current choice counts against an option, per `docs/wiki/practices/workflow/agent-behavior.md`, under _The Correct Fix Wins_.**
- **Where the better option conflicts with a rule, adopting it includes amending that rule.**

## Vetting Is Measured, Not Assumed
- **"Reputable, maintained, safe" is a bar the candidate clears before the cost model is applied.**
- **The pull request that adds the dependency, or that hand-rolls what a well-known package would have provided, states which way the comparison went, why, and the vetting figures.**

Full rule: .rule-library/code-quality/dependency-decisions.md
