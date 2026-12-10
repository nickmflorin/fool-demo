---
description:
  'New code never calls, renders, extends or re-exports a declaration marked @deprecated; code
  copied or moved as-is keeps its call only where replacing it would widen the change'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'model'
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.dependencies']
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/deprecated-apis.md -->

# Deprecated APIs

New code never calls, renders, extends or re-exports a declaration whose JSDoc carries
`@deprecated`. The tag names what replaces it, and the replacement is what the new code uses. Take a
shared component whose tag names its replacement:

```tsx
// @ui/base/features/rooms/RoomStatusBanner.tsx — invented, declared here for the example.
/**
 * Renders a room's status as a banner.
 *
 * @deprecated Use {@link RoomNotice} from '@ui/base/components/notices'.
 */
export const RoomStatusBanner: FC<RoomStatusBannerProps> = props => {
  /* ... */
};
```

```tsx
// Disallowed: `RoomStatusBanner` carries @deprecated, and this page adds a caller to migrate.
import { RoomStatusBanner } from '@ui/base/features/rooms';

<RoomStatusBanner status={room.status} />;

// Correct: the replacement the tag names, so the page is never part of the migration.
import { RoomNotice } from '@ui/base/components/notices';

<RoomNotice status={room.status} />;
```

## A Replacement the Tag Places in the Consumer Is Declared There

- **Where the tag says the replacement belongs to the consuming application, declare it there, in
  the layer `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` places it in.**
- **Never copy the deprecated body into the call site.**

```typescript
// @ui/base/features/rooms/use-room-reconnect.ts — invented, declared here for the example.
/**
 * Reconnects to a room after its connection drops.
 *
 * @deprecated Declare the hook in the consuming application, which owns the room connection.
 */
export const useRoomReconnect = (roomName: string): void => {
  /* ... */
};
```

```typescript
// Disallowed: the shared hook carries @deprecated, and its tag names no drop-in replacement.
import { useRoomReconnect } from '@ui/base/features/rooms';

// Disallowed: the copied body keeps the dependency the tag warns about, under a name no search for
// the old one finds.
const useRoomReconnect = (roomName: string): void => {
  /* ... */
};

// Correct: the application declares the hook in its own feature, where the room connection lives.
import { useReconnectRoom } from '~/features/rooms/hooks/use-reconnect-room';
```

## Copied or Moved Code Keeps Its Call

- **Code carried across as it stands (a component extracted from a route, a module moved between
  folders, a block copied into a new file to be adapted later) keeps a deprecated call where
  replacing it would widen the change past what it was for.**
- **The exemption lasts as long as the code stays as it was carried.** The first change that edits
  it for its behavior replaces the call.

## What the Linter Reaches

`larder/no-deprecated-imports` reports only the imports a workspace lists as ones it is migrating
off (`docs/wiki/practices/monorepo/guardrails/eslint.md` carries how a workspace composes it).
Nothing reports a deprecated declaration no workspace has listed, so the tag seen on hover is the
signal, and review holds the rest.
