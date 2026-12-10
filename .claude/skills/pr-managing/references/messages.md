# The Message `pr-managing` Sends

This page sets the one message `pr-managing` sends to another session. The session that was asked
for the work owns it and does it, so no message hands work over. The only interaction left with
another session is the checkpoint, which asks a session that is writing to the pull request's branch
to commit and push before the owner rewrites the branch.

## The Checkpoint

The checkpoint goes to a session that is writing to the pull request's branch, and to no other. A
parked session receives nothing. At most one checkpoint goes out for each pull request each time the
owner takes over the branch.

```text
Pull request #<n> (<title>, branch <branch>) is being rebased by <owner session name>. Commit and
push your work on this branch now, then carry on. After your push <owner session name> rebases the
branch, so pull the rewritten branch before your next change.
```

The owner proceeds once that session pushes, or once the rewrite grace of the rebase ends, whichever
comes first. A session that never sees the message is covered by the grace and the rescue of its
unpushed work.
