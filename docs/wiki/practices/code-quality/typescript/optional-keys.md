<!-- Rule-sync: 3551fe306a8b -->

# Optional Keys

<!-- illustrative-names: @larder/lib -->

This page sets how an object whose keys may be absent is built.

## Content

An object whose keys may be absent is built with `pruneObject`, from `@larder/lib/primitives`. Every
key is written once with its value, `undefined` or not, and the call leaves out each key whose value
is `undefined` and types that key as optional.

The rule exists because of `exactOptionalPropertyTypes`. The workspaces that opt into it set it in
their own `tsconfig.json`, and under it an optional key may be absent but may not be present holding
`undefined`. A value that may be undefined therefore cannot be assigned to an optional key directly,
and the workaround the flag invites is one conditional spread per key:
`...(value === undefined ? {} : { key: value })`. Each one restates the key's name inside a
condition, so an object with four optional keys reads as four conditions and buries the shape it
builds. `pruneObject` states the shape once and leaves the absence to one call, and its return type
makes each undefined-admitting key optional, so the result is assignable where the flag is on.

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

`pruneObject` leaves out `undefined` and nothing else. A key holding `null`, `0`, `''` or `false`
stays, because each of those is a value the reader of the object can act on, where `undefined` on an
optional key only ever means that the key is not there.

### What Belongs Here

This page sets how an object literal with optional keys is written: when it is pruned, when it is
not, and when a conditional spread is still the right form.

### What Does Not

Two neighboring subjects have pages of their own:

- **How an object derived from another passes its properties through**:
  [Object Mapping](./object-mapping.md)
- **How a type declares its optional members**: [Types and Interfaces](./types-interfaces.md)

## A JSON Payload Needs Neither

`JSON.stringify` leaves out every key whose value is `undefined`, so a body serialized as JSON,
whether by the caller or by a request client that serializes it before sending, is written with its
undefined values in place. Pruning it, or guarding its keys with spreads, repeats what serialization
already does, and the payload is typed as a body rather than as a shape the flag constrains.

```typescript
// Correct: `JSON.stringify` drops the seed when it is undefined.
await fetch(completionsUrl, {
  body: JSON.stringify({ model, seed: options.seed, temperature }),
  method: 'POST',
});

// Disallowed: the spread guards a key the serializer would have dropped anyway.
await fetch(completionsUrl, {
  body: JSON.stringify({
    model,
    ...(options.seed === undefined ? {} : { seed: options.seed }),
    temperature,
  }),
  method: 'POST',
});
```

## Keys Present Together Stay One Spread

The spread is still right in one case. Where several keys are present together under one condition,
they stay one conditional spread, in a JSON payload as much as in a typed object: writing them
separately would repeat the condition once per key, and a reader could no longer see that the keys
arrive as a group.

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

## Applying the Convention

The rule governs new objects and objects already being edited. A conditional spread already in the
tree is converted when a change already touches the object, and is not swept as a side effect of
unrelated work.
