# Bulk Rebasing From the Asked Session

A developer with many open pull requests needs the same rebase for all of them. The session asked
rebases every stream itself, through the replay script or a `pr-writer` agent, and starts no session
outside the `sessions` mode. This flow is the router in front of the steps in `SKILL.md`: it selects
the pull requests, groups them into streams, rebases each stream and reports.

## Select and Group

Run the script, which reads the live sessions itself from `claude agents --json`. It selects the
pull requests, groups them into streams, and prints one outcome per stream, naming the stream's
owner and the sessions working beside it:

```bash
yarn workspace @tooling/agents pr-rebasing:streams [numbers] [--exclude N,N] [--draft|--no-draft] [--author <login>] [--base <branch>] [--live <id,id>] --session "$CLAUDE_CODE_SESSION_ID"
```

A session checking its own stream passes its id as `--session`. The argument is required, and a
missing or empty id exits 2.

The arguments mean the following:

| Argument              | Effect                                                                     |
| --------------------- | -------------------------------------------------------------------------- |
| Pull request numbers  | name the set explicitly                                                    |
| `--exclude <numbers>` | remove numbers from any set                                                |
| `--draft`             | keep drafts only                                                           |
| `--no-draft`          | keep open pull requests that are not drafts                                |
| `--author <login>`    | select the open pull requests of one author, the signed-in user by default |
| `--base <branch>`     | keep the pull requests whose base is that branch                           |
| `--live <ids>`        | replace the agents listing with session ids, so only those ids count       |

With no numbers the run covers every open pull request of the author, drafts included. A stream is
reported as current and skipped only when every pull request in it is 0 commits behind its base. An
integration branch is the target of a run, never a subject, and never a stream's parent: ten pull
requests on one integration branch are ten streams. A stream's outcome is reported and routes
nothing, so a stream another session works beside is rebased as any other.

## Rebase Each Stream

For each stream that is not current, bottom first, run the replay script of "The Automatic Rebase"
in `SKILL.md` with `--dry-run` on its pull requests, and act on the route it prints:

- **`replay`**: run the same script without `--dry-run`. It rebases with no session and no writer,
  and prints the `pr-managing:sync-worktree` command that brings a local worktree level.
- **`writer`**: launch a `pr-writer` agent with worktree isolation for the stream's pull request,
  which runs steps 2 to 8 of `SKILL.md` for the one branch. One writer works one pull request at a
  time, and a stack's lower pull request is rebased before the one above it.
- **A pull request the script will not rebase**: it is reported with the script's reason, and
  nothing of it is rewritten.

Each pull request is recorded as owned by this session with `pr-attention check` before its first
rewrite, as step 1 of `SKILL.md` sets out, and released after the report. A session writing to a
branch is sent the `checkpoint` message of `.claude/skills/pr-managing/references/messages.md`, and
the script waits out the rewrite grace and exits 3 while it does, so the session runs it again.

## Report

The report is one table with the pull request, the branch, the commits behind and the outcome:
rebased by the replay script, rebased by a writer, left as it was with the script's reason, or
skipped as current. A writer's row names the head it pushed, and each writer's report is read as it
arrives. A stream another session works beside carries that session's name in its row.
