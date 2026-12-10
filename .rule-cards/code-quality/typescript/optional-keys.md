<!-- Generated from .rule-library/code-quality/typescript/optional-keys.md by `yarn rules:build` — edit the library file, never this one. Rule body: 3551fe306a8b -->

# Optional Keys

An object whose keys may be absent is built with `pruneObject`, from `@larder/lib/primitives`: every
key is written once with its value, `undefined` or not, and the call leaves out each key whose value
is `undefined` and types that key as optional. A conditional spread per key is not written.

This holds under `exactOptionalPropertyTypes`, which workspaces opt into in their own
`tsconfig.json` and under which an optional key cannot hold `undefined`.

`pruneObject` leaves out `undefined` and nothing else: a key holding `null`, `0`, `''` or `false`
stays.

## A JSON Payload Needs Neither
- **Write a body serialized as JSON with its undefined values in place, neither pruned nor guarded with spreads.**

## Keys Present Together Stay One Spread
- **Keep several keys present together under one condition as one conditional spread, in a JSON payload as much as in a typed object.**

Full rule: .rule-library/code-quality/typescript/optional-keys.md
