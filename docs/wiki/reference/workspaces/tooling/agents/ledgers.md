# Ledgers

This page describes where the three ledgers the hooks and the `local-verifying` skill keep are
stored, why they sit outside the tree, and how a suite moves them. The three are the
touched-checkout records (the checkouts each session touched), the local-verifying marks (the tree
each checkout last passed its checks over, which the push gate reads) and the session ledger (which
checkout and branch each live session works in).

## Where the Ledgers Live

The three ledgers live in the OS temp directory rather than in the tree. A worktree cannot read
another checkout's files, so a ledger kept inside one checkout would be invisible to the sessions
working in the others. Each ledger reads an environment variable that moves it to another directory,
which is how the suite keeps its state apart from a real session's:

```bash
TOUCHED_CHECKOUTS_STATE_DIR=/tmp/touched-checkouts-test                   # @tooling/github, checkouts/touched.mts
LOCAL_VERIFYING_MARKS_STATE_DIR=/tmp/local-verifying-marks-test           # skills/local-verifying/marks.mts
SESSION_LEDGER_STATE_DIR=/tmp/session-ledger-test                         # sessions/records.mts
```
