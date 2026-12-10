<!-- Rule-sync: 242e55540a14 -->

# Checkout Selection

The checkout a piece of work happens in is decided before the first edit rather than discovered
after the first commit.

## Content

This repository is routinely checked out several times at once — worktrees under
`.claude/worktrees/` and full sibling clones — because a branch that is checked out somewhere can be
worked on without disturbing anything else. That arrangement only pays off if the work goes to the
right checkout. Send it to the wrong one and the two failures it produces are both expensive to
undo: commits land on a branch whose pull request will never carry them, or another checkout's
uncommitted work is dragged onto a branch it does not belong on.

Both failures share a cause. The checkout is chosen implicitly, by whichever one the session
happened to start in, and the choice is only noticed once `git log` disagrees with expectation.
Making it an explicit decision taken up front costs one question and removes both.

This page and [Stay in Your Own Checkout](worktree-isolation.md) are mistaken for one another
because they govern the same directories. They answer different questions. Worktree isolation keeps
a session **inside** whichever checkout it is already in, treating a path into a sibling as an
escape. This page decides **which** checkout the work belongs in, and it is answered before a
session starts editing — after which isolation takes over and holds it there.

### What Belongs Here

This page decides which checkout a piece of work goes to, how a session moves between checkouts and
creates one for a branch that has none, which branch operations a checkout serving another branch
may not run, that nothing lands on `main`, which branch new work is cut from while an integration
branch is active, how the branch is confirmed before work lands on it, what the hook enforcing all
of this checks, and which checkout's skills a session loads whatever checkout it runs in.

### What Does Not

Two neighboring subjects are covered elsewhere:

- **Staying inside the checkout once selected**: [Stay in Your Own Checkout](worktree-isolation.md)
- **How commits are shaped, sequenced and pushed**: "Commit as you go, push when the work is done"
  in `CLAUDE.md`

## The Branch Selects the Checkout

Work happens in the checkout that already holds its branch. Where the work belongs on the branch a
checkout is already on, work there. Where it belongs on any other branch, work in a worktree for
that branch under `.claude/worktrees/`: enter an existing one with `EnterWorktree`, and create one
with `git worktree add` where none exists, from where
[Where a Session Creates a Worktree](#where-a-session-creates-a-worktree) sets.

A request to modify a branch or a pull request **selects** its checkout rather than raising a
choice. Where the target branch is not the current checkout's, the answer is a worktree on that
branch, and offering the alternative is offering to put the commits somewhere the pull request diff
will not show them. A question with one correct answer is not a question; asking it transfers a
decision the rule already made onto someone who has to make it again every time.

### Where a Session Creates a Worktree

Where a session runs `git worktree add` depends on how it holds its checkout, because Claude Code
confines some sessions to their worktree and leaves others free to reach the main checkout:

| The session                                    | Isolated | Creates a worktree for another branch                                                                                                    |
| ---------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| In the main checkout                           | No       | Runs `git worktree add .claude/worktrees/<name> ...` where it stands                                                                     |
| Moved into a worktree with `EnterWorktree`     | Yes      | Returns with `ExitWorktree`, creates it from the main checkout, then enters it                                                           |
| Launched inside a worktree with plain `claude` | No       | Runs `git worktree add <main checkout>/.claude/worktrees/<name> ...`, `<main checkout>` being the first entry `git worktree list` prints |
| Started with `claude --worktree`               | Yes      | Leaves it to a session in the main checkout                                                                                              |

Claude Code isolates a session started with `--worktree` without `--tmux`, and one moved by
`EnterWorktree`, per
[How Claude Code enforces isolation](https://code.claude.com/docs/en/worktrees#how-claude-code-enforces-isolation).
An isolated session is refused a `git worktree add` whose path lies outside its worktree, the main
checkout's absolute path and a parent-relative path included. The refusal was observed from Claude
Code 2.1.323, and versions through 2.1.322 let the command through, so a route that once worked from
a worktree is no evidence that it works now.

The two isolated kinds differ in whether they can step out. A session that moved with
`EnterWorktree` returns to the main checkout with `ExitWorktree`, creates the worktree there and
enters it. `ExitWorktree` does nothing for a session started with `claude --worktree`, so that
session cannot leave to create the worktree, and a session that already stands in the main checkout
creates it.

A session launched inside a worktree with plain `claude` is not isolated, so it can create the
worktree where it is, and it names the main checkout's absolute path because the relative one
misleads. From inside a worktree, `.claude/worktrees/<name>` resolves against the current worktree
and nests the new one inside it, and the `worktree-isolation` hook passes the command, since every
`git worktree` command passes it. Nothing stops the nested worktree from being created, so the
relative path is never written from inside a worktree.

## Nothing Lands on main

`main` is the branch every other branch is cut from and every pull request merges into, and it
reaches that state only through a merged pull request. A commit made on it in a checkout has no pull
request to carry it. Pushed, it lands unreviewed on the branch every checkout and every CI run
starts from; left unpushed, it rides into every branch cut from that checkout's `main` and surfaces
in a diff nobody expects it in. So no session commits, merges, cherry-picks, reverts, applies a
patch to or pushes to `main`. The size of the change is no exemption: a one-line fix committed there
takes the same route around review as a large one, and the exception granted for the small case is
the one that lets the large case through.

Work that has no branch or pull request yet therefore starts by making both a branch and a checkout
for it:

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

The worktree is cut from `origin/main` rather than the local `main`, which can be behind or carry a
stray commit of its own. `--no-track` keeps the push honest: without it,
`git worktree add -b <branch> origin/main` records `main` as the new branch's upstream, so `main` is
what a bare `git push` from the branch targets, and the landing this section forbids is made by the
command that looks least like one. The session enters the worktree with `EnterWorktree`, commits
there, and pushes with `git push -u origin <branch>`, which sets the branch's upstream to its own
name.

A remote-tracking ref such as `origin/main` is only as current as the last fetch of that branch, so
the base is fetched with `git fetch origin <base>`, in a call of its own, immediately before the
`git worktree add`, whichever base the branch is cut from. A fetch of one branch does not refresh
another. A session that fetched only `main` and then cut a worktree from a stale `origin/<base>` of
another branch starts the new branch behind its base, and that branch needs a conflict rebase and a
force push before any work lands on it. The fetch and the `git worktree add` stay two calls, never
one chain, per [Tool Selection](./tool-selection.md).

The same holds when an adjacent finding is put to the developer and the answers are "Address or file
it" and then "Do it now in this PR", per
[Questions to the Developer](./questions-to-the-developer.md). With no branch to carry it, "Do it
now in this PR" means in a new worktree cut as above, never on `main` because the session happens to
be sitting on it. A background session started for a finding selects its own checkout the same way,
so the asking session stays where it is.

## An Active Integration Branch Is the Base for New Work

An integration branch gathers pull requests while `main` cannot take merges, and
[Integration Branch](./integration-branch.md) sets how a session finds the active one, which active
branch is the developer's own because the developer opened its pull request into `main`, and what it
does where none or several of the developer's are active. With none active, `origin/main` is the
base, as the section on `main` says. While one is active, written `<integration>` in this section,
work that would be cut from `origin/main` is cut from it instead, and the pull request that work
opens targets it:

```bash
# Correct: an integration branch is active, so the work is cut from it and tracks nothing.
git worktree add .claude/worktrees/roster-cleanup -b chore/roster-cleanup --no-track origin/integration/consolidation

# Disallowed: an integration branch is active, and the work is cut from origin/main, so its pull
# request carries none of the work gathered on that branch.
git worktree add .claude/worktrees/roster-cleanup -b chore/roster-cleanup --no-track origin/main
```

The integration branch is where the work that will reach `main` next already sits. A branch cut from
`origin/main` during that time is written against code the integration branch has since changed, and
its pull request to `main` cannot merge until the integration branch lands, at which point it meets
every conflict at once. `--no-track` matters here for the reason it matters on `main`: without it a
bare `git push` from the new branch targets the integration branch itself.

Four limits keep the narrowing small:

- **Another developer's integration branch is the base only where the developer names it**:
  otherwise new work starts from `origin/main` and its pull request targets `main`, because a branch
  cut from a teammate's batch has that batch's commits forced into its pull request once GitHub
  retargets it at `main` when the batch lands
- **An existing pull request keeps its base, and a stacked pull request keeps its parent**: only a
  new branch that would have been based on `main` is based on `<integration>`
- **`main` is still never committed to or pushed to**: the narrowing changes where work starts,
  never where it may land
- **No hook checks the base**: the `checkout-selection` hook reads landings and branch switches, so
  the base a worktree is cut from and the base a pull request targets bind as a convention

This page states the narrowing once, and the integration branch page points here for it, because two
pages that each said where new work starts would be two claims with nothing to hold them level.

## Never Move Another Checkout's Branch

A checkout can carry uncommitted work — a half-finished edit, a file staged and not yet committed, a
build output nothing tracks. Switching that checkout's branch takes all of it to a branch it does
not belong on, and the loss is silent: the files are still there, attached to the wrong history, and
the next commit sweeps them in.

```bash
# Disallowed: this checkout already serves another branch, and its working tree moves with it.
git checkout feat/responsive-transcript
git switch -c chore/roster-cleanup

# Correct: from the main checkout, the branch gets a checkout of its own and no working tree moves.
git worktree add .claude/worktrees/roster-cleanup chore/roster-cleanup
```

`EnterWorktree` then moves the session into that checkout, and every later command runs there. The
new worktree starts clean, which is the property the switch destroys. Given `path`, `EnterWorktree`
adopts a worktree `git worktree add` already created, so moving into one is a single call.

Creating the worktree is not instant. `git worktree add` returns only once `.husky/post-checkout`
has finished, and that hook runs `yarn install` in the new worktree over the tree it seeded from the
primary checkout, which can take minutes. A shell tool kills a command that outlives its timeout,
and Claude Code's Bash tool defaults to 120 seconds, so an agent session runs `git worktree add`
with a `timeout` of `600000`, the tool's ceiling. A run killed partway leaves a half-linked
`node_modules`. The hook prints the instruction before the install starts, so the repair,
`yarn install` in the new worktree, is on screen whenever it is needed.

A branch switch, a merge, a pull or a rebase that moves `yarn.lock` can wait on an install too,
because a git hook runs `yarn install` before the command returns. An agent session therefore gives
such a command the same `timeout`.

## A Path Restore Is Not a Branch Switch

The prohibition on moving another checkout's branch is about `HEAD`, not about the word `checkout`.
Restoring a path rewrites files and leaves `HEAD` where it is, so it remains available in every
checkout:

```bash
# Correct: the branch is untouched; only the named paths return to a recorded state.
git checkout -- apps/kitchen/app/routes/lanes.tsx
git checkout HEAD~1 -- docs/wiki/reference/codebase-index.md
git checkout .
git restore --staged services/api/src/access/access.service.ts

# Disallowed: no path follows the branch name, so the command moves HEAD and the working tree too.
git checkout feat/responsive-transcript
```

Every form of `git restore` belongs to this group. The distinction is what the command moves: a
branch switch moves `HEAD` and takes the working tree with it, and a restore moves file contents
under a `HEAD` that does not change. Reading the rule as a ban on `git checkout` blocks the ordinary
recovery from a bad edit, which is the opposite of what it is for.

## Re-Read the Branch Before Committing

A checkout's branch can change while a session runs in it. Someone switches it by hand, a rebase
moves it, a script leaves it detached. A session that recorded the branch at startup and trusted
that record is reading a value that has since gone stale.

```bash
# Correct: the branch is confirmed at the moment it matters, not at the moment the session began.
git branch --show-current
git commit -m 'fix(roster): drop a speaker who left the room'

# Disallowed: the commit trusts the branch recorded at startup, which may have moved since.
git commit -m 'fix(roster): drop a speaker who left the room'
```

Read it again immediately before a commit or a push, and confirm it is still the branch the work
belongs on. Where it has moved, the commit does not land there — stop and select the checkout again
rather than committing onto whatever the branch became. The check costs one command; the failure it
catches costs a rewritten history on a branch someone else is building on.

## Enforcement

The `checkout-selection` hook, registered in `.claude/settings.json`, checks every Bash call and
every GitHub MCP file-tool call against the sections above. `CHECKOUT_SELECTION_MODE` switches it,
`deny` by default, and [Hook Overrides](../../reference/ai/settings/hooks/overrides.md) lists every
hook's switch. What each mode does to each kind of call:

| The call                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `deny` (default) | `warn`  | `off`  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------- | ------ |
| A commit, merge, cherry-pick, revert or `am` made on `main`, and on `main` a `pull` of another branch, a `rebase` onto other work, or a `reset --hard`, `--soft`, `--keep` or `--merge` to a commit off `main`'s line (a bare `pull` or one of `main`, a bare `rebase` or one onto `main`'s upstream, and a `reset` with no mode flag pass)                                                                                                              | Denied           | Denied  | Passes |
| A push that targets `main`: a `main` or `HEAD:main` refspec, `--all`, `--mirror`, or a bare push whose upstream is `main`                                                                                                                                                                                                                                                                                                                                | Denied           | Denied  | Passes |
| A move of the local `main` ref: `git update-ref` of `main`, `--stdin` included, or `git branch -f`, `-m`, `-c` or `-d` naming `main` as the ref moved, or a force-create of `main` (`checkout -B main <start>`, `switch -C main <start>`) from a start off its line                                                                                                                                                                                      | Denied           | Denied  | Passes |
| A write to `main`, or to the default branch where none is named, through the GitHub API (`gh api`, with a `-F key=@file` value read from the file, curl, wget, httpie or xh: REST contents, git refs or merges, GraphQL `createCommitOnBranch`, `mergeBranch` into `main`, or `updateRef`, which names its ref by node id only and so is read as a write to the default branch) or the MCP tools `create_or_update_file`, `push_files` and `delete_file` | Denied           | Denied  | Passes |
| A branch switch, `gh pr checkout` and `gh pr co` included, in a primary checkout, one whose `.git` is a directory rather than a linked worktree's file                                                                                                                                                                                                                                                                                                   | Denied           | Advised | Passes |
| A commit, merge, cherry-pick, revert, `am` or push made after the checkout moved off the branch the session first saw it on                                                                                                                                                                                                                                                                                                                              | Denied once      | Advised | Passes |

The three verdicts follow from how often each call is legitimately wanted. Landing on `main` never
is, since `main` moves only through a merged pull request, so it is denied in every mode but `off`
and carries no exemption marker: a marker would be a route around the rule that every session could
take, and the one request that seems to need it, a change too small for a branch, is the case
[Nothing Lands on main](#nothing-lands-on-main) refuses. A `--all` or `--mirror` push is caught with
the explicit refspecs because it carries `main` along with everything else, and a bare push is
caught by its upstream because that is where git sends it. Moving the local `main` ref with
`git update-ref` or `git branch -f`, `-m`, `-c` or `-d` changes what `main` is as surely as a
commit, and a write through the GitHub API or the MCP file tools lands on the remote's `main` with
no push at all, so both are landings and are refused the same way. A call that names no branch is
read as aimed at the default branch, since that is where the API sends it. The hook reads each git
call through whatever would hide it from a match on its first word (a wrapper such as `env`, `sudo`,
`timeout` or `xargs`, `sh -c` or `bash -c`, `eval`, a command substitution, a reserved word such as
`if` or `!`, or a git alias), because a guard a prefix defeats guards nothing. A command that nests
wrappers past the depth the hook reads, and runs `git` or `gh`, is denied in every mode but `off`:
the hook cannot tell where such a call lands, and passing it would make the nesting itself the route
around the guard. A `git` or `gh` that is only an argument there, as in `echo git`, is not denied,
because nothing that command runs can land on a branch.

A landing is judged against the branch its checkout will be on when the call runs, not the branch it
is on when the hook reads the command. The hook carries that branch across the statements of one
command, so `git switch main && git merge feat` is denied in a linked worktree as well as a primary
checkout: judging the merge against the branch the worktree starts on would pass a landing the first
statement set up. Where a call's directory cannot be known before the command runs, after a `cd`
into `$(...)`, a backtick or a variable the command never assigns, the call is skipped rather than
judged in a checkout it may not run in. A `$VAR` is expanded only from an assignment earlier in the
same command, never from the hook's own environment, which is not the environment the command runs
in.

A branch switch is sometimes wanted: the developer can ask for one directly, in a checkout they are
working in by hand. So it is denied by default and advised under `warn`, and a command ending in
`# checkout-selection-ok` downgrades the denial to a note, which keeps the warning in front of the
session while letting the asked-for move through.

A moved branch is the mechanical form of
[Re-Read the Branch Before Committing](#re-read-the-branch-before-committing). The hook records the
branch each checkout was on when the session first saw it, and the first commit, merge, cherry-pick,
revert, `am` or push made after that changes is stopped, with both branches named, once per checkout
and session. A stop makes the session re-read the branch before anything lands on it, where context
beside a call that runs anyway arrives after the work has landed. The move may still be deliberate,
and the hook cannot tell a developer's switch from a stray one, so the stop also records the current
branch as the new baseline, and repeating the call goes ahead: a confirmed move costs one retry,
never a marker or a mode change. Under `warn` the hook advises instead of stopping, and records the
branch the same way. A call whose own command switches the branch earlier is not judged for the
move, since the session made that move itself, and a main-landing or branch-switch denial wins over
this one, because either stops the call for a reason that holds whatever the baseline.

## A Session's Skills Pin to Its Launch Directory

Claude Code loads the skill catalog of the directory a session is launched in, and can keep it after
a move into a worktree with `EnterWorktree`: the move changes where commands run, and usually not
which skills load. A worktree with no `.claude/skills` of its own loads the main checkout's either
way, per [Loading Mechanics](../../reference/ai/claude-code-mechanics.md), so a session started in
the main checkout may go on running that checkout's skills, on whatever branch it is parked on. An
invoked skill names its origin on its first line, as `Base directory for this skill: <path>`, which
settles which copy ran per invocation. Hooks are the contrast, since every entry in
`.claude/settings.json` resolves its script through `git rev-parse --show-toplevel` and so runs from
the session's own checkout.

Two habits keep the pinned catalog the right one. Start a session inside the worktree it will work
in: run `claude` from the worktree's directory, pick the worktree from the `@` typeahead in
`claude agents`, or create and enter one with `claude --worktree <name>`, which branches a new
`worktree-<name>` from main. And return the main checkout to `main` when its branch's work is done.
Working on it is fine: manual coding, a live dev server, or a branch handed over with
`checkout-in-main` all put it on a branch deliberately, and a branch freshly handed over sits at or
near main's tip. Parking is the hazard, because a primary abandoned on a merged branch serves that
branch's skills to every session launched there indefinitely.

The failure is silent and self-concealing, because a skill is the one artifact a session treats as
authoritative without re-reading: a session following a superseded revision acts on it confidently
and produces work that looks correct, down to reporting a rule conflict that does not exist. Nothing
else catches it, since `yarn rules:check` holds committed text against committed text, and a stale
main checkout and a current worktree are both committed and each internally consistent. The
`checkout-health` hook is what reports it, at session start, naming a main checkout behind
`origin/main` whose missing commits change `.claude/skills`.

## A Worktree Takes the Main Checkout's Local Corpus

Files excluded from version control exist only in the checkout that created them, which in practice
is the main checkout. Adding a worktree creates a working tree from the repository's tracked
contents and nothing else, so without a seed a session running there finds those files absent. A
contributor's user-level skills are the exception: Claude Code loads them in every checkout,
worktrees included, from outside the repository, so they are the one part of the uncommitted layer
that reaches a worktree session without the seed.

The seed answers most of the absence: it links each of the main checkout's local files into the new
worktree, so an edit made in the main checkout reaches the worktree at its next read, and copies
each local rule and its Copilot mirror, because Claude Code does not load a rule whose link resolves
outside the project. A copy drifts once the main checkout's file changes, which would leave a
session following a rule its owner has since revised, so the seeding hook brings a seeded worktree's
copies level at every session start, and
`node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --sync-local`, run from the
worktree's root, does the same mid-session.
[Git Hooks](../../reference/workflows/git-hooks/index.md) describes the seed.

The rest is answered by reaching the one copy that exists. A session in a worktree reads the main
checkout's local files directly, by absolute path, and
[Stay in Your Own Checkout](worktree-isolation.md) admits that reach: what it forbids elsewhere is a
change landing in a working tree whose branch another session is building, and a local file is on no
branch, so nothing another session holds can be corrupted by it. The `worktree-isolation` hook
passes the path for the same reason. Claude Code itself still refuses an edit outside the worktree
to a session it started isolated in one, so a local file is changed from a session in the main
checkout, which the `local-editing-files` skill reaches from a worktree (a local rule or a local
skill goes through `ai-modifying-rule-skill`, `ai-adding-rule` or `ai-adding-skill`), or its text is
handed to the developer to place. Where an agent needs a rule carried by such a file, its prompt
names that file's path in the main checkout, as with any rule it is sent to read, so the agent reads
the rule itself rather than a restatement of it.
