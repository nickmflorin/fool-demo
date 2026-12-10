---
description:
  'Work happens in the checkout that already holds the branch; never switch a branch out from under
  another checkout'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.commits']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/checkout-selection.md -->

# Checkout Selection

Decide which checkout the work belongs in before the first edit, not after the first commit.

This rule and `docs/wiki/practices/workflow/worktree-isolation.md` answer different questions.
Worktree isolation keeps a session **inside** whichever checkout it is already in. This rule decides
**which** checkout the work belongs in, and that is settled before a session starts editing.

## The Branch Selects the Checkout

- **Work happens in the checkout that already holds its branch.** Where the work belongs on the
  branch a checkout is already on, work there.
- **Where the work belongs on any other branch, work in a worktree for that branch under
  `.claude/worktrees/`.**
- **Enter an existing worktree with `EnterWorktree`, and create one with `git worktree add` where
  none exists, from where "Where a Session Creates a Worktree" below sets.**
- **A request to modify a branch or a pull request selects its checkout rather than raising a
  choice.** Where the target branch is not the current checkout's, the answer is a worktree on that
  branch, so the commits land where that branch's pull request diff will carry them. Presenting the
  choice invites the commits onto whichever branch happens to be checked out.

### Where a Session Creates a Worktree

How a session creates a worktree for another branch depends on how it holds its checkout:

| The session                                    | Creates the worktree                                                                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| In the main checkout                           | Runs `git worktree add .claude/worktrees/<name> ...` where it stands                                                                     |
| Moved into a worktree with `EnterWorktree`     | Returns with `ExitWorktree`, creates it from the main checkout, then enters it                                                           |
| Launched inside a worktree with plain `claude` | Runs `git worktree add <main checkout>/.claude/worktrees/<name> ...`, `<main checkout>` being the first entry `git worktree list` prints |
| Started with `claude --worktree`               | Leaves it to a session in the main checkout, since `ExitWorktree` does nothing for this session                                          |

- **A session moved by `EnterWorktree` never runs `git worktree add` for a path outside its
  worktree.** Claude Code refuses it, the main checkout's absolute path and a parent-relative path
  included. The refusal was observed from Claude Code 2.1.323, and versions through 2.1.322 let the
  command through.
- **Claude Code isolates a session started with `--worktree` without `--tmux`, and one moved by
  `EnterWorktree`**, per
  [How Claude Code enforces isolation](https://code.claude.com/docs/en/worktrees#how-claude-code-enforces-isolation).
  A session launched inside a worktree with plain `claude` is not isolated.
- **From inside a worktree, never write the relative `.claude/worktrees/<name>`.** It nests the new
  worktree inside the current one, and the `worktree-isolation` hook passes the command.

## Nothing Lands on main

- **No session commits, merges, cherry-picks, reverts, applies a patch to or pushes to `main`,
  whatever the size of the change.**
- **Work with no branch or pull request yet starts in a worktree cut from `origin/main` with
  `git worktree add .claude/worktrees/<name> -b <branch> --no-track origin/main`, is entered with
  `EnterWorktree`, is committed there, and is pushed with `git push -u origin <branch>`.** While an
  integration branch is active, the cut is the one _An Active Integration Branch Is the Base for New
  Work_ sets.
- **The worktree is cut with `--no-track`, because `-b <branch> origin/main` otherwise sets the new
  branch to track `main`, so `main` is what a bare `git push` from it targets.**
- **The base a worktree is cut from is fetched first, with `git fetch origin <base>` in a call of
  its own immediately before the `git worktree add`**, whichever base it is, the default branch or
  any other.
- **A fetch of one branch does not refresh another**, so a fetch of the default branch earlier in
  the session does not cover a cut from a different base.
- **"Do it now in this PR", picked for a finding no branch yet carries (per
  `docs/wiki/practices/workflow/questions-to-the-developer.md`), means in that new worktree, never
  on `main`.** A background session started for a finding selects its own checkout, per the
  `sessions-starting-background` skill.

```bash
# Correct: the work gets a branch of its own, cut from a freshly fetched origin/main and tracking
# nothing.
git fetch origin main
git worktree add .claude/worktrees/roster-cleanup -b chore/roster-cleanup --no-track origin/main
# (EnterWorktree, then:)
git commit -m 'chore(roster): drop the unused speaker filter'
git push -u origin chore/roster-cleanup

# Disallowed: the checkout is on main, and a one-line change still lands there.
git branch --show-current   # main
git commit -m 'chore(roster): drop the unused speaker filter'
git push origin main
```

## An Active Integration Branch Is the Base for New Work

An integration branch is active where `docs/wiki/practices/workflow/integration-branch.md` finds
exactly one of the developer's own, the branches whose pull request into `main` the developer
opened, named `<integration>` in this section. With none active, `origin/main` is the base.

- **While an integration branch is active, work that would be cut from `origin/main` is cut from
  `origin/<integration>`**, with
  `git worktree add .claude/worktrees/<name> -b <branch> --no-track origin/<integration>`.
- **The pull request that work opens targets `<integration>` as its base.**
- **Another developer's integration branch is the base only where the developer names it in the
  request.** Otherwise new work is cut from `origin/main` and its pull request targets `main`.
- **An existing pull request keeps its base, and a stacked pull request keeps its parent.** Only a
  new branch that would have been based on `main` is based on `<integration>`.
- **`main` is still never committed to or pushed to.**
- **No hook checks the base a worktree is cut from or the base a pull request targets.**

```bash
# Correct: an integration branch is active, so the work is cut from it and tracks nothing.
git worktree add .claude/worktrees/roster-cleanup -b chore/roster-cleanup --no-track origin/integration/consolidation

# Disallowed: an integration branch is active, and the work is cut from origin/main, so its pull
# request carries none of the work gathered on that branch.
git worktree add .claude/worktrees/roster-cleanup -b chore/roster-cleanup --no-track origin/main
```

## Never Move Another Checkout's Branch

A checkout can carry uncommitted work, and switching its branch takes that work to a branch it does
not belong on.

- **Never switch the branch of a checkout that already serves another branch; give the branch a
  checkout of its own with `git worktree add`.**

```bash
# Disallowed: this checkout already serves another branch, and its working tree moves with it.
git checkout feat/responsive-transcript
git switch -c chore/roster-cleanup

# Correct: from the main checkout, the branch gets a checkout of its own and no working tree moves.
git worktree add .claude/worktrees/roster-cleanup chore/roster-cleanup
```

- **`EnterWorktree` then moves the session into that checkout, and every later command runs there.**
  Given `path`, it adopts a worktree `git worktree add` already created, so moving into one is a
  single call.
- `git worktree add` returns only once `.husky/post-checkout` has finished, and that hook runs
  `yarn install` over the tree it seeded from the primary checkout, which can take minutes. A run
  killed partway leaves a half-linked `node_modules`, which `yarn install` in the new worktree
  repairs.

<!-- only: claude -->

- **Run `git worktree add` with a Bash `timeout` of `600000`, the tool's ceiling.** The 120-second
  default is shorter than an install, and a timeout kills git, the hook and yarn together.
- **Give a branch switch, merge, pull or rebase that can move `yarn.lock` the same `timeout`,
  because a git hook can run `yarn install` before the command returns.**

<!-- /only -->

## A Path Restore Is Not a Branch Switch

Restoring a path rewrites files and leaves `HEAD` where it is, so it stays available in every
checkout. What separates the two is what the command moves: a branch switch moves `HEAD`, and a
restore moves file contents. Every form of `git restore` belongs to the restore group.

- **Restoring a path rewrites files and leaves `HEAD` where it is, so it stays available in every
  checkout.**

```bash
# Correct: the branch is untouched; only the named paths return to a recorded state.
git checkout -- apps/kitchen/app/routes/lanes.tsx
git checkout HEAD~1 -- docs/wiki/reference/codebase-index.md
git checkout .
git restore --staged services/api/src/access/access.service.ts

# Disallowed: no path follows the branch name, so the command moves HEAD and the working tree too.
git checkout feat/responsive-transcript
```

## Re-Read the Branch Before Committing

A checkout's branch can change while a session runs in it. Read it again immediately before a commit
or a push, and confirm it is still the branch the work belongs on. Where it has moved, the commit
does not land there: stop and select the checkout again rather than committing onto whatever the
branch became.

- **Read the branch again immediately before a commit or a push, and confirm it is still the branch
  the work belongs on.**
- **Where the branch has moved, stop and select the checkout again rather than committing onto
  whatever the branch became.**

```bash
# Correct: the branch is confirmed at the moment it matters, not at the moment the session began.
git branch --show-current
git commit -m 'fix(roster): drop a speaker who left the room'

# Disallowed: the commit trusts the branch recorded at startup, which may have moved since.
git commit -m 'fix(roster): drop a speaker who left the room'
```

## Enforcement

The `checkout-selection` hook, registered in `.claude/settings.json`, checks every Bash call and
every GitHub MCP file-tool call against the sections before this one. `CHECKOUT_SELECTION_MODE`
switches it, `deny` by default, and every hook's switch is listed in
`docs/wiki/reference/ai/settings/hooks/overrides.md`.

| The call                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `deny` (default) | `warn`  | `off`  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------- | ------ |
| A commit, merge, cherry-pick, revert or `am` made on `main`, and on `main` a `pull` of another branch, a `rebase` onto other work, or a `reset --hard`, `--soft`, `--keep` or `--merge` to a commit off `main`'s line (a bare `pull` or one of `main`, a bare `rebase` or one onto `main`'s upstream, and a `reset` with no mode flag pass)                                                                                                              | Denied           | Denied  | Passes |
| A push that targets `main`: a `main` or `HEAD:main` refspec, `--all`, `--mirror`, or a bare push whose upstream is `main`                                                                                                                                                                                                                                                                                                                                | Denied           | Denied  | Passes |
| A move of the local `main` ref: `git update-ref` of `main`, `--stdin` included, or `git branch -f`, `-m`, `-c` or `-d` naming `main` as the ref moved, or a force-create of `main` (`checkout -B main <start>`, `switch -C main <start>`) from a start off its line                                                                                                                                                                                      | Denied           | Denied  | Passes |
| A write to `main`, or to the default branch where none is named, through the GitHub API (`gh api`, with a `-F key=@file` value read from the file, curl, wget, httpie or xh: REST contents, git refs or merges, GraphQL `createCommitOnBranch`, `mergeBranch` into `main`, or `updateRef`, which names its ref by node id only and so is read as a write to the default branch) or the MCP tools `create_or_update_file`, `push_files` and `delete_file` | Denied           | Denied  | Passes |
| A branch switch, `gh pr checkout` and `gh pr co` included, in a primary checkout, one whose `.git` is a directory rather than a linked worktree's file                                                                                                                                                                                                                                                                                                   | Denied           | Advised | Passes |
| A commit, merge, cherry-pick, revert, `am` or push made after the checkout moved off the branch the session first saw it on                                                                                                                                                                                                                                                                                                                              | Denied once      | Advised | Passes |

- The hook reads a git call through a wrapper (`env`, `sudo`, `timeout`, `xargs`, `nice`, `command`
  and the like), `sh -c` or `bash -c`, `eval`, a command substitution, a shell reserved word such as
  `if` or `!`, and a git alias.
- A command that nests wrappers past the depth the hook reads, and runs `git` or `gh`, is denied in
  every mode but `off`, because the hook cannot tell where the call lands. A `git` or `gh` that is
  only an argument there, as in `echo git`, is not denied.
- A landing call is judged against the branch its checkout will be on when it runs, carried across
  the statements of one command, so `git switch main && git merge feat` is denied in a linked
  worktree too.
- A call whose directory the hook cannot resolve, after a `cd` into `$(...)`, a backtick or a
  variable the command never assigns, is skipped rather than judged in the wrong checkout. A `$VAR`
  expands only from an assignment earlier in the same command.
- Landing on `main` has no exemption marker.
- A command ending in `# checkout-selection-ok` downgrades a branch-switch denial to a note, for a
  move the developer asked for directly.
- The branch-moved denial is the mechanical form of "Re-Read the Branch Before Committing". It stops
  the first such call once per checkout and session, naming both branches, and records the current
  branch, so repeating the call goes ahead. Under `warn` it advises and records the branch the same
  way.
- A call is not judged for a moved branch where its own command switches the branch earlier, and a
  main-landing or branch-switch denial wins over the branch-moved one.

## A Session's Skills Pin to Its Launch Directory

Claude Code loads the skill catalog of the directory a session is launched in, and can keep it after
`EnterWorktree`: a session started in the main checkout may go on running that checkout's skills, on
whatever branch it is parked on. An invoked skill names its origin on its first line, as
`Base directory for this skill: <path>`, which settles which copy ran per invocation. Hooks always
run from the session's own checkout, since every entry in `.claude/settings.json` resolves its
script through `git rev-parse --show-toplevel`.

- **Prefer starting a session inside the worktree it will work in.** Run `claude` from the
  worktree's directory, pick the worktree from the `@` typeahead in `claude agents`, or create and
  enter one with `claude --worktree <name>`, which branches a new `worktree-<name>` from main.
- **Return the main checkout to `main` when its branch's work is done.** Working on it, for manual
  coding, a live dev server or a `checkout-in-main` handoff, is fine; parking it on a branch serves
  that branch's skills to every session launched there indefinitely.
- The `checkout-health` hook reports at session start, and never blocks. It names a main checkout
  behind `origin/main` whose missing commits change `.claude/skills`.

## A Worktree Takes the Main Checkout's Local Corpus

Files excluded from version control exist only in the checkout that created them, which in practice
is the main checkout, and a worktree is created from tracked contents alone.

- The seed gives a new worktree a link to each local file, and a copy of each local rule and its
  Copilot mirror, because Claude Code does not load a rule whose link resolves outside the project.
- The seeding hook brings a seeded worktree's copies level at every session start.
  `node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --sync-local`, run from the
  worktree's root, does the same mid-session.
- A session in a worktree also reads the main checkout's local files directly, by absolute path.
  `docs/wiki/practices/workflow/worktree-isolation.md` admits that reach and the
  `worktree-isolation` hook passes it, because a local file is on no branch.
- Claude Code still refuses an edit outside the worktree to a session it started isolated in one, an
  edit through a seeded link included.
- **Change a local file from a session in the main checkout, or hand its text to the developer to
  place.** From a worktree, the `local-editing-files` skill leaves it, edits there and returns, and
  a local rule or a local skill goes through `ai-modifying-rule-skill`, `ai-adding-rule` or
  `ai-adding-skill`.
- **Where an agent needs a rule carried by such a file, name that file's path in the main checkout
  in the agent's prompt, as with any rule it is sent to read.**
- A contributor's user-level skills load in every checkout, worktrees included, so they are the one
  part of the uncommitted layer that reaches a worktree session without the seed.
