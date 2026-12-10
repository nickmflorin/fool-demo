---
name: sessions-starting-background
description:
  Start a background Claude Code session on work the developer wants run apart from this session,
  with a prompt that carries everything the new session needs, and reply with the id that reaches
  it. Use when the developer says "start a background session", "kick this off in the background",
  "start another session on this", "spin up a session for", "run that in a separate session", or
  invokes /sessions-starting-background. No handoff is needed first, and the handoff and pr-rebasing
  skills start their sessions through it. It never starts a session the developer did not ask for,
  and it never says a session cannot start another.
argument-hint: '[<the work to start>]'
---

# Start a Background Session

A session can start another session: `claude --bg` starts one in the background and returns at once.
This skill settles what the new session does, writes the prompt it starts from, starts it and
reports how to reach it. It starts a session only where the developer asked for one in words, or
where a skill the developer invoked calls for one, or where the developer answered a question about
where work goes by picking "File an issue and do it in a new background session" or the research
stage's "In a new background session", and it never answers such a request by saying it cannot be
done. Each of those two answers gives the new session a prompt of its own:

- **"File an issue and do it in a new background session"**: the prompt carries the finding, the
  number of the issue this session filed for it, and the base its branch is cut from.
- **"In a new background session"**: the prompt carries the finding and tells the new session to
  research it and then put it to the developer again with what it found, and that session files no
  issue and cuts no branch until the developer answers.

Either way the asking session carries on with its own work without switching branches.

## 1. Settle the Work

Each session gets one deliverable. Where the conversation makes the work obvious, proceed; where it
does not, ask which work the session takes, in one prompt with the candidates as options. Several
pieces of work get several sessions only where the developer asked for that.

A decision the developer has not made stays with this session. The new session is given what is
settled, and an open decision is put to the developer here before the session starts.

## 2. Write the Prompt

The new session has none of this conversation, so the prompt stands alone. It carries:

1. **The goal**: what the session produces, and what done looks like.
2. **Where the work belongs**: the branch, the pull request with its title, and the worktree path,
   or that the work has no branch yet. The prompt tells the session to select its checkout as
   `.rule-library/workflow/checkout-selection.md` sets out before its first edit, or, for a session
   that only reads, to stay in the detached worktree step 3 starts it in.
3. **What to read first**: the files, the plan document and the issue, each by path or number with
   what it is. Where the asking session filed an issue for the work, the prompt names it as the
   issue the new pull request closes, so the new session files none, and names the base the branch
   is cut from.
4. **What is settled**: the decisions made and the approaches ruled out, so the session repeats
   neither.
5. **The limits**: what the session leaves alone, such as a merge, a review submission or work on
   another branch.
6. **The report**: what the session leaves behind for the developer, such as a draft pull request or
   a reply naming the commits.

The prompt points at a committed file, a pull request or an issue rather than pasting its content. A
handoff's pickup message is already such a prompt, and the `handoff` skill passes it as written. The
prompt carries no secret and no credential.

## 3. Start the Session

A new session runs in the checkout it is launched from and loads that checkout's skills, so the
checkout is chosen before the launch. A session whose work fits this checkout starts from its root,
with one command in a call of its own and the prompt as one quoted argument:

```bash
claude --bg --name "<a short name for the work>" "<the prompt>"
```

`--bg` returns immediately and prints the session's id. `--name` sets the name the session is listed
under, and part of that name reaches the session wherever its id does.

This session always starts the session itself. It never hands the developer the launch command to
run in a terminal, and a refused launch is retried through the procedure below rather than passed
on.

### Starting a Session in Another Checkout

A session starts in another checkout where its skills must be another branch's, or where its work
must run in a checkout this session is not in. Launching it from here with a path to that checkout
is refused: the `worktree-isolation` hook denies the call, and a launch the hook passes can still be
refused by the permission classifier. This session therefore moves into the checkout, launches there
and comes back.

Two conditions hold before the move, and where either fails the session waits until both hold:

- **This session's own tree is clean, or its work is committed**, so nothing it has written is left
  behind in a checkout it is about to leave.
- **No subagent this session launched is still running**, because a checkout switch strands every
  running agent, per _A Session Never Switches Checkouts While a Subagent Runs_ in
  `.claude/rules/workflow/worktree-isolation.md`.

The move takes these steps, each a call of its own:

1. **Leave for the main checkout**: record this session's worktree path from
   `git rev-parse --show-toplevel`, then run `ExitWorktree` with `action: "keep"`, never `"remove"`.
   A session already in the main checkout skips this step.
2. **Fetch the branch**: `git fetch origin <branch>`.
3. **Create the worktree**, with a Bash `timeout` of `600000`. A session that only reads gets a
   detached worktree, and a session that changes the branch gets the branch's own:

   ```bash
   git worktree add --detach .claude/worktrees/<name> origin/<branch>   # a session that only reads
   git worktree add .claude/worktrees/<name> <branch>                   # a session that changes it
   ```

   An existing worktree of the right kind is reused instead, and the branch's own worktree is used
   only where the new session is to change that branch.

4. **Enter it**: `EnterWorktree` with its `path`.
5. **Launch the session** from inside it, with the `claude --bg` command above.
6. **Come back**: `EnterWorktree` with the path recorded in step 1, or `ExitWorktree` with
   `action: "keep"` where this session started in the main checkout.

Where `ExitWorktree` reports no worktree session to leave, this session was launched inside its
worktree, and step 3 names the new worktree by the main checkout's absolute path,
`<main checkout>/.claude/worktrees/<name>`, the main checkout being the first entry
`git worktree list` prints, per `.claude/rules/workflow/checkout-selection.md`. A session started
with `claude --worktree` creates no worktree and enters only one that already exists.

### A Session That Only Reads Starts Detached

A session that reviews, tests or surveys a pull request, and changes nothing on its branch, starts
in a detached worktree at the pull request's pushed head, never in the branch's own worktree, which
belongs to the session that writes there. The detached form is the default for every session that
only reads, and its prompt tells it to stay out of the branch's worktree.

## 4. Report How to Reach It

Reply with the id the command printed, the name, the work the session was given in one line, and the
commands that reach it:

```bash
claude attach <id>   # open the session in a terminal
claude logs <id>     # print its recent output
claude stop <id>     # stop it; its conversation is kept
claude agents        # list every background session
```

Then carry on with this session's own work. The new session's results are its own to report: this
session never waits on it, polls it or states what it did without having read it.

## 5. A Pull Request Unit's Session Under the `sessions` Mode

A pull request skill starts a session for one unit of its operation plan only under the `sessions`
mode, which `--parallel sessions` or the review config's `parallel.mode` names, as
`.claude/skills/pr-managing/references/operation-plan.md` sets out. Such a session differs from any
other in its name and its end:

- **Name it `pr-<number>-<operation>`**, the pull request's number and the unit's operation, such as
  `pr-1234-fix-ci`, so the session that closes it finds it by that name.
- **Close it once its unit finishes**, from the session that started it:

  ```bash
  yarn workspace @tooling/agents pr-managing:close-session --name pr-<number>-<operation>
  ```

- **The close resolves the session's short id from `claude agents --json --all`, runs `claude stop`
  only where the session is still live, and then runs `claude rm`.**
- **A removal Claude Code refuses over unpushed commits is reported** with the command's output, and
  the session is left stopped, so its commits are never lost.

Every other session this skill starts keeps the name step 3 gives it and is never closed by the
session that started it.
