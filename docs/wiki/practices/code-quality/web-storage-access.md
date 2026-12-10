<!-- Rule-sync: e14a8bd8efba -->

# Web Storage Access

Code that reads or writes `localStorage` or `sessionStorage` reads after hydration, through an
accessor that cannot throw, and stores only what the browser reads back.

## Content

[URL-Resolvable State](../ui/design/url-state.md) decides which state may live in web storage at
all: only state the first render ignores. This page covers how the code that touches storage is
written once that decision is made. Web storage differs from the other places state lives in three
ways: the server cannot read it, it throws more readily than its API suggests, and every script the
origin runs can read it. Each difference is one section below.

### What Belongs Here

This page sets when storage is read, how an accessor behaves where storage is absent or throws, how
a key is named and versioned, and what a stored value may contain. The rule does not reach a test
file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

One neighboring subject has a page of its own:

- **Which state belongs in the URL, a cookie or web storage**:
  [URL-Resolvable State](../ui/design/url-state.md)

## Storage Is Read After Hydration

A server-rendered component that reads storage during render disagrees with the HTML it hydrates,
because the server rendered the default and the browser's first render finds the stored value. The
read therefore happens after hydration: behind a flag that turns true once the page has hydrated, in
an event handler, or in a subtree that renders only in the browser. Reading it in an effect and
setting state from there is the shape `react-hooks/set-state-in-effect` reports, so the flag is the
form to reach for.

```tsx
// Disallowed: the browser's first render reads storage and the server's cannot, so the two disagree
// for every reader who dismissed the hint.
const RosterHint: FC = () => {
  const [isClosed, setIsClosed] = useState(isRosterHintDismissed);
  /* ... */
};

// Correct: `useIsHydrated` is false through hydration and true after it, so the first render
// matches the server's and the stored value applies once the page has hydrated.
const RosterHint: FC = () => {
  const isHydrated = useIsHydrated();
  const [isClosed, setIsClosed] = useState(false);
  const isDismissed = isClosed || (isHydrated && isRosterHintDismissed());
  /* ... */
};
```

## An Accessor Cannot Throw

Web storage throws more readily than its API suggests. A read or a write fails where the reader has
disabled storage, where the quota is full, and in some browsers' private windows, and the global is
absent altogether on the server and in a test that stubs it out. An accessor that lets any of those
escape turns an optional hint into an error boundary, so every accessor returns its default where
the global is missing and catches what the call throws:

```typescript
// app/lib/roster-hint.ts

// Disallowed: the key has no namespace or version, and the read throws on the server and wherever
// storage is blocked.
export const isRosterHintDismissed = (): boolean => localStorage.getItem('rosterHint') === 'true';

// Correct: a namespaced, versioned key, a default where storage is absent, and a default where it
// throws.
const RosterHintKey = 'kitchen:roster-hint:v1';

export const isRosterHintDismissed = (): boolean => {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  try {
    return localStorage.getItem(RosterHintKey) === 'true';
  } catch {
    return false;
  }
};
```

The key is namespaced by app because two apps served from one origin share one storage, and it
carries a version because storage outlives deploys. A change to what the key holds bumps the
version, so a value written in the old shape is never read rather than parsed as the new one.

## A Value Is Only the Fields the Browser Reads Back

Anything in web storage is readable by every script the origin runs, and it stays on the device
after the reader signs out. A token or a piece of personal data written there is exposed to both,
and a whole server object written there carries fields nobody reads back. The value is the field the
browser needs and nothing more:

```typescript
// app/lib/last-item.ts
interface SessionRecord {
  readonly accessToken: string;
  readonly itemSlug: string;
  readonly readerEmail: string;
}

const LastItemKey = 'kitchen:last-item:v1';

// Disallowed: the whole record is written, its token and the reader's email included, where any
// script on the origin can read them.
export const rememberLastItem = (session: SessionRecord): void => {
  try {
    localStorage.setItem(LastItemKey, JSON.stringify(session));
  } catch {
    return;
  }
};

// Correct: the one field the browser reads back.
export const rememberLastItem = (session: SessionRecord): void => {
  try {
    localStorage.setItem(LastItemKey, session.itemSlug);
  } catch {
    return;
  }
};
```
