# The Shell Write Report

This page describes the report on files a shell command writes. The write gate runs on `Edit`,
`Write` and `MultiEdit` alone, so such a file never meets it. At the end of a turn,
`shellWriteReportOf` in `tooling/agents/src/rules/reads/shell-writes.mts` names each such file
beside the rules the context never read. How the gate judges a write it does meet is
[The Write Gate](./index.md).

## Where a Shell Write Is Reported

Two hooks make the report, one for each kind of context, and each puts it in the block that holds
the end of a turn. The main context's block carries it in a file and points to that file, and a
subagent's block carries it inline:

| Context          | Event          | Hook                        | Where the report sits                               | What else the block carries                   |
| ---------------- | -------------- | --------------------------- | --------------------------------------------------- | --------------------------------------------- |
| The main context | `Stop`         | `write-scope-reminder stop` | A file under `.cache/stop-notices/`, one per notice | The advisory rules never read                 |
| A subagent       | `SubagentStop` | `doc-debt-report`           | Inline in the block                                 | The doc-debt ledger lines not yet handed back |

The main context's block names the sections the file holds with their counts and the file's absolute
path, and tells the session to read the file and act on it. The file sits inside the checkout
because Claude Code prompts for, or refuses, a read outside the working directory in several
permission modes. Each write first removes the notices older than `StopNoticeRetentionMs`, declared
in `tooling/monorepo/src/config/stop-notices.mts`. Where the file cannot be written, the block
carries the full text instead.

The report holds the turn once and never denies a tool call, and a turn already answering a stop
hold is let end. Each file and rule is named once in each context, until a compaction removes
[the record of the naming](../loading-state.md#shell-write-claims). The report is on by default, and
`SHELL_WRITE_REPORT_MODE=off` leaves it out, as [Hook Overrides](../../settings/hooks/overrides.md)
lists. A [bulk edit](./index.md#the-parts-of-the-gate) skips the stop mode, so the main context then
gets no report, while a finishing subagent still does.

## Which Shell-Written Files Are Named

A file is named only where all of these are true:

- **Changed**: it differs from `HEAD`, or git neither tracks nor ignores it.
- **Written during a shell command**: its modification time falls while a `Bash` call in the
  context's own transcript runs, from its start to its result, or, for a call run in or moved to the
  background, to the first task notification that names it or the result of a successful `TaskStop`
  of its task, whichever comes first, and the call is not one of the
  [skipped calls](#shell-calls-the-report-skips).
- **Changed after the gate's last write**: where the context also wrote the file through `Edit`,
  `Write` or `MultiEdit` in the turn that is ending, the shell call started in a later message than
  the result of the last such write. Claude Code can land a write while a shell call made in the
  same message runs, so a call from that message never counts.
- **Changed in more than specifiers**: its text differs from its text at `HEAD`, read at the old
  path for a staged rename, in more than module specifiers that the gate's specifier exemption
  covers.
- **Changed in more than layout**: where the file exists at `HEAD`, its text differs from that text
  in more than layout, as the gate's layout exemption judges an edit: whitespace, wrapping, trailing
  commas, quote style and a comment's rewrapped prose in a script or a JSON file, and rewrapping,
  list and table padding, blank-line counts and a fenced block's indentation at the same nesting
  depth in Markdown. A file absent at `HEAD` is never left out for its layout.
- **Changed in more than its pins**: where the file exists at `HEAD`, its text differs from that
  text in more than its `Rule-sync` pin lines, which `yarn rules:repin` rewrites. The comparison
  with layout above drops the pin lines from both texts first, so a page whose pins changed beside a
  rewrap is left out too.
- **Not written by another context**: no undenied `Edit`, `Write` or `MultiEdit` of the file by
  another context of the same session, or by any context of another session of the checkout, spans
  the file's modification time, from that call to its result. A context is the main conversation or
  a subagent, and a session of the checkout is one launched in the checkout, in one of its
  subdirectories or in one of its worktrees.
- **Authored**: it sits outside `.store/.data.local/` and `.cache/`, and its text carries no marker
  of a generated file or region.
- **Held on an unread rule**: a write of its change would be held on a rule the context has neither
  read nor been carded for.

A deleted file is never named. The modification time and the session's transcripts are the only
evidence of who wrote a file, so a file that a shell command of another context or another session
writes while the command runs is named too, and so is a file a person edits by hand in the editor.

### Shell Calls the Report Skips

The report skips a `Bash` call where every statement of the call is of one kind:

- **Git's own work**: each statement is a `git` command.
- **A fixer run**: each statement is `yarn exec prettier-write`, `yarn eslint:root:format`,
  `yarn eslint:format`, `yarn format`, or `yarn workspace <name>` followed by a shared workspace
  script that rewrites files, which is any script whose command runs a formatter or passes `--fix`
  or `--write`. `SharedWorkspaceScriptCommands` in `tooling/monorepo/src/config/monorepo.mts`
  declares those scripts.

In a skipped call of either kind, a statement may pipe into `cat`, `cut`, `grep`, `head`, `rg`,
`tail` or `wc`. A call that redirects to a file or runs a substitution is never skipped, and each
line of a heredoc counts as a statement. The test ignores quoted text, apart from a substitution
inside double quotes, except that a command piping into `rg` is never skipped where it carries
`--pre`, which runs a preprocessor command, or any quote, `$`, backslash, brace or glob character,
since each can spell that flag.

A skipped fixer run still moves the modification time of each file it rewrites. A file that an
earlier shell call wrote, and a fixer then rewrote, is therefore not named.

## How a Shell-Written File Is Judged

The report judges each file as a write of its whole present text over its text at `HEAD`, and a
rename git has staged is compared with the text at the old path. It names the rules the gate's own
decision would hold that write on, and never an advisory rule. The test for carried text does not
run, so text a command copies into a new file is judged as new.

A rule counts as met only where it is recorded as read or carded in the context. A card that a
denial carried also counts where the context's transcript shows that denial's result, holding the
card's text, reached the model, as it does at the gate, so a denial whose write was never retried
still releases its rule. An agent's preloaded card bundle is released before the report judges its
files, so a bundle counts as carded before the agent's first gate call.

## Shell Writes That Go Unreported

The report misses some shell changes to a file that the context also writes through `Edit`, `Write`
or `MultiEdit` in the turn that is ending:

- **A change before a later write**: the context writes the file after the shell changes it. The
  file's modification time is then the later write's, so the gate judges that write, and nothing
  judges the shell's change inside it.
- **A change from an earlier call**: a shell call, in the background or not, that started before the
  result of the last such write was recorded changes the file after that write. The report does not
  count the call, because only a call that starts after that result counts as writing after the
  write.
