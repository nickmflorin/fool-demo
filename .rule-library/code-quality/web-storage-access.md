---
description:
  'Web storage is read after hydration, through an accessor that returns its default where storage
  is absent or throws, under a namespaced versioned key, and holds only the fields the browser reads
  back'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.data']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/web-storage-access.md -->

# Web Storage Access

Code that reads or writes `localStorage` or `sessionStorage` reads after hydration, through an
accessor that cannot throw, and stores only what the browser reads back. Which state may live in web
storage at all is `docs/wiki/practices/ui/design/url-state.md`.

## Storage Is Read After Hydration

- **Read storage behind a flag that turns true once the page has hydrated, in an event handler, or
  in a client-only subtree.** A read during a server-rendered component's first render disagrees
  with the server's HTML.

## An Accessor Cannot Throw

- **Every accessor returns its default where the storage object is undefined**, which covers the
  server and a test that stubs it out.
- **Every read and write sits in a `try`/`catch`.** Both throw where storage is disabled, full or
  blocked by a private window.
- **A key is namespaced by app and carries a version, `kitchen:roster-hint:v1`.**
- **A change to the stored shape bumps the version**, so a value in the old shape is never parsed as
  the new one.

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

## A Value Is Only the Fields the Browser Reads Back

- **A value is never a token, personal data or a whole server object, only the fields the browser
  reads back.**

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
