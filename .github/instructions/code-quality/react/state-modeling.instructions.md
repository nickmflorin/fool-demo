---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'State is one typed value that cannot represent an inconsistent combination, never parallel
  primitives kept in sync'
---

<!-- Generated from .rule-library/code-quality/react/state-modeling.md by `yarn rules:build` — edit the library file, never this one -->

# State Modeling

Hold one piece of state per fact, typed so that an inconsistent combination cannot be written.
Several `useState` primitives that describe one fact, and must be updated together to stay
consistent, are one state value declared as several.

The signal is **two setters called from one place**. Where two writes always accompany each other,
the two values are one value:

```tsx
// Disallowed: two spellings of one fact, so the pair can represent "not failed, and here is the
// error", the state a locale change produces when it clears only the flag.
const [scriptFetchErrorRaw, setScriptFetchErrorRaw] = useState<string | undefined>(undefined);
const [scriptFetchFailed, setScriptFetchFailed] = useState(false);

setScriptFetchFailed(true);
setScriptFetchErrorRaw(response.error);

// Correct: absence is the not-failed case, so no combination has to be kept in step and there is
// one setter to get wrong.
const [scriptFailure, setScriptFailure] = useState<{ readonly error?: string } | null>(null);

setScriptFailure({ error: response.error });
```

## Model a Lifecycle as a Discriminated Union

- **Parallel `isUploading`, `error` and `receipt` primitives are one lifecycle declared as three
  values: model it as a discriminated union on a `status` field, with each payload on the state that
  owns it.**
- **The render over it dispatches exhaustively**, per
  `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.

```tsx
// Disallowed: nothing prevents `isUploading` and `error` from both being set, so each reader
// invents its own precedence for a combination that never occurs.
const [isUploading, setIsUploading] = useState(false);
const [error, setError] = useState<Error | null>(null);
const [receipt, setReceipt] = useState<UploadReceipt | null>(null);

// Correct: one value, four states, and the payload is reachable only where it exists.
type UploadState =
  | { readonly status: 'idle' }
  | { readonly status: 'uploading' }
  | { readonly status: 'failed'; readonly error: Error }
  | { readonly status: 'done'; readonly receipt: UploadReceipt };

const [state, setState] = useState<UploadState>({ status: 'idle' });
```

State a source has not delivered yet is a member of its own, per
`docs/wiki/practices/code-quality/react/pending-state-members.md`.

## Derived Values Are Not State

- **During render, compute each value that other state or props determine, and never store and
  synchronize it.**

`docs/wiki/practices/code-quality/react/re-renders/derived-values.md` carries the
derive-during-render form, and
`docs/wiki/practices/code-quality/react/effects/effect-state-resets.md` carries the reset-by-key
form.

## When Separate Primitives Are Right

- **Independent facts stay independent.**
- **Two values a reader can set without regard to each other (a search term and a sort direction, a
  zoom level and a pan offset) are two states, and merging them into one object buys nothing while
  making every write a spread.**
- **The test is whether any combination of their values is meaningless.**
- **If every combination is a state the component can legitimately be in, they are independent; if
  some combination is one the logic never intends, they are one value.**

## Applying the Convention

- **This rule governs new state and deliberate restructures.**
- **Collapse state that predates it when a change already adds to or rewrites it, a cluster whole
  rather than half of it.**

The props analogue (a component's own surface typed so callers cannot express an invalid
combination) is `docs/wiki/practices/code-quality/react/composition.md`.
