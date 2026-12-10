<!-- Rule-sync: c3914b64248d -->

# Deprecated APIs

This page sets what new code does when the declaration it reaches for carries `@deprecated`, and the
one kind of change allowed to keep such a call.

## Content

A `@deprecated` tag is a migration in progress. Somebody decided the declaration should go, named
what replaces it, and left the old one standing so its existing callers keep working until each is
converted. Every new caller written against the old declaration lengthens that migration by one call
site, and it does so in code nobody has yet reviewed as migration debt.

### What Belongs Here

This page governs reaching for a declaration that carries `@deprecated`, where its replacement goes
when the tag names the consumer as its home, and the exemption for code carried across unchanged.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which imports a workspace refuses by name, and at what severity**: the
  `larder/no-deprecated-imports` section of [ESLint Configuration](../monorepo/guardrails/eslint.md)
- **Writing the `@deprecated` tag itself**: the tag vocabulary in
  [JSDoc Format](./style/commenting/jsdoc/format.md)

## New Code Uses the Replacement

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

The cost of the old call is not visible at the call site. It compiles, it renders, and it behaves
exactly like the replacement today. What it costs is the day the old declaration is deleted: every
caller written after the tag landed is one more file the deletion has to touch, and one the author
of the deletion never saw being written.

## A Replacement the Tag Places in the Consumer Is Declared There

Some tags name no drop-in replacement. Take a hook in a shared UI package that reconnects to a room
after its connection drops: it needs the room connection, which belongs to the application, so its
tag says the hook belongs in the consuming application. New code then declares the hook in the
application, in the layer [Frontend Source Layout](../monorepo/structure/apps/frontend/layout.md)
places it in, rather than calling the shared one "until the app has its own".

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

The application's own hook takes the room connection from the application:

```typescript
// app/features/rooms/hooks/use-reconnect-room.ts — invented, declared here for the example.
export const useReconnectRoom = (roomName: string): void => {
  const connection = useRoomConnection(roomName);
  /* ... reconnects through `connection` after it drops */
};
```

Each form below is the same component, which reconnects its room the one way the form names:

```tsx
// app/features/rooms/components/RoomPanel.tsx

// Disallowed: the shared hook carries @deprecated, and its tag names no drop-in replacement.
import { useRoomReconnect } from '@ui/base/features/rooms';

export const RoomPanel: FC<RoomPanelProps> = ({ roomName }) => {
  useRoomReconnect(roomName);
  /* ... */
};

// Disallowed: the copied body keeps the dependency the tag warns about, under a name no search for
// the old one finds.
const useRoomReconnect = (roomName: string): void => {
  /* ... */
};

export const RoomPanel: FC<RoomPanelProps> = ({ roomName }) => {
  useRoomReconnect(roomName);
  /* ... */
};

// Correct: the application declares the hook in its own feature, where the room connection lives.
import { useReconnectRoom } from '~/features/rooms/hooks/use-reconnect-room';

export const RoomPanel: FC<RoomPanelProps> = ({ roomName }) => {
  useReconnectRoom(roomName);
  /* ... */
};
```

The first disallowed form is the obvious one, and the second is the tempting shortcut around it:
copy the deprecated body into the call site. That removes the tag from view and keeps everything the
tag was warning about: the same dependency, now in a file the migration will not find by searching
for the old name.

## Copied or Moved Code Keeps Its Call

Code carried across as it stands (a component extracted from a route, a module moved between
folders, a block copied into a new file to be adapted later) keeps a deprecated call where replacing
it would widen the change past what it was for. A move is reviewed as a move: the reviewer reads it
for what went where, and a replacement folded into it is a behavior change hidden in a diff that
reads as relocation.

The exemption lasts as long as the code stays as it was carried. The first change that edits the
carried code for its behavior replaces the call, exactly as it would for any other new code.

## What the Linter Reaches

`larder/no-deprecated-imports` reports the imports a workspace lists as the ones it is migrating
off, and [ESLint Configuration](../monorepo/guardrails/eslint.md) carries how a workspace composes
it. The list is the workspace's to keep, and nothing reports a deprecated declaration no workspace
has listed, so the tag seen on hover is the signal, and review holds the rest.
