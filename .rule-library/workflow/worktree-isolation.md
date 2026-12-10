---
description:
  'Work only in the checkout the session started in; never read, edit, or point configuration at a
  sibling checkout'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['process.session', 'ai.agents']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/worktree-isolation.md -->

# Stay in Your Own Checkout

Work only within the directory the session started in.

- **If this checkout is a git worktree or a secondary clone, never `cd` into, and never read or edit
  files in, the main checkout or any sibling worktree.** The exceptions are the main checkout's
  local files, which the section "What the Hook Denies and Passes" covers, and the committed scripts
  the section "Committed Scripts That Run Git in Another Checkout" names.
- Each checkout has its own branch, working tree and uncommitted state, so reaching across corrupts
  a checkout whose session you cannot see.
- Checkouts include worktrees under `.claude/worktrees/` and full sibling clones. An absolute path
  naming a different checkout is the signal that a command has escaped its session.
- **Configuration is subject to the same rule: a hook or settings entry never points at another
  checkout's copy of a script.**

```bash
# Correct: the session moves into the checkout, and every later call is relative to it.
# (EnterWorktree, then:)
git status --short

# Disallowed: reaching into a sibling from the checkout this session started in.
cd .claude/worktrees/1995-pages-configuration && git status --short
```

## What the Hook Denies and Passes

The `worktree-isolation` hook enforces this in agent sessions. A Bash call, an Edit or a Write that
resolves into another checkout of this repository is denied, and the denial names the two routes
that stay inside the rule: `EnterWorktree`, which moves the session into that checkout, or a session
launched there. `WORKTREE_ISOLATION_MODE=warn` downgrades the denial to injected context, and `off`
silences the hook. Every hook's switch is `docs/wiki/reference/ai/settings/hooks/overrides.md`.

- **A session starts another session in a different checkout through _Starting a Session in Another
  Checkout_ in `.claude/skills/sessions-starting-background/SKILL.md`, and never hands the developer
  the launch command.**
- **The hook's denial of a call that launches a Claude Code session names that procedure.**

The hook passes:

- A `git worktree` command, since naming a worktree is what it is for.
- The shared `.git` directory, which every checkout reads and writes. What stays denied inside it is
  `worktrees/<name>/`, where a linked checkout keeps the `HEAD` and index that belong to it, this
  session's own included. A git command run inside the checkout reaches those already.
- A local file in the main checkout: a file that git ignores and does not track, and whose name or a
  directory above it holds `.local.` or ends in `.local` (`CLAUDE.local.md`, `settings.local.json`,
  `.prettierignore.local`, anything inside `drafts.local`), or that sits under a directory named
  `local` relative to the main checkout's root (`.claude/local/rules/`).
- A quoted search pattern, which "The Search Pattern the Hook Passes" below sets out.

A worktree holds only the links and copies the seed gave it: the worktree setup's links to the main
checkout's local files, and copies of its local rules and their mirrors. A sibling worktree's local
files stay denied, and so does every other path in another checkout. The hook passing a path is not
the harness allowing it: Claude Code refuses an edit outside the worktree to a session it started
isolated in one.

- **A local file is written from a session in the main checkout.**
- **Where a session creates a worktree for another branch is
  `docs/wiki/practices/workflow/checkout-selection.md`'s**, because it depends on how the session
  holds its checkout. The hook's pass of a `git worktree` command checks none of it.

### The Search Pattern the Hook Passes

The hook passes the pattern of `rg`, `grep` or `git grep` as text to match where it is one wholly
quoted word that runs no command substitution:

- **The pattern is the value of `-e` or `--regexp` wherever the word right before that flag cannot
  take it as its own value**: no word there, a word that is not a flag, a cluster of short flags
  that take no value, or a long flag written `--name=value`.
- **Otherwise the pattern is the first operand where every word before it, and every flag after it
  up to `--`, is a cluster of short flags that take no value**, such as `-n` or `-il`.
- **Which letters take no value depends on the program**: `-r` and `-E` take none in `grep` and
  `git grep`, and take a value in `rg`.
- **Nothing in a search is exempt where any of its words can expand into further arguments**: a
  variable or command substitution outside single quotes, an unquoted brace, or an unquoted glob in
  a word that does not begin with a literal character.
- **The hook judges every other operand as a path**, as well as a pattern written after a redirect,
  inside a command substitution or in a search carrying `-f`, `--file` or `--files`.

```bash
# Correct: each quoted word follows valueless short flags or a free-standing -e, so it passes.
grep -rn '../order-totals' packages
rg -g '*.ts' -e '../order-totals' packages

# Disallowed: --glob, and -r (rg's --replace), each take the second -e as a value, so the quoted
# word is a path.
rg -e foo --glob -e '../order-totals'
rg -e foo -r -e '../order-totals'
```

## Committed Scripts That Run Git in Another Checkout

Two committed scripts run git in another checkout of this clone, through `GitClient` in
`@tooling/github`, and are the exception to the first requirement of this rule:

- **`yarn workspace @tooling/agents pr-managing:state` reads the worktree that holds each pull
  request's branch**: the paths it has uncommitted and how far its branch has diverged from
  origin's.
- **`yarn workspace @tooling/agents pr-managing:sync-worktree` resets the worktree that holds a
  branch to origin's head with `git reset --keep`**, only where that worktree is clean, holds no
  unpushed commit and has no session writing to the branch.
- **A session runs these scripts, and never runs git in another checkout itself.** A hand-written
  `git -C <another checkout>` stays denied.
- **The hook passes the scripts' command lines**, since they name no path in another checkout.

```bash
# Correct: the committed script reads the branch's worktree through GitClient.
yarn workspace @tooling/agents pr-managing:state 4801

# Disallowed: the session reads the sibling worktree by hand, outside the committed scripts.
git -C .claude/worktrees/export status --porcelain
```

## A Worktree Resolves Modules From Itself Alone

- `.claude/worktrees/node_modules`, the fence, stands in for every package in the main checkout's
  `node_modules`, its workspace links included. A package a worktree lacks therefore fails to
  resolve, as it does in CI, rather than resolving from the main checkout's tree.
- **A failure naming `resolved-outside-this-worktree` is a missing or stale install in the worktree,
  never a defect in the code.**
- **Install the worktree on such a failure, which also brings the fence's stand-ins up to date.**
- **Never delete, edit or route around the fence.** Every checkout's install adds to it, and the
  primary's install alone prunes it.
- A worktree with no `node_modules`, or whose hook reaches the fence, holds its Claude Code hooks
  closed: each guard blocks every tool call but the repair the next code block shows, and names that
  repair.

```bash
# Correct: the worktree installs what its own branch declares, or seeds a tree it has none of.
yarn install
node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts

# Disallowed: removing the fence from a worktree compiles it against the main checkout's packages.
rm -rf ../node_modules
```

## Work in Another Checkout Is Not Delegated

- **`EnterWorktree` moves the session that calls it, and a subagent cannot use it.** Each route is
  either refused outright, or reports a successful switch and then has every command the agent runs
  redirected back to the shared checkout.
- **Where the work runs inside another checkout (a cherry-pick, a commit, a push, a pull request
  raised from a branch this session is not on), the session enters the worktree itself and leaves
  with `ExitWorktree`.**
- **The discovery that precedes such work still delegates, and the part that has to run inside the
  checkout does not.**
- **Writing work inside the session's own worktree delegates as it does anywhere else; what never
  delegates is reaching a checkout the session is not in.** A subagent a session launches once it
  has entered a worktree starts with that worktree as its working directory and writes there.

```text
Correct: in the main checkout, the session creates the branch, enters it, works there, and returns.
  git fetch origin main
  git worktree add .claude/worktrees/dropdown-modal -b fix/dropdown-modal --no-track origin/main
  (EnterWorktree, then the cherry-pick and the push, then ExitWorktree)

Disallowed: an agent is sent to do the same work, and stalls at the worktree it cannot enter.
  Agent(prompt="Create a worktree off main, cherry-pick the fix there, and open the pull request.")
```

### A Pull Request's Branch Has a Writer of Its Own

- **A pull request's branch is changed for an orchestrating session by the `pr-writer` agent, from a
  throwaway worktree Claude Code isolates it in.** It fetches the branch, checks the head out
  detached and pushes `HEAD` to the branch.
- **A writer starts from the remote head**: `origin/<branch>` as its own fetch left it, never a
  local branch or the working tree of another checkout.
- **A writer is never sent into another checkout**, the worktree that holds the pull request's
  branch included.

```text
Correct: the writer gets a worktree of its own and reaches the branch through git.
  Agent(subagent_type="pr-writer", isolation="worktree", prompt="Fix ... on branch feat/export.")

Disallowed: the writer is told to work in the worktree that already holds the branch.
  Agent(subagent_type="pr-writer", prompt="Work in .claude/worktrees/export and fix ...")
```

## A Session Never Switches Checkouts While a Subagent Runs

- **Never call `EnterWorktree` or `ExitWorktree` while a subagent the session launched is still
  running.** The switch moves every running subagent with the session, and the subagent can then
  read neither the checkout it was launched in nor the one the session moved to.
- **Wait for the last running subagent to report before the switch.**
- **Launch an agent that must start inside a worktree before the other agents start or after the
  last of them has reported.**
- **Where a switch has stranded running agents, return to the checkout they were launched from and
  continue each one with `SendMessage`, never a fresh launch.** A continued agent keeps what it had
  read.

```text
Correct: the last review agent reports, and only then does the session enter the worktree.
  (the last pr-lens-reviewer notification arrives)
  EnterWorktree .claude/worktrees/roster-cleanup

Disallowed: the session enters a worktree while its lens reviewers are running, and each of them
loses every later read.
  Agent(subagent_type="pr-lens-reviewer", prompt="...")   (still running)
  EnterWorktree .claude/worktrees/roster-cleanup
```
