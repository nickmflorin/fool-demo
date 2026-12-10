---
description:
  "A prop whose values come from a string enum is typed as the enum, except on a component a UI
  package exposes to other workspaces, where it is the enum's template literal so a consumer can
  pass the string"
paths:
  - '<frontend-workspace>/**/*.<typescript>'
  - '<ui-workspace>/**/*.<typescript>'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.typing', 'architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/enum-props.md -->

# Enum Props

Type a prop whose values come from a string enum as the enum. The one exception is a component a UI
package exposes, whose prop is typed `` `${Enum}` ``.

- **A component a UI package exposes** takes `` `${Enum}` ``, because its consumers sit in other
  workspaces. A consumer writes `<Button size='sm' />` with no import, and may still write
  `<Button size={ButtonSize.Sm} />`. The package keeps the `enum` and reads the value by member.
- **Every other prop takes the enum**: a prop on a component in an application, and a prop on a
  component a UI package keeps to itself.
- **A prop derived from an exposed component's props** keeps the type it derives, as `Pick` and
  `ComponentProps` give it.
- **Anything other than a prop takes the enum**: a function's parameter, and a field a consumer
  reads back and branches on, such as an API contract's.

```tsx
// ui/base/src/components/buttons/legacy/Button.tsx, invented for the example.
export enum ButtonSize {
  Lg = 'lg',
  Sm = 'sm',
}

// Correct: a consumer in another workspace writes <Button size='sm' /> with no import.
export interface ButtonProps {
  readonly size: `${ButtonSize}`;
}

// Disallowed: every consumer imports the enum to write one member into one attribute.
export interface ButtonProps {
  readonly size: ButtonSize;
}
```

```tsx
// app/features/room/components/RoomBanner.tsx, invented for the example.
import { RoomStatus } from '~/domain/room/types';

// Correct: the enum and the component share a workspace, so the prop takes the enum.
export interface RoomBannerProps {
  readonly status: RoomStatus;
}

// Disallowed: nothing is spared by the template literal, and a caller can write the bare string.
export interface RoomBannerProps {
  readonly status: `${RoomStatus}`;
}
```

```typescript
// packages/session-contract/src/types.ts, invented for the example.
// Correct: a contract field is typed as the enum, so a consumer's switch names the members.
export interface SessionSummary {
  readonly status: SessionStatus;
}

// Disallowed: the template literal leaves a consumer comparing bare strings with nothing to import.
export interface SessionSummary {
  readonly status: `${SessionStatus}`;
}
```
