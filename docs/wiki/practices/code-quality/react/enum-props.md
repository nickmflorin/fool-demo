<!-- Rule-sync: 764839f84c4e -->

# Enum Props

A prop whose values come from a string enum is typed as the enum, except on a component a UI package
exposes to other workspaces, where it is the enum's template literal so a consumer can pass the
string.

## The Template Literal Pays for Itself Only Across a Workspace Boundary

A component's prop is stated at the call site, as in `<Button size='sm' />`. Where the prop is typed
as the enum, every consumer imports the enum for the sole purpose of writing one member into one
attribute. Typing the prop as `` `${ButtonSize}` `` removes that import: the template literal type
of a string enum is the union of its values, so the string and the member both satisfy it, and the
package that owns the prop still reads it by member.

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

That saving exists only for a consumer who would otherwise import across a package's public surface.
A component a UI package exposes always has such consumers, because being consumed from other
workspaces is what the package is for.

## A Same-Workspace Prop Takes the Enum

Inside one workspace the import costs nothing, because the component and its callers already read
the same module tree. The template literal then buys nothing and gives something up: a caller can
write the bare string, so a search for the member misses that call site.

```tsx
// app/features/room/components/RoomBanner.tsx, invented for the example.
import { RoomStatus } from '~/domain/room/types';

// Correct: the enum and the component share a workspace, so every caller names the member.
export interface RoomBannerProps {
  readonly status: RoomStatus;
}

// Disallowed: nothing is spared by the template literal, and a caller can write the bare string.
export interface RoomBannerProps {
  readonly status: `${RoomStatus}`;
}
```

## A Field a Consumer Branches On Takes the Enum

A contract package exists to be imported: its consumers switch over a status, compare it and branch
on it, and a branch needs a member to name. Typing a contract field as the template literal hands
those consumers bare strings with nothing to import.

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
