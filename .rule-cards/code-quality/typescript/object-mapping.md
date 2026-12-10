<!-- Generated from .rule-library/code-quality/typescript/object-mapping.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0da6fec95c28 -->

# Object Mapping

When an object literal is derived from another object, do not restate the properties that pass
through unchanged. Destructure out what is excluded or repurposed, spread the rest, and write only
what the mapping adds, overrides or transforms.

## Exclusions Are Explicit, Because Spread Is Not Checked
- **Name in the destructuring every field that must not reach the output, because the excess-property check does not apply to spread members.**

## Transforms and Additions Come After the Spread
- **Write a field that changes shape in the literal, after the spread so it wins.**
- **Keep the spread and add an override for a field that later needs a transformation, never a full restatement.**

## Deliberate Subsets and Recurring Exclusions
- **Take the subset with `pick` from `@larder/lib/primitives`, never a local copy of it.**
- **Put the subset in a named function whose doc says why it is deliberate.**
- **Never put a comment above an inline subset, because a node file allows no comment outside its three exemptions.**
- **Put keys excluded across many mappings in a module into one helper, generic over its input, whose return type is derived with `Omit` so the result stays exact.**
- **Give the helper an `extra` parameter that keeps the site-specific exclusions visible at the mapping.**

## When Restatement Is Right
- **Write a full property-by-property literal where fewer than half the properties pass through unchanged.**
- **Convert an existing literal only when a change already adds, moves or rewrites it, never in a sweep.**

Full rule: .rule-library/code-quality/typescript/object-mapping.md
