<!-- Generated from .rule-library/ui/components/graduation.md by `yarn rules:build` — edit the library file, never this one. Rule body: 3e4a792cda72 -->

# Graduating a Component

A component moves from an app into the shared UI package when both of two properties of the
component hold. A count of the apps using it is neither property.

- **Its dependencies are ones the shared package already has.**
- **It is general rather than a concrete instance.**

## One Consumer Is Enough, and Two Is Not a Reason
- **A component used by one app is promoted where both tests pass.**
- **The question is whether another consumer could use a component, not whether one does.**
- **A component used by two apps is not promoted where either test fails: moving a domain-bound component makes the shared package carry that domain for everyone.**

## Split Along the Seam Rather Than Deciding Whole
- **A component that is part general and part specific is split at the seam, the line that leaves a general half worth sharing and a specific half worth keeping.**
- **A component whose styling and domain are the same decision resists the split: it stays where it is, as a finding.**

## Timing Follows Specificity
- **A domain-free primitive is promoted early**, before a second consumer asks.
- **A domain-bound component waits** for a second consumer, and is split then, along the seam that consumer shows.

## What the Shared Package May Not Take
- **Promoting a component never adds an app's router, data client, session or configuration to the shared package.**
- **Where a component needs an app's router, data client, session or configuration, the value arrives as a prop and the app supplies it.**

Full rule: .rule-library/ui/components/graduation.md
