# pr-progress-panel

The `pr-progress-panel` plugin opens a pane in Claude Code that shows where each pull request an
orchestrating session runs stands. This page covers the command that opens it, the status file it
reads and what each row shows.

## Content

This module describes the plugin's one component, a mod that draws a pane.

### What Belongs Here

How the panel behaves and what it reads belong here.

### What Does Not

Two neighboring subjects are documented elsewhere:

| Not this                                          | It goes here instead                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------ |
| The flow that records the rows the panel shows    | [The pull request workflows](../../../workflows/pull-requests/index.md)        |
| The `pr-managing:status` command that writes them | [The `@tooling/agents` scripts](../../../workspaces/tooling/agents/scripts.md) |

## Opening the Panel

The `/pr-progress` command opens the pane. The mod then reads the session's status every two seconds
and draws what it read:

```text
/pr-progress
```

The panel only reads. It never writes the status file, never changes a pull request and never starts
a session.

## What It Reads

Each orchestrating session has one status file, named for its session id, in the main checkout's
store:

```text
.store/.data.local/statusline/pull-requests/<session id>.json
```

A mod runs without Node's APIs, so it does not open the file itself. It runs the checkout's
`pr-managing:status` script with `show`, and draws the lines that script prints:

```bash
node tooling/agents/src/skills/pr-managing/scripts/status/exec.mts show --session <session id>
```

An absent or unreadable status file prints as one line saying so, and the next read tries the file
again.

## What a Row Shows

Each pull request is one row. The values below are invented to show the layout:

```text
101  Add the export button   review    ■■□□  queue -  writer -  reader 2 reported, 40 s
102  Move the roster filter  address   ■■■□  queue -  writer 1  fix committed, 2 min
103  Rename the speaker      rebase    □□□□  queue 2  writer -  waiting on 102, 5 min
```

| Column     | Holds                                                    |
| ---------- | -------------------------------------------------------- |
| Number     | The pull request's number and its title                  |
| Operation  | Review, re-review, address, fix CI, rebase, verify, land |
| Step       | A step indicator over the operation's steps              |
| Queue      | The pull request's position in the queue, or none        |
| Writer     | The writer working on the pull request, or none          |
| Last event | The last event recorded for it, with its age             |

The rows with no queue position come first, ordered by number, and the queued rows follow in queue
order.
