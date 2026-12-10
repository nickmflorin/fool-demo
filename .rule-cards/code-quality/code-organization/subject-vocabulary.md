<!-- Generated from .rule-library/code-quality/code-organization/subject-vocabulary.md by `yarn rules:build` — edit the library file, never this one. Rule body: 70fc90051d66 -->

# A Module Names Only Its Own Subject

Every module has a subject, whether it is a workspace, a package, a feature or a folder with an
interface. What the module declares is named from that subject and from no consumer's.

## Every Name Comes From the Module's Subject
- **A module's types, enum and union members, props, parameters, identifiers, file names, user-facing copy, defaults and doc comments come from its subject.**
- **A concept a consumer owns never appears in the module.**
- **A name couples a module to its consumer as an import does.**
- **The test is a second consumer in a different domain: every name stays true for it.**

## The Consumer Maps Its Terms at the Boundary
- **The consumer maps its terms onto the module's once, where it calls the module.**
- **The shared module never learns a consumer's terms to save that consumer a mapping.**

## The Tiers of a UI Package
- **`components/` and `lib/` name no domain at all.**
- **A `features/<domain>/` folder names its own domain, and no other domain's and no consuming app's.**

## Components Follow Component Awareness
- **A component's props, docs and identifiers are held to the component itself by `docs/wiki/practices/code-quality/react/component-awareness.md`, and a component follows that page.**
- **This rule states the same requirement for every other module, in every language.**

## Applying the Convention
- **A spec file is outside this rule.**
- **An existing name is brought into line when a change edits its declaration**, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/code-quality/code-organization/subject-vocabulary.md
