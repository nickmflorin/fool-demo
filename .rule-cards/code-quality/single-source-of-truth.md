<!-- Generated from .rule-library/code-quality/single-source-of-truth.md by `yarn rules:build` — edit the library file, never this one. Rule body: 77d6bbe21eb9 -->

# One Declaration Per Fact

A fact the repository enforces (the members of a set, a mapping between two things, a threshold, a
list of allowed values) is declared **once**, in a form every consumer can read. Every other place
that needs it derives it, imports it, or is generated from it and checked.

## The Declaration Form Decides What Can Read It
- **Never declare a value in a JSON file where literal types are wanted.**
- **Declare a value in the form its widest consumer can read, never the nearest consumer's.**
- **A value read by TypeScript only is declared in a `.mts` module, `as const`, with the type derived.**
- **A value read by TypeScript and by a tool that cannot import it is declared in the same module, with the other form generated.**
- **A value a documentation table restates is declared in the same module, with the table checked against it.**
- **A consumer that can import the module does**, a CommonJS one included, since Node strips a module's types on `require`.
- **Derive the schema and the literal types from the one declaration**, as a workspace-type taxonomy derives its zod schema from its `as const` members.

## Prose Restates and Is Checked, Never Trusted
- **A restated set is held to its declaration by a check that ships in the same change as the table.**

## Deriving From Prose Is Not Deriving From Data
- **Never derive a value by parsing a sentence.**
- **Declare the value as data and read it.**

## Where a Second Copy Is Genuinely Required
- **The generated file carries a header naming its source.**
- **A script regenerates the generated file.**
- **CI fails when the two disagree.**
- **A copy nobody regenerates and nothing compares is disallowed, whatever the reason for it.**

Full rule: .rule-library/code-quality/single-source-of-truth.md
