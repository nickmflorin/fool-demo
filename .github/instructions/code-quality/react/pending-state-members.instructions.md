---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'State a source has not delivered yet is a union member of its own, never a default value of a
  received member'
---

<!-- Generated from .rule-library/code-quality/react/pending-state-members.md by `yarn rules:build` — edit the library file, never this one -->

# Model State Not Yet Received as a Member of Its Own

State a message or a source has not delivered yet is a member of its own, never a default value of a
received member.

- **Never default a received member to stand for the value not yet received.** A default that a
  received message can also carry makes "not yet received" and "received the default" the same
  value, and a flag added to tell them apart is a parallel primitive.
- **Close the fields the not-yet-received member lacks with `?: never`.** A reader then narrows on
  the discriminant instead of checking a flag, per
  `docs/wiki/practices/code-quality/typescript/discriminated-unions.md`.

```tsx
// Disallowed: the default mode is also a mode a message can carry, so a third primitive has to
// record whether any message has arrived, and the three are set together.
const [mode, setMode] = useState<Mode>('standard');
const [reason, setReason] = useState<null | string>(null);
const [isModeReceived, setIsModeReceived] = useState(false);

// Correct: one value, and the state before the first message is a member of its own.
type ModeState =
  | { readonly status: 'pending'; readonly mode?: never; readonly reason?: never }
  | { readonly status: 'received'; readonly mode: Mode; readonly reason: null | string };

const [modeState, setModeState] = useState<ModeState>({ status: 'pending' });
```
