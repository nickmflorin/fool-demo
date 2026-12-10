---
description:
  'An object whose keys may be absent is built with pruneObject, never with a conditional spread per
  key, and a payload serialized as JSON needs neither'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.typing', 'simplicity.complexity']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/optional-keys.md -->

# Optional Keys

<!-- illustrative-names: @larder/lib -->

An object whose keys may be absent is built with `pruneObject`, from `@larder/lib/primitives`: every
key is written once with its value, `undefined` or not, and the call leaves out each key whose value
is `undefined` and types that key as optional. A conditional spread per key is not written.

This holds under `exactOptionalPropertyTypes`, which workspaces opt into in their own
`tsconfig.json` and under which an optional key cannot hold `undefined`.

```typescript
// Correct: each key is written once, and the call leaves out the ones that are undefined.
const request: CompletionRequest = pruneObject({
  documents: needsDocuments ? passages : undefined,
  logprobs: { top: TopLogprobs },
  maxTokens: VerdictTokens,
  messages,
});

// Disallowed: one conditional spread per optional key, each restating the key to leave it out.
const request: CompletionRequest = {
  ...(needsDocuments ? { documents: passages } : {}),
  logprobs: { top: TopLogprobs },
  maxTokens: VerdictTokens,
  messages,
};
```

`pruneObject` leaves out `undefined` and nothing else: a key holding `null`, `0`, `''` or `false`
stays.

## A JSON Payload Needs Neither

A body serialized as JSON, such as the `body` an `HttpClient` request sends, is written with its
undefined values in place and neither pruned nor guarded with spreads, because `JSON.stringify`
leaves out every key whose value is `undefined`.

- **Write a body serialized as JSON with its undefined values in place, neither pruned nor guarded
  with spreads.**

```typescript
// Correct: an undefined seed is dropped when the body is serialized.
await http.post('/v1/chat/completions', {
  body: { model, seed: options.seed, temperature },
});

// Disallowed: the spread guards a key the serializer would have dropped anyway.
await http.post('/v1/chat/completions', {
  body: { model, ...(options.seed === undefined ? {} : { seed: options.seed }), temperature },
});
```

## Keys Present Together Stay One Spread

Several keys present together under one condition stay one conditional spread, in a JSON payload as
much as in a typed object.

- **Keep several keys present together under one condition as one conditional spread, in a JSON
  payload as much as in a typed object.**

```typescript
// Correct: the two keys exist only together, and the spread says so once.
const sampling = {
  temperature,
  ...(beam === undefined ? {} : { beamWidth: beam.width, lengthPenalty: beam.penalty }),
};

// Disallowed: the one condition is restated per key, and the pairing is lost.
const sampling = pruneObject({
  beamWidth: beam?.width,
  lengthPenalty: beam?.penalty,
  temperature,
});
```
