<!-- Rule-sync: cea2437b2d3e -->

# Stay in Your Own Checkout

A session confines itself to the directory it started in, and this page says why and what breaks
when it does not.

## Content

This repository is routinely checked out several times at once (worktrees under
`.claude/worktrees/`, and full sibling clones elsewhere on the machine) precisely so that several
branches can be worked simultaneously without disturbing one another. That guarantee only holds if
each session stays put: it never changes directory into another checkout, and never reads or edits a
file there, apart from the main checkout's local files that _A Local File in the Main Checkout_
describes and the committed scripts that _Committed Scripts That Run Git in Another Checkout_ names.

Each checkout has its own branch, its own working tree, and its own uncommitted state. A command
that reaches into a sibling is editing a workspace whose session you cannot see and whose state you
did not establish. The damage is rarely a clean failure: the write succeeds, the other session's
next command sees an unexplained change, and the cause is two checkouts away.

The tell is an absolute path naming a different checkout. Within a session, paths are relative to
where it started, so an absolute path pointing elsewhere is the moment work escaped its boundary.

### What Belongs Here

This page sets the isolation rule, extends it to configuration and to module resolution, names the
committed scripts that run git in another checkout, and states why work inside another checkout is
never delegated to a subagent and why a session never switches checkouts while a subagent runs.

### What Does Not

Two neighboring subjects sit outside this page. How a worktree is created or torn down is a workflow
mechanic rather than a boundary, and [Checkout Selection](./checkout-selection.md) decides which
checkout a branch's work belongs in, and when and from where a worktree is created for it.

## Configuration Counts

The rule extends past files being edited to files being _pointed at_. A hook or a settings entry
naming another checkout's copy of a script couples the two invisibly: editing the script in this
checkout has no effect, while editing it in the other changes behavior here. The coupling is
undetectable from either side, because both files exist and both look correct.

## Enforcement

The harness guards one direction of this rule on its own: a session rooted in a worktree is refused
a git operation it cannot show targets that worktree. The other direction it does not guard, and
what it does instead is the reason the rule needed a hook.

A session rooted in the main checkout that runs `cd .claude/worktrees/<name> && …`, or edits a file
there by absolute path, meets a directory-access prompt. That prompt sits outside
`bypassPermissions`, so a session configured never to ask still asks. The harness then records every
approval as an allow rule for whatever fragment carried the path. A permission list accumulating
`cd <worktree> *` entries and worktree subpaths under `additionalDirectories` is the trace of
exactly this: a session working across checkouts, and a harness recording each crossing as though it
were a rule worth keeping.

The `worktree-isolation` hook converts that prompt into a denial that explains itself. The hook
denies a Bash call when any path-shaped token in it resolves into a different checkout of the same
clone, and an Edit or a Write when its target does. The denial names the two routes that stay inside
the rule (`EnterWorktree`, which moves the session into the checkout, or a session launched there),
so the next call is the right one rather than the same one with a broader approval. Where the denied
call launches a Claude Code session, the denial also names _Starting a Session in Another Checkout_
in `.claude/skills/sessions-starting-background/SKILL.md`, the procedure that moves this session
into the checkout to launch the new one there, so the launch is never handed to the developer as a
command to run in a terminal.

```bash
# Correct: the session moves into the checkout, and every later call is relative to it.
# (EnterWorktree, then:)
git status --short

# Disallowed: reaching into a sibling from the checkout this session started in.
cd .claude/worktrees/1995-pages-configuration && git status --short
```

`WORKTREE_ISOLATION_MODE=warn` downgrades the denial to injected context, and `off` silences the
hook, the same two switches the repository's other guard hooks carry. Every hook's switch, with its
default and values, is [Hook Overrides](../../reference/ai/settings/hooks/overrides.md).

### What the Hook Passes

Four kinds of path pass the hook deliberately:

1. **A Path Into an Unrelated Repository**: a foreign clone is not this rule's concern
2. **A `git worktree` Command**: naming a worktree is what the lifecycle subcommands are for
3. **The Shared `.git` Directory**: it is this session's own metadata rather than another checkout's
   working tree
4. **A Local File in the Main Checkout**: it belongs to no branch at all

#### A Path Into an Unrelated Repository

The hook compares checkouts of one clone, so a path into an unrelated repository is not this rule's
concern, and a foreign clone falls through to the harness's own directory gate.

#### A `git worktree` Command

`git worktree` commands pass untouched, because naming a worktree is what the lifecycle subcommands
are for.

The pass leaves where a new worktree lands to the harness and to the session. Where a session
creates a worktree for another branch depends on how it holds its checkout, and
[Where a Session Creates a Worktree](./checkout-selection.md#where-a-session-creates-a-worktree)
sets each route in one place. The hook checks none of it, so a command the routes rule out, such as
a relative `.claude/worktrees/<name>` run from inside a worktree, still passes.

#### The Shared `.git` Directory

The `.git` directory a clone's checkouts share is worth stating plainly, because the path looks like
the reach this rule exists to stop. A linked worktree has no `.git` directory of its own (its `.git`
is a file naming one under the main checkout), so every commit this session makes writes objects and
refs under a path that begins with the main checkout's, and its `info/exclude`, `config` and hook
scripts are the ones governing this session. Denying that path denies a session its own metadata
over a spelling.

The exception inside the exception is `worktrees/<name>/`, which stays denied: that is where each
linked checkout keeps the `HEAD` and index belonging to it. This session's own is denied too, and
loses nothing: a git command run inside the checkout reaches that state already, and a path into it
is never the way.

#### A Local File in the Main Checkout

A local file in the main checkout passes against the direction this rule was written for, so it is
worth the same care. A local file is one that git ignores and does not track, and whose name, or the
name of a directory above it, holds `.local.` or ends in `.local` (`CLAUDE.local.md`,
`settings.local.json`, `.prettierignore.local`, anything inside a directory named `drafts.local`),
or that sits under a directory named `local` relative to the main checkout's root, such as
`.claude/local/rules/`. Local files are per-machine state the developer keeps in the main checkout,
and a worktree is created from tracked contents alone, so what a worktree holds of them is what the
seed gave it: links to the main checkout's copy, and copies of its local rules and their mirrors.
The main checkout's copy is the one every worktree draws on, and reaching it cannot corrupt another
session's branch: the harm this rule prevents is a change landing in a working tree whose branch
another session is building, and nothing git ignores and does not track is on a branch.

The test needs both halves, the name marker and git's answer. The marker alone would pass a tracked
file that happens to carry it (a committed `thing.local.ts`, or a file force-added under a `local/`
directory), and a restatement of `.gitignore` in the hook would drift from the file it restates, so
git answers whether the path is ignored and untracked. Git's answer alone would pass every ignored
path in the main checkout, environment files and dependency trees included, where the reason for the
carve-out is the local corpus and nothing wider.

The hook passes such a path in the main checkout only. Past its links back to the main checkout, a
sibling worktree holds only its own copies of the local rules and the local settings of whichever
session runs there, which is another session's configuration and falls under the rule's own
extension to configuration in _Configuration Counts_. Every other path in another checkout stays
denied.

The hook passing a path is not the harness allowing it. Claude Code refuses an edit outside the
worktree to a session it started isolated in one, whatever any hook decides, so a worktree session
reads the local corpus and a session in the main checkout writes it. The carve-out keeps the hook
from adding a second refusal on top of the harness's, and from denying the reads the harness allows.

#### A Quoted Search Pattern

A search for a relative import string, such as `rg -n '../portrait-audio' packages`, carries a token
that resolves from a worktree's root into the main checkout, though the search reads nothing there.
The hook therefore does not judge the pattern of `rg`, `grep` and `git grep` where it is one wholly
quoted word that runs no command substitution. The hook reads the command as the shell splits it, so
a quoted pattern holding a space or a `|` stays one word.

The carve-out fails closed, so the hook still judges these words as paths:

- **A pattern that is not one wholly quoted word**: an unquoted or partly quoted pattern, or a
  quoted one that runs a command substitution
- **A pattern the command line hides**: one written after a redirect, or in a search inside a
  command substitution
- **Every operand of a search carrying `-f`, `--file` or `--files`**: the search reads a file or
  lists files in place of a pattern
- **Every word of a search where any word can expand into further arguments**: a variable or command
  substitution outside single quotes, an unquoted brace, or an unquoted glob in a word that does not
  begin with a literal character, any of which the shell can turn into a flag that moves the pattern

Failing closed guards against an accidental reach, not deliberate evasion. A `RIPGREP_CONFIG_PATH`
or `GREP_OPTIONS` setting, or some zsh array and loop forms, can still make the program read as a
path a word the hook took for the pattern, and the hook sees none of them in the command it reads.

A flag can also change which word the pattern is. `-e` or `--regexp` names the pattern wherever the
word right before that flag cannot take the flag as its own value: no word there, a word that is not
a flag, a cluster of short flags that take no value, or a long flag written `--name=value`. In
`rg -e foo --glob -e '../order-totals'`, `--glob` takes the second `-e` as its glob, so the quoted
word is a path and not a pattern.

A pattern given by position passes only where every word before it, and every flag after it up to
`--`, is a cluster of short flags that take no value. `--pre` names a program the search runs on
each file and `-g` a glob, so either puts its value where the pattern would sit, and a pattern flag
written after the first operand, in a spelling such as `--regexp=token` or `-ie`, turns that operand
into a path. Which letters take no value depends on the program: `-r` and `-E` take none in `grep`
and `git grep`, and take a value in `rg`, where `-r` is `--replace` and `-E` is `--encoding`:

```bash
# Correct: each quoted word follows valueless short flags or a free-standing -e, so it passes.
rg -n '../order-totals' packages
grep -rn '../order-totals' packages
grep -rn -e '../order-totals' packages
rg -g '*.ts' -e '../order-totals' packages
git grep -n -e '../order-totals' -- packages

# Disallowed: --glob, and -r (rg's --replace), each take the second -e as a value, --pre names a
# program, and a brace or a variable can expand into a flag, so each quoted word is judged as a
# path.
rg -e foo --glob -e '../order-totals'
rg -e foo -r -e '../order-totals'
rg --pre '../scripts/run' pattern
rg '../order-totals' {-e,.}
rg '../order-totals' "$FLAGS"
```

## Committed Scripts That Run Git in Another Checkout

Two committed scripts reach into another checkout of the clone, as an exception to the rule. Both
run git through `GitClient` in `@tooling/github`, against the worktree that holds a pull request's
branch:

| Script                                                     | What it does in the other checkout                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `yarn workspace @tooling/agents pr-managing:state`         | Reads the paths the worktree has uncommitted and how far its branch has diverged from origin's |
| `yarn workspace @tooling/agents pr-managing:sync-worktree` | Resets the worktree to origin's head with `git reset --keep`                                   |

The exception exists because an orchestrating session has to know what a branch's worktree holds,
and to bring that worktree level with a push its writer made, without entering the worktree.
Entering it is ruled out while any writer runs, by _A Session Never Switches Checkouts While a
Subagent Runs_, and an orchestrating session usually has several running. The harm this rule
prevents is a write landing beneath a session that is building the branch, so the reset runs only
where the worktree is clean, holds no unpushed commit and has no session writing to the branch, and
`--keep` refuses to discard a change it would overwrite. The read changes nothing at all.

The exception belongs to the scripts and not to the session. A script states each command, its
conditions and its failure once, in reviewed code, while a `git -C` the session writes by hand
carries none of that, so the session runs the scripts and the hook still denies the hand-written
command. The scripts' own command lines name no path in another checkout, so the hook passes them:

```bash
# Correct: the committed script reads the branch's worktree through GitClient.
yarn workspace @tooling/agents pr-managing:state 4801

# Disallowed: the session reads the sibling worktree by hand, outside the committed scripts.
git -C .claude/worktrees/export status --porcelain
```

## A Worktree Resolves Modules From Itself Alone

The boundary holds for module resolution too, and there the reach is made by the toolchain rather
than by a command. A worktree under `.claude/worktrees/` sits inside the main checkout, and Node,
TypeScript, Vite and Jest all resolve a bare specifier by walking every ancestor `node_modules`. A
package the worktree's own tree cannot provide therefore resolves from the main checkout's, at
whatever version that branch installed. CI has no ancestor tree, so the same import fails there, and
a typecheck or a suite that passed in the worktree said nothing about the branch.

The compiler falls through more often than the runtime does. Node stops at the first directory that
holds the package and fails there when its `exports` map lacks the subpath, while TypeScript keeps
walking past that miss. So a branch that upgrades a dependency whose new major drops a subpath
export typechecks in a worktree against the main checkout's older copy, and fails in CI with an
error nothing local reproduces. A branch that removes a dependency falls through in both.

### The Fence Stops the Walk

Claude Code creates its worktrees under `.claude/worktrees/` and offers no setting to place them
elsewhere. The one lever is a `WorktreeCreate` hook, which replaces creation wholesale and gives up
what Claude Code does for the worktrees it creates itself: the cleanup sweep, the lock held while an
agent runs and the transcript that follows the session. A worktree outside `.claude/worktrees/` also
costs an approval prompt every time a session enters it. So the walk is stopped rather than moved.
`.claude/worktrees/node_modules`, the fence, lies on every worktree's walk ahead of the main
checkout's tree, and holds a stand-in for every package the main checkout's `node_modules` holds. A
stand-in exports one declaration file and one runtime file for its root and every subpath, both
named `resolved-outside-this-worktree`, so the compiler reports the import as not a module and the
runtime throws, each naming the path:

```text
error TS2306: File '…/node_modules/dep/resolved-outside-this-worktree.d.ts' is not a module.
Error: "dep" is not installed in this worktree: the lookup climbed out of the worktree and …
```

The declaration is withheld for a subpath the main checkout's copy exports as JavaScript with no
declaration beside it. TypeScript looks for a declaration in every ancestor `node_modules` before it
accepts JavaScript from any of them, so a stand-in offering one there would win over the worktree's
own JavaScript; without it, the compiler finds the worktree's file as it does in CI, and reaches the
stand-in's runtime file only where the worktree lacks the package.

The declaration is withheld as well for a subpath exported as an asset (a stylesheet, a font, an
image) with no `.d.css.ts`-style declaration beside it, which is the only declaration TypeScript
tries for one. An import such as `@fontsource/montserrat/files/…woff2?url` then falls through to the
ambient module a bundler's types declare for it, as it does in CI, rather than stopping at the
stand-in's declaration. A conditional target keeps the declaration where it names `types`, or where
any condition TypeScript matches offers one, since TypeScript moves on to the next condition when
one resolves nothing.

A worktree's own packages still win, because its `node_modules` comes first on the walk; the fence
answers only what the worktree could not. The main checkout's workspace links are fenced with the
rest, because a link resolves into the main checkout's `tooling/` and `packages/` on whatever branch
that checkout is on, and a worktree reaching one runs another branch's source rather than failing.

### A Worktree No Seed Has Reached Holds Its Hooks Closed

Claude Code creates a worktree without a checkout, so `post-checkout` never seeds it, and
`setup-worktree.mts --hook` seeds it at `SessionStart`, after `EnterWorktree` and at
`SubagentStart`. A Claude Code hook in a worktree no seed has reached would otherwise have two ways
to go, and both are wrong: resolve its packages from the main checkout, running another branch's
code, or hit the fence and fail open, which turns the guards off. So the hook runner holds every
hook closed instead, apart from the install notice, whose imports never reach a package, through
`tooling/agents/src/hooks/run-hook.mts`: in a worktree with no `node_modules`, or where the hook's
import reaches a stand-in, a `PreToolUse` guard exits 2 and blocks the call, naming the seed
command, and lets that command and `yarn install` through so the session can repair the worktree
that holds it. A hook at any other event exits 1, a hook error the harness shows without blocking,
because exit 2 at `Stop` would keep the turn running and at a prompt event would discard the prompt.
A main checkout with no install is not held, since holding it would block the install that repairs
it.

### Every Install Keeps the Fence Current

Every checkout's install keeps the fence current: the root `postinstall` runs
`tooling/github/src/worktrees/scripts/setup-worktree/exec.mts`, which in the main checkout
reconciles the fence with its `node_modules`, and in a worktree adds and rewrites stand-ins without
removing any, because a worktree's install can run while the main checkout's is still linking and a
package missing for a moment would lose its stand-in. Each stand-in is stamped with the format that
wrote it, and an install whose branch writes an older format leaves a later one's stand-in alone, so
two branches installing in turn never undo each other's correction. Nothing else writes the fence,
and a failure naming the fence's file is a missing or stale install rather than a defect in the
code, which `yarn install` in the worktree repairs:

```bash
# Correct: the worktree installs what its own branch declares, or seeds a tree it has none of.
yarn install
node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts

# Disallowed: removing the fence from a worktree compiles it against the main checkout's packages.
rm -rf ../node_modules
```

## Work in Another Checkout Is Not Delegated

A session works in the checkout it is rooted in, and `EnterWorktree` is how a session changes which
checkout that is. A subagent cannot use it, so work that has to happen inside another checkout is
not something a session can hand off.

Three routes into another checkout exist for a subagent, and all three fail:

- **Switching by `path`**: refused, on the grounds that switching is available only to a session
  already inside a worktree
- **Creating a worktree by `name`**: refused, because a subagent runs under a working-directory
  override, and the refusal names an `Agent` parameter that the tool does not expose
- **Launching the agent with `isolation: "worktree"`**: the agent reports a successful switch and
  then has every subsequent command redirected back to the shared checkout, because the tool-level
  switch and the sandbox pin disagree about where that agent stands

The practical shape of the failure is worth naming, because discovering it costs a whole delegation.
An agent sent to open a pull request from another branch runs `git worktree add` successfully, and
then cannot run a single command inside what it just built. Nothing about the failure is visible to
the dispatching session until the agent reports back.

```text
Correct: in the main checkout, the session creates the branch, enters it, works there, and returns.
  git fetch origin main
  git worktree add .claude/worktrees/dropdown-modal -b fix/dropdown-modal --no-track origin/main
  (EnterWorktree, then the cherry-pick and the push, then ExitWorktree)

Disallowed: an agent is sent to do the same work, and stalls at the worktree it cannot enter.
  Agent(prompt="Create a worktree off main, cherry-pick the fix there, and open the pull request.")
```

What still delegates is the reading that precedes the work. A subagent searching for call sites,
reading a rule corpus or summarizing a diff needs no particular working directory, and the saving
that makes delegation worthwhile applies to it unchanged. What does not delegate is the commit, the
push and the pull request, and a session that needs those made on another branch makes them itself.

The restriction is about reaching a checkout, never about working in one. A subagent starts in its
session's working directory, so a session that has entered a worktree launches its agents inside it:
an agent launched after `EnterWorktree` reports the worktree's path and branch, and its writes land
there with no denial from the hook. Its own `EnterWorktree(path)` call is refused with the message
that it is already in that worktree, so reaching another checkout stays with the session. Inheriting
the working directory is the route that works, while `isolation: "worktree"` still fails, so a
session that has entered a worktree does not pass it. Writing work inside the session's own worktree
therefore delegates as it does anywhere else, and the dispatching session keeps none of the rule
reads that writing draws.

```text
Correct: the session has entered the worktree, so the agent it launches starts there and writes there.
  (EnterWorktree .claude/worktrees/roster-cleanup, then:)
  Agent(prompt="You own services/api/src/roster/roster.service.ts. ...")

Disallowed: the agent is sent into a worktree its session never entered.
  Agent(prompt="In .claude/worktrees/roster-cleanup, edit services/api/src/roster/roster.service.ts.")
```

### A Pull Request's Branch Has a Writer of Its Own

A session that orchestrates several pull requests cannot enter each one's worktree, and the
restriction above rules out sending an agent there. It sends the `pr-writer` agent instead, which
Claude Code isolates in a throwaway worktree of its own. The writer reaches the pull request through
git alone: it fetches the branch, checks the head out detached and pushes `HEAD` back to the branch,
so every write stays inside the checkout the agent was given and the guard needs no exception. The
writer starts from the remote head, `origin/<branch>` as its own fetch left it, because that head is
the one state of the branch every session can see. A local branch or another checkout's working tree
can hold work no other session has pushed, and a writer that started from it would push that work
under its own commits.

```text
Correct: the writer gets a worktree of its own and reaches the branch through git.
  Agent(subagent_type="pr-writer", isolation="worktree", prompt="Fix ... on branch feat/export.")

Disallowed: the writer is told to work in the worktree that already holds the branch.
  Agent(subagent_type="pr-writer", prompt="Work in .claude/worktrees/export and fix ...")
```

## A Session Never Switches Checkouts While a Subagent Runs

A subagent inherits its session's working directory when it starts, and it goes on following the
session afterwards. `EnterWorktree` and `ExitWorktree` change where the session stands, and every
subagent still running is moved with it, whatever checkout its prompt named. The agent keeps issuing
the reads it was briefed to make, against the checkout it was launched in, and two guards then
refuse it from both sides:

| The agent reads                   | Refused by                    | On the grounds that                                               |
| --------------------------------- | ----------------------------- | ----------------------------------------------------------------- |
| The checkout it was launched in   | The harness                   | The session is isolated in a worktree, and the path is outside it |
| The worktree the session moved to | The `worktree-isolation` hook | The agent's own record says its session works in the other one    |

An agent in that state can read no file and run no `git` read, so it finishes with an empty report
that looks like a clean one. The reads it made before the switch succeeded, which is why the failure
shows only in what comes back, and a fan-out of read-only agents caught mid-run spends its whole
budget on nothing.

The session therefore waits for its last running agent before it switches, and an agent that has to
start inside a worktree is launched before the others start or after the last of them reports. Work
that needs a worktree, such as a push or a fix on another branch, is ordered after the reading
rather than beside it.

### Continuing an Agent a Switch Stranded

A stranded agent is continued and never replaced. Once the session is back in the checkout the agent
was launched from, a `SendMessage` telling it to carry on resumes it with everything it had already
read, so it repeats only the reads that were refused. A fresh launch pays for the agent's whole
setup a second time and discards work that was sound.

```text
Correct: the session returns, and the stranded agent carries on from what it holds.
  ExitWorktree
  SendMessage(to="<the stranded agent>", message="Your reads work again. Carry on from where they
              were refused.")

Disallowed: the stranded agent is abandoned and its work is launched again from nothing.
  ExitWorktree
  Agent(subagent_type="pr-lens-reviewer", prompt="<the same prompt>")
```
