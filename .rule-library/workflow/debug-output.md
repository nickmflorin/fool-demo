---
description:
  'Never commit debugging output: a log, a debugger statement or a dump added to inspect a run is
  stripped before the commit, whatever the scope of the request'
paths:
  - '**/*'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:no-console', 'eslint:no-restricted-properties']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['security.exposure', 'simplicity.redundancy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/debug-output.md -->

# Debug Output

Never commit a line that exists to inspect a run: a `console.log` of a value, a `debugger`
statement, a `print` in a Python module, a dumped object, a temporary `console.table`.

```tsx
// Disallowed: added to see what the roster held, and committed with the change around it.
const roster = useRoster();
console.log({ roster });

// Correct: the inspection is gone before the commit, and the change stands on its own.
const roster = useRoster();
```

Output the program means to produce is not debugging output: a `logger.warn` recording a fallback,
or the `console.warn` a `catch` writes where no logger exists, stays.
`docs/wiki/practices/code-quality/error-handling/surfacing.md` governs that output.

```typescript
// Correct: the program reports a fallback it chose, at a level, where no logger exists.
try {
  return await shelf.listSavedResponses(userId);
} catch (error) {
  /* eslint-disable-next-line no-console -- no structured logger is available in the web loaders. */
  console.warn('The saved responses could not be loaded, rendering the empty shelf', error);
  return [];
}

// Disallowed: the error is dumped to see what it held, and the catch reports no fallback it chose.
try {
  return await shelf.listSavedResponses(userId);
} catch (error) {
  console.log({ error });
  return [];
}
```

## The Request's Scope Does Not Reach It

"Commit everything" means every change the work consists of, never the inspection left behind while
doing it. The debug line comes out of the commit whoever wrote it, the session or the developer in
an uncommitted edit the commit is sweeping up, and the commit report says it was left out.

- **A debug line comes out of the commit whoever wrote it, and the commit report says it was left
  out.**

## Read the Staged Diff Before Committing

`no-console` does not catch it everywhere. A file or directory its workspace config exempts, such as
a CLI script directory, runs with the rule off. No lint rule reads a Python `print`, and none
reports a `logger.debug` left behind to inspect a run, which is a call to the app's own logger and
reads as output the program meant to produce. Once the paths the commit names are staged, read their
staged diff for added inspection lines before every commit.

- **Read the staged diff of the paths a commit names for added inspection lines before every commit,
  as the command below prints it.**

```bash
git diff --cached -- <paths>
```

## A Committed Debug Line Is Removed in the Next Commit

- **Once a debug line has been committed, remove it in its own commit and say so.**
- **Never rewrite pushed history to erase a committed debug line.**
