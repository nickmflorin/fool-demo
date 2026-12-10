<!-- Generated from .rule-library/monorepo/structure/apps/frontend/parity.md by `yarn rules:build` — edit the library file, never this one. Rule body: 52c9e6117cd4 -->

# Frontend Parity

Two frontends never have the same set of features, and this rule does not ask them to. Where two
frontends render the same subject, they name it, nest it and file it the same way.

## The Same Subject Takes the Same Shape
- **Where two frontends render the same subject, they give it the same feature name, the same sub-feature names, and the same placement of its components in buckets.**
- **A component, hook or module doing the same job in two frontends carries the same name in both.**
- **One frontend never renames the other's concept under a prefix of its own.**

## A Name Is Taken Before It Is Coined
- **Before naming a feature, a sub-feature or a component in one frontend, look for the same subject in the others and take its name and its place.**
- **A name is new only where the subject is new.**

## Parity Is by Subject, Never by Folder Count
- **Where one frontend has a subject the others lack, nothing is added to the others to match.**
- **A real difference in subject keeps its own name: a module that does something the other frontend's does not is named for what it does, never forced under the shared name.**

## What Parity Leaves to Other Rules
- **What two frontends render identically is a candidate for the shared UI package, and whether it moves there is `docs/wiki/practices/ui/components/graduation.md`'s.**
- **Parity reaches the specs too: in every frontend alike, a spec sits where `docs/wiki/practices/code-quality/testing/spec-placement.md` places it.**
- **A sub-feature is the one `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md` describes**, and `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` places its contracts and its server-only half.

## Applying the Convention
- **An existing mismatch between two frontends converts when a change edits it**, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/monorepo/structure/apps/frontend/parity.md
