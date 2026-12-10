<!-- Rule-sync: 8a00ac42b053 -->

# Pending Decisions

A session that tells the developer decisions are waiting on them writes the count the status line
shows, in the same turn, and keeps it current.

## Content

The status line shows how many decisions wait on the developer, and the count it shows comes from a
file the session writes. This page argues why the session writes that file whenever it lists
decisions, and why no skill is the only thing that does.

### What Belongs Here

This page sets when a session writes the pending-decision count, what the count holds, where the
file lives and how it is written.

### What Does Not

Two neighboring subjects have pages of their own:

- **When a question reaches the developer at all**:
  [Questions to the Developer](./questions-to-the-developer.md)
- **How a session conducts itself between replies**: [Agent Behavior](./agent-behavior.md)

## When the Count Is Written

The session writes the count in three situations: when a reply ends with the count and the one-line
list of decisions for the developer, when the developer answers or holds an item, and with zeros
when none remain. A held item still counts as waiting, because the developer has not decided it. A
session that never lists decisions writes nothing, so a session with nothing to ask leaves no file
behind.

The count has two parts. A blocking item is one the session cannot continue or finish without, and a
waiting item is one that can wait. The status line shows them apart, because a developer deciding
whether to return to a session needs to know whether it is stalled.

## Why the Rule Is Always Loaded

The status line shows the count between replies, before the developer has opened `/ask-me`. A
skill's text is in a session's context only after the skill is invoked, so a count kept by the skill
alone is written too late to show the waiting state: the developer would see an empty count at the
moment decisions first wait on them. The rule therefore loads with every session, and the `ask-me`
skill follows it for the count while it runs the flow that asks the items. What the rule rules out
is a count kept only inside the skill.

## The File and How It Is Written

The count lives in `.store/.data.local/statusline/decisions/<session id>.json` as
`{ "blocking": n, "waiting": m }`, where the session id is the value of `CLAUDE_CODE_SESSION_ID`.
Naming the file for the session keeps one session's count from overwriting another's, and a file
named for an empty id is read by no session, so the session skips the write and says so.

The path is the main checkout's absolute path, the first entry `git worktree list` prints, and never
the relative `.store`. In a worktree `.store/.data.local` is a symlink into the main checkout, and
the harness prompts for any path that resolves through a symlink to a directory outside the
session's working directories, whatever the allow rules say. An absolute path names the store
directly, so no symlink is resolved.

The write is two calls, each of its own: `mkdir -p` for the directory, then one `printf` redirected
to the file. Three habits are ruled out, each for a mechanical reason:

- **The `Write` tool**: a worktree session reaches the store through a symlink the harness refuses
  it for.
- **A heredoc holding the JSON**: a worktree session's shell refuses it as too complex to verify.
- **The two commands chained**: the same shell refuses the chain for the same reason.

```bash
# Correct: the main checkout's absolute path, with one call for the directory and one for the count.
mkdir -p <main checkout>/.store/.data.local/statusline/decisions
printf '%s\n' '{ "blocking": 1, "waiting": 3 }' > <main checkout>/.store/.data.local/statusline/decisions/"$CLAUDE_CODE_SESSION_ID".json

# Disallowed: the relative path resolves through a worktree's symlink, which prompts.
mkdir -p .store/.data.local/statusline/decisions

# Disallowed: the two commands are chained and the JSON sits in a heredoc, which a worktree
# session's shell refuses.
mkdir -p <main checkout>/.store/.data.local/statusline/decisions && cat > <main checkout>/.store/.data.local/statusline/decisions/"$CLAUDE_CODE_SESSION_ID".json <<'EOF'
{ "blocking": 1, "waiting": 3 }
EOF
```

## What It Costs

The cost is one small write each time the open decisions change. A stale file from an earlier count
is overwritten by the next change, so nothing cleans up after a session.

```text
Correct: the reply lists four decisions, and the count is written in the same turn.
  "There are 4 things I need your decision on: ..." (then the printf call, 1 blocking and 3 waiting)

Disallowed: the reply lists the decisions and leaves the count to the skill, so the status line
shows nothing until the developer opens it.
  "There are 4 things I need your decision on: ..." (no write)
```
