# The State a Rule's Loading Keeps

This page describes the sentinels, records and ledger the hooks keep to remember what has loaded in
a session, and what a compaction leaves of them. How a rule reaches a session is
[How a Rule Reaches a Session](./loading.md).

## What the State Remembers

The gate remembers a session in small files under one directory, `WRITE_SCOPE_REMINDER_STATE_DIR`,
and each file's name starts with the session id, followed by a rule or a context where the record is
kept for one. The diagram lists the files with the part that writes each one, the part that reads
it, and what a compaction does to it; `<id>` is the `agent_id` of a subagent, and a `/` in a stem is
written `__`:

```text
<state dir>/                       written by          read by             on a compaction
├── <session>-<stem>               the gate            the gate            removed
├── <session>-<stem>.read          the recorder        the gate            kept
├── <session>-<stem>.<id>.read     the recorder        the gate            kept
├── <session>-<stem>.carded        the gate,           the gate            kept
│                                  the recorder
├── <session>-<stem>.carded-pending
│                                  the gate            the gate            removed
├── <session>-<stem>.<id>.carded   the gate,           the gate            kept
│                                  the recorder
├── <session>-<stem>.<id>.carded-pending
│                                  the gate            the gate            removed
├── <session>-.<id>.bundle-released
│                                  the gate            the gate            kept
├── <session>-<stem>.advised       the gate            the gate,           kept
│                                                      the stop mode
├── <session>-<stem>.<id>.advised-in-agent
│                                  the gate            the gate            kept
├── <session>-.<id>.paths-read     the recorder        the gate            kept
├── <session>-.<id>.paths-carried-ahead
│                                  the gate            the gate            kept
├── <session>-.paths-written       the recorder        the stop mode       kept
├── <session>-.<id>.paths-written  the recorder        doc-debt-report     kept
├── <session>-shell-write-<hash>   the stop mode       the stop mode       removed
├── <session>-shell-write.<id>-<hash>
│                                  doc-debt-report     doc-debt-report     removed
├── <session>-doc-debt-notified    doc-debt-notice     doc-debt-notice     removed
└── <session>-doc-debt             the gate,           doc-debt-report,    kept
                                   the recorder,       doc-debt-notice,
                                   doc-debt-report,    yarn rules:doc-debt
                                   yarn rules:doc-debt
```

The subsections that follow the diagram describe its main records, and then what a compaction does
to the state:

1. **Read Sentinels**: one rule read in full by one context
2. **Carded Sentinels**: one rule whose requirements card one context was handed
3. **Advised Records**: the files an advisory rule was listed against in one context
4. **Path Logs**: the files one context read or wrote, and those needing no further cards ahead
5. **Shell Write Claims**: the files and rules the shell write report has named in one context
6. **The Doc-Debt Ledger**: the declarations a context outside the prose audience left owing prose

### Read Sentinels

A read sentinel records one rule read in full by one context, and its name carries the reader's
`agent_id`, or none for the main thread. The gate looks a write's rules up under the writing
context's own `agent_id`, so a read releases a hold only in the context that made it:

- **A subagent's read releases nothing for the session that dispatched it.**
- **A fresh subagent releases nothing for an earlier one.**
- **The dispatch itself releases nothing**, because the `Agent` call returns at launch, before the
  subagent has read anything.

### Carded Sentinels

A carded sentinel records one rule whose requirements card a context was handed, and it holds the
card's body digest. Two conditions limit what it releases:

- **It counts only while the digest matches**: the gate counts it as a release only while the rule's
  current digest matches, so a rule edited after its card was rendered holds a write again.
- **It is keyed on the `agent_id`** in the same way as a read sentinel, so a card carried in one
  context releases nothing in another.

A card that a denial carries is first written to a `.carded-pending` record, as a line holding the
denying call's id and the digest. Each later denial that carries the card adds a line, and the
record keeps the latest `PendingCardLimit` of them. The gate records a carded sentinel once the
context's own transcript shows all of the following for any one of the recorded calls:

1. **The result**: the transcript holds the carrying call's result.
2. **The text**: that result holds the card's exact text.
3. **The receipt**: a model request or a later assistant message follows the result.

[The Write Gate](./write-gate/loading.md#what-releases-a-hold) says which lines count as a receipt,
and why the gate reads the card's text out of the result.

A full read of a card file records a carded sentinel at once, and so does a preloaded card bundle at
a subagent's first gate call. A preloaded card releases its rule only where the agent's transcript
holds the card's marker with a digest that matches the rule's current one, and the card's whole text
after the marker. A `.bundle-released` record, one per agent, keeps the gate from reading the
transcript for preloaded cards again.

### Advised Records

An advised record lists the files an advisory rule was listed against in one context, so the rule is
listed once per file. Its two forms do different work:

- **`.advised`**: the stop mode reads and deletes the main context's records to raise an unread rule
  once at the end of a turn
- **`.advised-in-agent`**: a subagent's record only keeps its listing from repeating

### Path Logs

A path log lists files for one context, each path relative to its checkout and recorded once. There
are three kinds:

- **`.paths-read`**: the files a subagent has read, apart from rules and card files. The main
  context's reads are not logged.
- **`.paths-carried-ahead`**: the files a subagent read whose
  [cards ahead](./write-gate/loading.md#cards-carried-ahead) need no further offer
- **`.paths-written`**: the files a context's writes landed in. The stop mode reads and deletes the
  main context's log, and raises an unread advisory rule only for a file the log lists. The
  [shell write report](./write-gate/shell-writes.md) leaves out every file a context's log lists,
  and `doc-debt-report` reads and deletes a subagent's log for that.

### Shell Write Claims

A shell write claim records that the [shell write report](./write-gate/shell-writes.md) named one
file beside one rule in one context, and its name ends in a digest of the two. The report writes the
claim as it names the pair, and names no pair that already has one.

### The Doc-Debt Ledger

The doc-debt ledger holds one line per agent, file and declaration that a context outside the prose
audience touched: the declaration owes a block, or carries one the write may have made stale.

Two parts append entries to it:

- **The recorder** appends after each such write, except a write that changes only prose and only
  mildly.
- **The gate** appends a file-level `(file)` line of kind `inline` when `PROSE DEFERRED` refuses an
  inline comment.

The file is append-only and replayed in order, and it holds three kinds of line:

- **An entry**: one declaration owing prose
- **A `-cleared` tombstone**: the line a `--clear` run appends
- **A `-reported` mark**: records every line a `SubagentStop` has already handed back, so a line is
  handed back once

Two commands read and clear it:

- **`yarn rules:doc-debt --session <id>`** prints the ledger.
- **`yarn rules:doc-debt --session <id> --clear <agentId> --file <path>`** appends a tombstone that
  removes one agent's lines, on one file where `--file` is given.

### What a Compaction Keeps

A compaction empties the context, and the `SessionStart` hook clears the session's files to match.
It sorts them three ways:

- **Kept**: the read, carded, bundle-released and advised records and the path logs, so a rule read
  or carded before the compaction holds no write after it
- **Removed**: every other record, so a named rule is named again. A pending card record is removed
  too, since the card it waits on left the context with the rest, and the note does not list it as a
  rule. A shell write claim is removed as well and is not listed either, so the report can name its
  file and rule again.
- **Kept in every mode, and left out of the note**: the doc-debt ledger, because it records work
  owed rather than rules read; the note that names the rules no longer in context does not list it

`WRITE_SCOPE_COMPACTION_MODE=reset` removes the read, carded, bundle-released and advised records
and the path logs as well, so a resumed agent's bundle is read from its transcript again.

Apart from a compaction, a session's startup prunes every file older than a week.
