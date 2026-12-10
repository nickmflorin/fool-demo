---
name: sync
description: >-
  Updates the ledger with what has since landed, first from git and then from the tracker the
  repository configures. Use when the developer says "sync the observations", "what has been fixed
  since", "update the improvement ledger", or invokes /improve:sync, with --dry-run to report
  without recording.
argument-hint: '[--since <duration>] [--all] [--dry-run]'
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *)
---

# Sync

This skill reads what the observations reference and records the result. It reads nothing that no
observation references, so its cost follows the number of tracked references and never the size of a
tracker. The command line tool is `node "${CLAUDE_PLUGIN_ROOT}/bin/improve"`.

1. Run `improve sync --json` with the arguments passed through. It fetches, resolves branch and
   session references against git, and prints every resolution it set. With `--dry-run`, run
   `improve sync --dry-run --json` instead, which writes nothing, and record nothing in later steps.
2. Report what git resolved, one line per observation.
3. The command also prints every reference of another kind that it cannot resolve. Read
   `improve config get tracker`. If it is unset, report the references and stop.
4. For each unresolved reference, follow the tracker paragraph verbatim to read its state. Do not
   read anything the paragraph does not describe.
5. Record each result with
   `improve resolve <id> --kind <fixed|in-pr|in-flight|noop> --source sync [--pr <n>] [--commit <sha>]`.
   Never change a resolution that is already `fixed`.
6. Report what resolved, what is still in flight, and the references the tracker paragraph could not
   resolve.
