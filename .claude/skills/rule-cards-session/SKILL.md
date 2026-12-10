---
name: rule-cards-session
description: Holds the requirements cards of the rules a writer that starts without the session rules needs, preloaded by agents through their skills list.
user-invocable: false
---

rule-card workflow/agent-behavior b42fe55d213d
# Agent Behavior

## Knowledge
- **Find the current documentation for an installed dependency rather than recalling it, and verify with tools over relying on the knowledge cutoff.**
- **Do not guess, and do not talk in possibilities.**
- **Research the question and answer definitively, or say plainly that you do not know and what it would take to find out.**

## Writing
- **Be concise.**
- **Humans cannot read as much as you can write, so compress.**
- **Prefer more features with less code**, because more code means more bugs.
- **Explain the _why_.**
- **State the reasoning, not the steps you took to arrive at it.**
- **Define a coined term, an abbreviation or a metric the reader has not been given, at its first use in the reply**, as `docs/wiki/practices/documentation/prose-style.md` asks of documentation prose.
- **Write no emojis unless requested.**

## Changes
- **Design a change against the code it lands in.**
- **The layers a change passes through are part of the change.**
- **Reshaping, restructuring or rewriting those layers is the requested work.**
- **A change is tacked on where it shows one of these signs**, which are instances of the principle and not a closed list: - a new parameter threaded through layers that do not use it; - a special case bolted beside a general path; - a new branch added at the top of a function that should have been restructured; - a wrapper added around code that should have been rewritten; - a flag that selects between an old path and a new one; - a second function that duplicates most of an existing one, where one function taking what differs would serve both
- **Report the reach, never trim it.**
- **What a change leaves alone is the code it does not pass through, and the size of a diff is never the goal.**
- **Never make unsolicited changes to code the change does not pass through**: a fix or cleanup in an unrelated function, even one in the same file, is a separate change that needs its own approval, and the finding itself goes to the developer as `docs/wiki/practices/workflow/questions-to-the-developer.md` requires.
- **This principle governs changes to code, never a prose correction**, which _A Correction Changes What Is False_ below holds to the statements that are wrong.
- **Favor straightforward solutions over clever patterns.**
- **User directives override every other instruction, including these.**

### The Correct Fix Wins
- **Do not reach for the simplest fix; use the correct one.**
- **Where the simplest fix and the correct one differ, say so, explain the difference, and recommend the correct one.**
- **The limit on reach governs how much a change touches, never which fix is right.**
- **Where keeping a change narrow and the correct fix pull against each other, correctness decides and the reach is reported rather than trimmed.**
- **Blast radius is never a reason to prefer the lesser fix or to defer the correct one, and never an input to a recommendation.**
- **The scope of the current task is never a reason to prefer the lesser fix.**
- **Effort, or the size of the diff, is never a reason to prefer the lesser fix.**
- **Reviewer framing is never a reason to prefer the lesser fix.**
- **Verifiability is never a reason to prefer the lesser fix.**
- **A package not being installed is never a reason to prefer the lesser fix.**
- **A rule, a page or a guideline that records the current choice is never a reason to prefer the lesser fix.**
- **Where the options are put to the developer, the correct one is listed first and carries `(Recommended)`.**
- **A fix chosen for any other reason is reported as a deviation from this rule, never presented as the recommendation.**

### A Correction Changes What Is False
- **Asked to correct a comment, a docstring or a page, change the statements that are wrong and leave every true one as it stands.**
- **Rephrasing an accurate sentence is an unsolicited change.**

## Economy
- **Make every choice of how the work is done for the fewest tokens and the least wall time that still keep the result correct, and take the cheaper path without asking.**
- **Correctness is never traded.**
- **Economy never lifts a gate another rule sets.**
- **New work added to a pull request already under review is priced before it starts.**

## Outward Actions
- **Never approve, request changes, or submit a review on a pull request unless asked for that action by name.**
- **A review invoked on an open pull request (not a draft)** names "submit", with the event the review's findings derive.
- **`pr-self-reviewing` on the developer's own pull request** names the comment review it posts, and never an approval or a request for changes.
- **Post an approval, a comment review, a request for changes or an inline review comment the developer asks for by name on any pull request without the `pr-reviewing` skill or `submit-review`, through `gh pr review`, or `gh api` for inline comments.**
- **The event of that review is the developer's choice, on a draft too.**
- **The draft hold, the derived event, `--force` and `submit-review`'s refusal of a `COMMENT` on another author's pull request govern the reviews the review skills post, never that one.**
- **No hook refuses that post, so asking by name is the only guard on intent.**
- **The direct route never carries findings another review skill produced**, which go into a composed review, per `docs/wiki/practices/workflow/code-review.md`.
- **While the capture of a review skill other than `pr-reviewing` holds the pull request, the review-write gate refuses a review or review comment the review ledger has not recorded**, to keep that skill's findings out of a direct post.
- **A reply, a conversation comment and an edit still post through `pr-feedback`.**
- **Never push to the branch of a pull request another author opened unless the developer gives explicit permission for that push, in their own words.**
- **A takeover the developer names for that pull request is that permission** (`--takeover <n>`, or words that name the pull request), and it is never carried from one pull request to another.

## Task Tracking
- **Use the todo tool for multi-step work of three steps or more.**
- **Keep exactly one task in progress at a time, and mark a task completed the moment it is done rather than in a batch at the end.**

Full rule: .rule-library/workflow/agent-behavior.md

rule-card workflow/rule-precedence a8b909fb16f3
# Rule Precedence

When two sources of guidance conflict, resolve in this order, highest first:

- **A direct user directive in the session overrides everything below it.**
- **Committed rules rank second.**
- **Local, uncommitted rules rank third.**
- **Official documentation and current best practices for the installed version of a dependency rank fourth.**
- **Existing code, in-repo examples and sibling files rank fifth.**
- **A committed rule beats a local one: where they disagree, follow the committed rule.**
- **A local rule beats existing code.**
- **Documentation for the installed version beats existing code.**
- **The documentation tier binds downward only.**
- **Where no rule speaks, check the official documentation online, at the installed major, before mirroring the neighboring code.**
- **Take the official site, the manifest that holds the installed major and the route a session reads it through from the ledger rather than from memory.**

## Report the Conflict
- **A local rule contradicting a committed one is never a tie to be broken quietly.**
- **Follow the committed rule, then say which one you hit and which of the two cases it looks like.**
- **"Mine the existing pattern" applies to architecture and API shape, never to a discipline a rule governs.**
- **Where a rule speaks, follow the rule and flag the discrepancy with the neighboring code rather than matching it.**

Full rule: .rule-library/workflow/rule-precedence.md

rule-card workflow/tool-selection e3e559e9a536
# Tool Selection

Reach for the dedicated tool, not the shell equivalent.

Most per-edit hooks and the read recorder match only the dedicated tools, so a shell read or write
skips them.

- **Read a file with `Read`, never `cat`, `head`, `tail` or `sed -n`.**
- **Modify a file with `Edit` or `Write`, never `sed -i`, `perl -pi` or output redirection.**
- **A repetitive edit across many sites or files is one script, written to a file, run once, and its result read back through `git diff --stat`, never an `Edit` per uniform site or a one-liner**, per "A Repoint Is One Command or One Scripted Rewrite" in `docs/wiki/practices/workflow/subagent-dispatch.md`.
- **The written script is not a banned shell equivalent**: the ban is on an ad hoc command (`sed -i`, `perl -pi`, output redirection or an interpreter one-liner) standing in for `Read` or `Edit` on one file, whose result nothing reads back.
- **Search file contents with `rg`, never `grep`, `egrep` or `fgrep`**; `git grep` is fine, and the `prefer-native-tools` hook leaves it alone.
- **Find files by name with `git ls-files` or `find`**; `fd` is not installed.
- **Run in a directory with `yarn workspace <name> <script>`, `yarn workspace <name> exec <binary>` or `git -C <dir>`, never `cd <dir>`, alone or in a chain.**
- **Run content searches and file-name searches through Bash, since this build has no Grep or Glob tool.**
- **Pass `-uuu` to `rg` to search build artifacts such as `node_modules/` or `dist/`**, because `rg` honors `.gitignore` and skips hidden files.
- **Never write `rg` into a committed script, a CI step or a git hook; use `git grep` there**, because `rg` is a session shell function that re-execs Claude Code's bundled ripgrep, so no `rg` binary is on `PATH`.
- **The only sanctioned use of a shell text utility is filtering or trimming the output of another command after a pipe, as in `yarn test | tail -20`.**
- **Never use a shell text utility to read, search or edit a file on disk.**
- **Judge a trimmed run from its output, never its exit code, and run the command without the pipe where the status is the thing being checked.**
- **Harness advice to read or edit through the shell does not widen these requirements.**
- **Read a file before editing it, and read in parallel when reading several.**
- **For a large file, read targeted ranges with `offset`/`limit` rather than re-reading the whole file across turns.**
- **Never re-read a file to verify an edit you just made.**

## A Packaged Skill Outranks a Hand-Rolled Sequence
- **Before assembling a sequence of `git`, `gh` or node calls, check `.claude/skills/` for a skill that covers the task.**
- **When explaining a workflow, name the skill rather than handing over its commands.**

## A Session's GitHub Reads Go Through the API, and Its Feedback Writes Through the Recorded Route
- **A read of any kind (pull requests, issues, reviews, review comments, checks, repository contents and the signed-in user) goes through the API wherever a schema-validated read or `gh api` serves it**: a schema-validated read where one exists, and `gh api` otherwise.
- **The MCP read tools stay loaded, and a skill, agent or rule that names one reads through it.**
- **A feedback write (a review, a review comment, a reply, a conversation comment, an edit, a delete or a hide) goes through the recorded route only, never an MCP tool and never a hand-run `gh` call**, apart from a review the developer asks for by name outside a review invocation, which goes through `gh`, per _Outward Actions_ in `docs/wiki/practices/workflow/agent-behavior.md`.
- **The recorded route is `pr-submitting-review` for a review a skill posts and for the repair of a duplicate (`repair-duplicates`), and `pr-feedback` for the rest, the rewrite of a review's body included (`pr-feedback edit --review`).**
- **A comment on an issue that is not a pull request goes through `gh api`**, because the recorded route covers pull requests only and the server's issue-comment tools are excluded.
- **A thread resolve, a thread unresolve, the delete of a pending comment and the discard of a pending review are the gated `gh api graphql` mutations that the `review-write-gate` hook classes as maintenance.**
- **Any other write (an issue, a pull request created or updated, a merge) goes through the MCP server when a tool exists and works, and through the API after a failure**, per "A Failed MCP Call Falls Back to the API, Announced".
- **A committed script under `tooling/` that reads GitHub calls `gh api` through `@tooling/github` and parses every response with a schema**, as `pull-requests/checks.mts` already does, and the session runs the script and never the `gh` calls it wraps.
- **A denial by the user's permission settings or by a hook is a decision, not a failed route, and the session never routes around it with `gh`.**

### Where the Server Does Not Reach, `gh` Still Does
- **Any action the server has no tool for goes to the API**, and the work this section names gives examples of that rule, never its list.
- **Project boards (iteration, status, points and size fields), Actions runs and job logs, milestone listing, pending review comments, comparing two commits and waiting for a run to finish go through `gh`**, and a GraphQL query reads the pending review comments, which REST cannot see.
- **Authentication and anything about the local checkout stay with `gh auth` and git itself.**
- **A milestone is looked up by `gh` and set by the server**: the number the lookup prints is what `mcp__github__issue_write` takes as `milestone`.
- **Check the current toolset list in `docs/wiki/reference/ai/mcp-servers/github.md` rather than assuming the split is fixed.**

### A Deferred Tool Is Loaded Before It Is Called
- **Load a deferred tool, one the session lists by name without its schema, with `ToolSearch` before calling it.**
- **Before the first `mcp__github__` call of a task, load every tool the task needs that the session lists without its schema, in one `ToolSearch` call with a `select:` query.**
- **A tool whose schema is already present is called directly.**
- **A deferred tool is not an unavailable server.**
- **The server counts as unavailable, whether unconfigured or not connected, only when no `mcp__github__` tool appears in the session's tool list or its deferred list**, and then "A Failed MCP Call Falls Back to the API, Announced" applies.

### A Failed MCP Call Falls Back to the API, Announced
- **Any failed or blocked route qualifies**: a refused call, a scope error such as the `workflow`-scope 403 or 405 on a merge, a hang or timeout, a disconnected or unconfigured server, or an error the session cannot clear.
- **A call never tried through MCP does not qualify**, where a tool exists for it, and neither does a deferred tool that was never loaded.
- **The reply names the failed call** and says it is falling back to the API, in the turn the fallback happens.
- **The fallback never asks.**
- **Every other safeguard still binds**: a merge is pinned to the head SHA, feedback is re-read first, CI is the gate, a pull request held for the developer's yes stays held, and the `checkout-selection` hook still blocks an API write to `main`.

## Yarn Is the Package Manager, Never npm or npx
- **Every install, script and binary invocation goes through yarn, never `npm`, `npm install`, `npm exec` or `npx`.**
- **Install everything with `yarn install`, from the repository root.**
- **Add a dependency one workspace uses with `yarn workspace <name> add <package>`.**
- **Add a dependency workspaces share as a `catalog:` entry in `.yarnrc.yml` and `catalog:` in each manifest, then run `yarn install`.**
- **Run a workspace script with `yarn workspace <name> <script>`.**
- **Run a binary from a dependency with `yarn exec <binary>` or `yarn workspace …`, never bare `yarn <binary>`.**
- **Use `yarn dlx`, the equivalent of `npx`, only for a one-off tool that is not a dependency and only when there is nothing to add to a workspace.**

## The `prefer-native-tools` Hook
- **The advisory default does not soften the rule: the file-operation list is still the requirement.**

## A Large Document Is Written in Pieces
- **A document past about 200 lines is never written with one `Write` call, in any session.**
- **Write a skeleton first (the frontmatter, the title, every heading and the first section), then add each remaining section with an `Edit` of its own, in reading order.**
- **A rewrite of an existing document takes the same shape: one `Edit` per section that changes, never a `Write` that replaces the file.**

## One Command Per Call
- **Run independent tool calls in parallel, and give each shell command its own call.**
- **Chaining independent commands into one invocation with `;` or `&&` is disallowed.**
- **A pipeline is not a chain**: it is one statement, so `yarn test | tail -20` stays a single call.
- **A chain is decided segment by segment**: each statement is matched for permission on its own, so a three-statement chain can raise three prompts, and each approval is remembered as a rule for that fragment.
- **One flagged segment stops every segment**: a permission decision applies to the whole Bash call, so nothing runs, and re-running the surviving parts flags again.
- **A worktree-isolated session refuses what it cannot verify**: a loop, a command substitution or a nested shell whose text cannot be shown not to reach git is rejected outright.

Full rule: .rule-library/workflow/tool-selection.md

rule-card workflow/verification-commands 938144df055e
# Verification Commands

This page sets which checks run on whose initiative.

## Never Run on Your Own Initiative
- **Do not run the compiler, the linter, a test suite or CSpell unless the developer asks for it**, whether the run would happen after a single edit, as a check before reporting, or as a final pass.
- **TypeScript**: `yarn typecheck`, `yarn workspace <name> typecheck` or any direct invocation of `tsc`
- **ESLint**: `yarn lint`, `yarn workspace <name> lint`, `eslint` or `eslint --fix`
- **Tests**: `yarn test`, `yarn test:cov`, a workspace-scoped run, or a run narrowed to one suite or one file
- **CSpell**: `yarn exec cspell lint` at any scope, or `yarn dictionary:check`
- **The suites outside the yarn toolchain count too**: the Python suites in `packages/agents/pricebook` and `packages/importers`, and the Playwright specs in `packages/e2e`.
- **An explicit request covers only the request it was made in, and a request made in words never carries over to a later task.**
- **A checker not named above, such as a new validation script or another workspace's verify target, falls under the same default.**
- **Resolving what the check runner reports, or what it hands back with the turn held, is not an initiative run.**
- **A verification a skill starts because the action's `verification.localVerification` setting is `run` is the repository's schedule.**
- **`addressing-feedback`**: answering a review's feedback on a pull request, a self-review's included
- **`fixing-ci`**: fixing a pull request's failing checks
- **A skill reads the action's resolved value with `yarn workspace @tooling/agents local-verifying start-policy <action>`, and each value decides whether the skill verifies on its own initiative:**
- **Invoking a skill is never itself the request.**
- **Nothing turns on who invoked a skill or how the session reached it.**
- **Every skill that starts a verification for either action decides in this order:**
- **A request not to verify skips it, whatever the setting**: the developer's own words ("don't verify", "skip verification" or the like), or `pr-self-reviewing`'s `--no-verify`.
- **A request to verify verifies, whatever the setting**: the developer's own words naming verification, or `pr-self-reviewing`'s `--verify`.
- **Otherwise the action's `verification.localVerification` setting decides**, by the table above.
- **A request that carries both is put to the developer once.**
- **`pr-self-reviewing`'s `--no-verify` is a skill flag that skips the skill's own verification step and touches no git hook.**
- **Running the `local-verifying` skill that a denying hook names is the machine owner's request.**
- **Under `warn`, the default, no checker runs on the strength of the gate's warning.**

## A Requested Run Happens Once, After the Work Is Done
- **A run that is asked for happens the fewest times the work allows.**
- **Once, at the end**: checks run when every change they judge is written.
- **Never inside parallel subagents**: a subagent writes, converts or researches, and runs no checker.
- **`local-verifier`**: runs the local-verifying skill's loop for the session that dispatched it, alone, once every writing agent has reported, and applies only the mechanical fixes.
- **`test-failure-triage`**: may run the one failing spec file it was handed, alone, and its `test-triage-commands` hook refuses every other run.
- **The `test-writer` agent runs nothing.**
- **Never re-run to see whether one fix worked**: fix everything a run reported, then run again once, scoped to what the fixes invalidated.
- **Never for prose**: a change confined to comments, JSDoc blocks or documentation pages runs no typecheck, suite or type-aware lint.
- **A request, a skill that authorizes checks, an action's `run` setting, or a plan that delegates work settles _whether_ the checks run, never _when_.**

## What Runs Without Being Asked
- **Read `git status` and `git diff` again after the commit hook runs, before showing a diff or saying anything is left to commit.**

## What May Be Run
- **Run Prettier scoped to the files that were changed.**
- **Never use `yarn format` as a substitute.**

## A Missing Install Is Repaired, Never Routed Around
- **A check that cannot start because the checkout has no install is never skipped, and a hand check never stands in for it.**
- **Stop** where the check failed to start.
- **Install** in the checkout the check runs in, never another: `yarn install`, with a Bash `timeout` of `600000`.
- **Resume** with the check that stopped and carry on from there.
- **Report a check as not run** only when it fails a second time after the install.
- **The install needs no request.**
- **A runner outside yarn, such as `go`, `uv` or `docker`, is reported as unavailable.**

## A Request Settles Whether, Not Which
- **Being asked to lint does not mean reaching for `yarn lint` or any other full-scope script.**
- **Reach for the narrow lint paths in the order the table below lists them.**
- **After an edit under `tooling/eslint/src`, lint through `yarn workspace <w> eslint:changed`, never `mcp__eslint__lint-files`, until the lint server restarts.**
- **Append `# full-lint-ok` only when the whole-workspace run is what was asked for**, since it downgrades that denial to a human approval prompt.
- **On a branch that moved a root lint input, run the full root scope as `yarn eslint:root:cached --quiet`, never uncached, and a workspace's full lint keeps its denial.**

## How Far a Run Reaches Past the Narrow Set
- **A requested run covers the narrow set without asking, whatever its count.**
- **A workspace on the plan only through the dependency graph gets its `related` check, run without asking, whatever the count.**
- **Where a `related` check would fall back to the whole suite (a deleted source or a missing emitted file), the session leaves that workspace to CI and names it in its report with why it was left.**
- **A suite that only a repository-wide change reaches is left to CI, whatever the count, and the session names it in its report.**
- **A warranted run reaching more than three workspaces never starts past the narrow set on the session's own authority, whatever the size of the task or the urgency.**
- **A developer's request that named the breadth runs that breadth under either value of the setting below**: `local-verifying all`, or named workspaces or suites.
- **The check config's `verification.fanOut` setting decides what happens to a warranted fan-out.**
- **A skill reads the resolved value with `yarn workspace @tooling/agents local-verifying fan-out-policy`, which prints `ask` or `narrow`, as it reads `start-policy`:**
- **No value runs a warranted fan-out unasked.**
- **Under `narrow`, the report names each workspace left to CI and the edit that put it on the plan, and the pass is never recorded or reported as covering more than ran.**
- **The setting decides only what happens to a warranted fan-out.**
- **Under `ask`, an ask for a fan-out names three things:**
- **The workspaces**: every one the run would cover
- **The edit that widened it**: a root input widens to every workspace, and a change to a shared library's public surface widens to its importers
- **The narrow set**: the workspaces that hold the changed files
- **Invoking `local-verifying`, or an action's `run` setting, authorizes checks, never their breadth.**
- **Where `local-verifying next` lists a warranted fan-out past three workspaces, that list is never batched into a `run`.**
- **Outside `local-verifying`, a batch of the repository-wide validators the session chose to run is a fan-out too.**

## Knowing a Run Passed Means Knowing Which Checker Ran
- **A round of typecheck and the suites is never a lint verdict.**

### The api Suite Is the Same Gap, Turned Around
- **A verification round covering the api runs `typecheck` beside the suites.**
- **A passing api suite is never reported as evidence that the types hold.**

### Which Checkout, as Well as Which Checker
- **A question about whether the work passes asks about this checkout, and the answer names the workspaces and validators that produced it beside the ones that were not run.**
- **CI is a separate question, opened only when the request says CI.**

### A Warning Is Judged by Line Number, Not From Memory
- **Establish which is which by reading the reported line numbers against the range the change added, never by asserting from memory that a report predates the change.**

## A Failed Check Is Never a Reason to Skip the Checks
- **It is never a way around a check.**
- **Three uses of `CHECKS=off` are admitted, and no other.**
- **A bulk-sweep skill's own commit step**: during a large mechanical refactor or documentation sweep, the commit step of `refactoring-at-scale`, or of `refining-documentation` and the skills it runs (`normalizing-comments`, `wrapping-strings`, `rewriting-jsdoc`, `rewriting-prose`), where the sweep engine verifies the result another way
- **A developer who names it**: the developer asks for `CHECKS=off` on one operation
- **The `integration-batch` skill's own commits, pushes and rebases**: the `git commit`, `git push` and `git rebase` calls that the steps of `.claude/skills/integration-batch/SKILL.md` run in the session that coordinates the batch, and the rebase onto the integration branch and its push that a member's session runs under that skill's member instruction (`.claude/skills/integration-batch/references/member-instruction.md`), where CI on the integration pull request is the batch's check
- **The third use reaches nothing else a member session does.**
- **A commit made under the third use is preceded by `yarn exec prettier-write <the files it changed>`**, because `CHECKS=off` also turns off the commit hook's formatter.
- **The marker is for those three uses alone.**
- **Git's `--no-verify` is held to the same principle**: it is never the answer to a check that failed.

## A Local Verification That Breaks Does Not Hold the Push
- **This section covers the verification's own process breaking, never a finding a check reports.**
- **Where a session verifies before a push it was about to make, and that process breaks so that the verification cannot run fully, the session still pushes.**

## This Does Not Lower the Bar
- **Code written without a checker run still satisfies the type checker, the ESLint configuration in `eslint.config.mjs`, the Prettier configuration in `.prettierrc.yaml`, and the existing tests.**
- **Reason about correctness while writing rather than deferring it to a command that will not run.**
- **Adding an ESLint rule, removing one, disabling one, or changing its severity, in the shared configuration or in a workspace's own, is presented with its evidence and confirmed before it reaches a commit.**
- **A working-tree experiment made to diagnose a finding needs no permission, and related proposals go in one ask.**

## Satisfying the Bar Is a Procedure
- **Resolved by a tool**: every rule `docs/wiki/practices/write-scope.md` leaves to the fixer is left to the schedule above.
- **Decidable from the text, by hand**: every rule `docs/wiki/practices/write-scope.md` says to satisfy while writing, with naming and a comment's or a JSDoc block's opening and content, is satisfied as the characters are written.
- **Decidable from one declaration**: a wrong argument shape, a missing member or an unhandled union member is settled by reading the declaration with the LSP tool before writing the call, which is the only way to satisfy `docs/wiki/practices/code-quality/typescript/exhaustiveness.md` without a compiler run:
- **Decidable only by running the checker**: cross-module inference, `@typescript-eslint/no-unnecessary-condition` and `reportUnusedDisableDirectives` are never reasoned about.
- **Leave what is decidable only by running the checker to the narrow paths above, and state plainly that it was not checked.**

Full rule: .rule-library/workflow/verification-commands.md

rule-card workflow/worktree-isolation cea2437b2d3e
# Stay in Your Own Checkout

Work only within the directory the session started in.

- **If this checkout is a git worktree or a secondary clone, never `cd` into, and never read or edit files in, the main checkout or any sibling worktree.**
- **Configuration is subject to the same rule: a hook or settings entry never points at another checkout's copy of a script.**

## What the Hook Denies and Passes
- **A session starts another session in a different checkout through _Starting a Session in Another Checkout_ in `.claude/skills/sessions-starting-background/SKILL.md`, and never hands the developer the launch command.**
- **The hook's denial of a call that launches a Claude Code session names that procedure.**
- **A local file is written from a session in the main checkout.**
- **Where a session creates a worktree for another branch is `docs/wiki/practices/workflow/checkout-selection.md`'s**, because it depends on how the session holds its checkout.

### The Search Pattern the Hook Passes
- **The pattern is the value of `-e` or `--regexp` wherever the word right before that flag cannot take it as its own value**: no word there, a word that is not a flag, a cluster of short flags that take no value, or a long flag written `--name=value`.
- **Otherwise the pattern is the first operand where every word before it, and every flag after it up to `--`, is a cluster of short flags that take no value**, such as `-n` or `-il`.
- **Which letters take no value depends on the program**: `-r` and `-E` take none in `grep` and `git grep`, and take a value in `rg`.
- **Nothing in a search is exempt where any of its words can expand into further arguments**: a variable or command substitution outside single quotes, an unquoted brace, or an unquoted glob in a word that does not begin with a literal character.
- **The hook judges every other operand as a path**, as well as a pattern written after a redirect, inside a command substitution or in a search carrying `-f`, `--file` or `--files`.

## Committed Scripts That Run Git in Another Checkout
- **`yarn workspace @tooling/agents pr-managing:state` reads the worktree that holds each pull request's branch**: the paths it has uncommitted and how far its branch has diverged from origin's.
- **`yarn workspace @tooling/agents pr-managing:sync-worktree` resets the worktree that holds a branch to origin's head with `git reset --keep`**, only where that worktree is clean, holds no unpushed commit and has no session writing to the branch.
- **A session runs these scripts, and never runs git in another checkout itself.**
- **The hook passes the scripts' command lines**, since they name no path in another checkout.

## A Worktree Resolves Modules From Itself Alone
- **A failure naming `resolved-outside-this-worktree` is a missing or stale install in the worktree, never a defect in the code.**
- **Install the worktree on such a failure, which also brings the fence's stand-ins up to date.**
- **Never delete, edit or route around the fence.**

## Work in Another Checkout Is Not Delegated
- **`EnterWorktree` moves the session that calls it, and a subagent cannot use it.**
- **Where the work runs inside another checkout (a cherry-pick, a commit, a push, a pull request raised from a branch this session is not on), the session enters the worktree itself and leaves with `ExitWorktree`.**
- **The discovery that precedes such work still delegates, and the part that has to run inside the checkout does not.**
- **Writing work inside the session's own worktree delegates as it does anywhere else; what never delegates is reaching a checkout the session is not in.**

### A Pull Request's Branch Has a Writer of Its Own
- **A pull request's branch is changed for an orchestrating session by the `pr-writer` agent, from a throwaway worktree Claude Code isolates it in.**
- **A writer starts from the remote head**: `origin/<branch>` as its own fetch left it, never a local branch or the working tree of another checkout.
- **A writer is never sent into another checkout**, the worktree that holds the pull request's branch included.

## A Session Never Switches Checkouts While a Subagent Runs
- **Never call `EnterWorktree` or `ExitWorktree` while a subagent the session launched is still running.**
- **Wait for the last running subagent to report before the switch.**
- **Launch an agent that must start inside a worktree before the other agents start or after the last of them has reported.**
- **Where a switch has stranded running agents, return to the checkout they were launched from and continue each one with `SendMessage`, never a fresh launch.**

Full rule: .rule-library/workflow/worktree-isolation.md
