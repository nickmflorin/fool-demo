<!-- Generated from .rule-library/code-quality/code-organization/name-specificity.md by `yarn rules:build` — edit the library file, never this one. Rule body: f0325cfedb06 -->

# Name Specificity

A name is as specific as the furthest place it is read. Whether a declaration is exposed outside its
module decides how much of its subject the name carries itself. The rule binds every language that
imports and exports code; casing is each language's own, and the rule governs what a name says.

## Specificity Follows Exposure
- **A module-local name leans on its file.**
- **An exposed name carries its subject.**
- **Specificity is the subject, never the location.**
- **A name that would collide is too vague.**

## Applying the Convention
- **An existing name converts in a change that already edits its declaration, per `docs/wiki/practices/workflow/change-scope.md`, and every importer is repointed in that change.**

Full rule: .rule-library/code-quality/code-organization/name-specificity.md
