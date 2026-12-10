<!-- Rule-sync: 64cbabcf3404 -->

# Debug Output

A line added to inspect a run never reaches a commit, whatever the scope of the request that
produced the commit.

## Content

A `console.log({ roster })` tells its author what a value held at one moment of one run. To everyone
who reads the file afterwards it is a line with no purpose, and in a browser bundle it is output
every visitor's console prints. It costs nothing to remove before the commit and a change of its own
to remove after.

### What Belongs Here

This page sets what counts as debugging output, why a broad commit request does not cover it, and
what happens to one that has already been committed.

### What Does Not

Two neighboring subjects have pages of their own:

- **Logging the program means to produce, such as a warning recording a fallback or an error a
  `catch` reports**: [Surfacing](../code-quality/error-handling/surfacing.md)
- **Which ESLint rules report console calls, and where they are relaxed**:
  [ESLint](../code-quality/guardrails/eslint.md)

## Inspection Lines Are Scaffolding

Never commit a line that exists to inspect a run: a `console.log` of a value, a `debugger`
statement, a `print` in a Python module, a dumped object, a temporary `console.table`.

```tsx
// Disallowed: added to see what the roster held, and committed with the change around it.
const roster = useRoster();
console.log({ roster });

// Correct: the inspection is gone before the commit, and the change stands on its own.
const roster = useRoster();
```

The test is intent, not the method called. A `console.warn` in a `catch` with no logger to reach is
output the code means to produce, and stays:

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
doing it. The debug line comes out of the commit whoever wrote it (the session, or the developer in
an uncommitted edit the commit is sweeping up), and the commit report says it was left out.

Flagging a debug line after the commit is not the same as leaving it out. By then it is in history,
and on a pushed branch it is on the host.

## Read the Staged Diff Before Committing

`no-console` sits at `error` in the shared configuration, but it does not catch every case. A file
or directory its workspace config exempts, such as a CLI script directory, runs with the rule off.
No lint rule reads a Python `print`, and none reports a `logger.debug` left behind to inspect a run:
that is a call to the application's own logger, indistinguishable to a linter from the output the
program means to produce. Once the paths the commit names are staged, read their staged diff for
added inspection lines before every commit rather than relying on the linter to have found them.
Naming the paths keeps the read to what this commit carries, not whatever else the index holds:

```bash
git diff --cached -- <paths>
```

## A Committed Debug Line Is Removed in the Next Commit

Once a debug line has been committed, remove it in its own commit and say so. Rewriting pushed
history to erase a log costs everyone else on the branch a force-push, and unlike a secret the line
exposes nothing a later commit fails to withdraw. The removal commit is the record.
