<!-- Rule-sync: e3e559e9a536 -->

# Tool Selection

<!-- illustrative-paths: packages/scoring -->

This page sets which tool a session reaches for to read, edit, search and find files, and to work
with GitHub and with packages, and argues why the dedicated tool beats its shell equivalent.

## Content

What makes the dedicated tools (Claude Code's own `Read`, `Edit` and `Write`) the right default
rather than a preference is that most of the repository's per-edit guardrails are wired to them
alone. `.claude/settings.json` registers its per-edit hooks on `Edit|Write|MultiEdit`, and only a
few of them, such as the guards on generated trees and on other checkouts, also match `Bash`;
[Hooks](../../reference/ai/settings/hooks/index.md) lists every hook with its matcher. A shell write
therefore reaches the disk having passed most of them, and nothing reports the omission, because
from those hooks' side the write never happened. A read works the same way: the recorder that
releases a held rule matches `Read|Edit|Write|MultiEdit`, so a rule read with `cat` leaves the hold
exactly where it was and the next write is denied for a rule the session has in fact read.

Two further reasons hold, and neither is the main one. The tools keep file state tracked, which is
what lets an edit fail loudly instead of silently writing to a stale copy; and outside a mode that
preapproves commands they raise no permission prompt. The second is the weaker of the two, and
weakest in the mode most likely to suggest the shell: where commands are preapproved, the prompt it
promises to avoid would never have appeared, so a session in that mode reads the rule as a
convenience it is not paying for.

The shell equivalents are not merely slower: they are a different contract. `sed -i` reports success
whether or not it matched anything, so a rewrite that silently did nothing looks identical to one
that worked.

### Harness Advice Does Not Widen the Table

A session's context is not assembled only from this repository. A permission mode can advise reading
with `cat` and editing with `sed`, heredocs or output redirection, and that advice arrives with no
path attached and no author to argue with. It does not widen this table, and the reason is narrower
than precedence: the hook matchers are what cover an edit, and the table is what steers a session to
the tools they cover, so following the advice for a one-off edit trades the guardrails above for
nothing but keystrokes.

The written-script route stays the one sanctioned way around them, for the case it was written for —
a bulk mechanical rewrite, run once, read back through `git diff --stat`. The commit hook still
checks whatever lands, and the write gate does not see it, which is the cost the exception was
granted knowing. What the advice would do is make that exception the default for the edits where the
guardrails matter most, which is the opposite of the trade.

This states what this table reaches rather than how guidance ranks in general. A rule governs one
construct, per [Rule Granularity](../ai/rule-granularity.md), and shell-versus-dedicated tool use is
this page's; a ranking would belong to [Rule Precedence](./rule-precedence.md), which carries no
tier for harness text and is where that question goes if it is taken up.

### What Belongs Here

This page sets:

- which tool applies to each file operation
- when a repetitive edit is one written script
- how a large document is written with the dedicated tools
- the narrow case where shell text utilities are still correct
- that the table holds whatever a harness advises
- that a packaged skill outranks a hand-written sequence
- that GitHub reads go through the API, feedback writes through the recorded route and other writes
  through GitHub's Model Context Protocol (MCP) server with a fallback to the API
- that package work goes through yarn
- that each shell command takes a call of its own

### What Does Not

How to search effectively, and what to search for, is the subject of [Discovery](../discovery.md)
rather than of tool choice.

## The Tool for Each File Operation

Each file operation names the tools to use, and the commands in the last column are never used for
it:

| To do this           | Use                                                                                     | Never                                      |
| -------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| Read a file          | `Read`                                                                                  | `cat`, `head`, `tail`, `sed -n`            |
| Modify a file        | `Edit` / `Write`                                                                        | `sed -i`, `perl -pi`, output redirection   |
| Repeat an edit       | One written script                                                                      | An `Edit` per uniform site, or a one-liner |
| Search file contents | `rg` (ripgrep)                                                                          | `grep`, `egrep`, `fgrep`                   |
| Find files by name   | `git ls-files`, `find`                                                                  | Not applicable                             |
| Run in a directory   | `yarn workspace <name> <script>`, `yarn workspace <name> exec <binary>`, `git -C <dir>` | `cd <dir>`, alone or in a chain            |

This build has no Grep or Glob tool, so the table's search rows run through Bash. `git grep` is
deliberately exempt, and the `prefer-native-tools` hook, which steers a session's shell reads,
searches and edits toward the table's tools, leaves it alone: it is gitignore-aware and fast. `fd`
is not installed on this machine, so `find` is correct for locating files by name. Do not translate
a `find` invocation into `fd` on the assumption it exists.

An answer can live in `node_modules/` or `dist/`, where a default search reports nothing with full
confidence. `rg` honors `.gitignore` and skips hidden files, so it takes `-uuu` to reach those
trees, while `git grep` searches tracked files only, hidden ones included.
[The Tool Selection rule](../../../../.rule-library/workflow/tool-selection.md) states the
requirement.

### A Repetitive Edit Is One Script

An edit repeated across many sites or files is one script, written to a file, run once, and read
back through `git diff --stat`. [Subagent Dispatch](./subagent-dispatch.md) prescribes it under _A
Repoint Is One Command or One Scripted Rewrite_, and the reason is the same one that makes the
dedicated tools the default: the script's result is checked. Twenty `Edit` calls pay the write gate
twenty times and spread one decision across twenty turns, where one script states the decision once
and the diff shows every site it reached, including the one it should not have.

The table's ban is on a different thing. `sed -i`, `perl -pi`, output redirection and an interpreter
one-liner are ad hoc commands standing in for `Read` or `Edit` on one file, and nothing reads their
result back: `sed -i` reports success whether or not it matched, so the edit is trusted rather than
seen. What separates the two cases is the read-back, never the runtime. A written script whose
effect is read through the diff is a deliberate tool; the same substitution typed as a one-liner
against one file is the shell equivalent the table rules out.

```text
Correct: one script over the files `git grep -l` lists, and the diff as its result.
  Write  $CLAUDE_JOB_DIR/tmp/repoint-awareness.mjs
  Bash   node $CLAUDE_JOB_DIR/tmp/repoint-awareness.mjs
  Bash   git diff --stat

Disallowed: a one-liner standing in for an Edit on one file, its result never read.
  Bash   sed -i '' 's/composition.md/boolean-props.md/' docs/wiki/practices/code-quality/react/index.md
```

### `rg` Is Supplied by the Harness, Not the Machine

`rg` is no more a system install than `fd` is, but its absence matters in a different place. Claude
Code supplies it: the session shell defines an `rg` function that re-execs the Claude binary under
`argv[0]` `rg`, so no ripgrep binary appears on `PATH` at all. Inside a session the file-operation
table holds exactly as written, which is why the `prefer-native-tools` hook can steer every search
to `rg` without hesitation.

Outside a session the `rg` entry holds nowhere. A committed script, a CI step or a git hook that
shells out to `rg` finds nothing to run, and there is no fallback to reach for: GitHub's
`ubuntu-latest` image ships no ripgrep of its own. Anything that executes outside a session uses
`git grep`, which is a real binary everywhere this repository runs.

```bash
# scripts/list-forward-refs.sh, invented for the example.
# Disallowed: outside a session no `rg` exists, so the script has nothing to run.
rg -l 'forward-ref:' docs/wiki/
# Correct: `git grep` is a real binary on every machine and runner this repository uses.
git grep -l 'forward-ref:' -- docs/wiki/
```

That `rg` runs inside a session and `fd` runs nowhere is asserted rather than trusted: the tests in
`tooling/agents/tests/guards/hooks/prefer-native-tools/hook.test.mts` run `rg` the way the session
shell does wherever a Claude binary is present, fail when a command the hook's advice names is
missing, and fail when `fd` appears, so each surfaces in `yarn workspace @tooling/agents test:cov`
instead of as dead advice mid-session.

## Reading Economically

Read before editing, and read in parallel when reading several files. For a large file, read
targeted ranges with `offset`/`limit` rather than pulling the whole file into context and re-reading
it across turns.

Do not re-read a file to verify an edit. The edit tools fail loudly on a mismatch, so a successful
edit is already proof; the re-read costs context and proves nothing.

```text
Disallowed: a re-read that can only confirm what the edit's own result already reported.
  Edit  plans/session-export.md   (succeeds)
  Read  plans/session-export.md

Correct: the successful edit is the confirmation, and the next call moves on.
  Edit  plans/session-export.md   (succeeds)
  Edit  plans/session-import.md
```

## A Large Document Is Written in Pieces

A document past about 200 lines is never written with one `Write` call. A skeleton lands first (the
frontmatter, the title, every heading and the first section), and each remaining section follows as
an `Edit` of its own, in reading order. A rewrite of an existing document takes the same shape: one
`Edit` per section that changes, never a `Write` that replaces the file.

The reason is when a tool call exists. A `Write` call is issued only once every line of its content
has been generated, and a long plan takes minutes to generate. For all of those minutes nothing is
on disk, and the generation is exposed to everything that can happen in a turn: a message the
developer sends mid-turn discards it, a background task's notification discards it, and a write gate
that holds the finished call, or a mistake anywhere inside it, sends the whole document back to be
generated again. The developer watching meanwhile sees a session that has written nothing while it
appears to be working.

Written in pieces, the same document is on disk after the first call. A hold or an interruption then
costs one section, and the developer reads the sections already written while the rest arrive.

```text
Correct: the skeleton lands first, and each section follows as a call of its own.
  Write  plans/session-export.md   (frontmatter, title, every heading, the first section)
  Edit   plans/session-export.md   (the second section, under its heading)
  Edit   plans/session-export.md   (the third section, under its heading)

Disallowed: one call carrying the whole document, which exists nowhere until its last line is
generated.
  Write  plans/session-export.md   (1,100 lines)
```

[Subagent Dispatch](./subagent-dispatch.md) already has a dispatched agent write each file as soon
as it is decided, because a file on disk is the only progress anyone outside the agent can see. This
section carries the same reasoning down to the sections of one file, and to every session rather
than only a dispatched one.

## Shell Text Utilities Only Filter Another Command's Output

Shell text utilities are correct for filtering the output of another command, as in
`yarn test | tail -20` and `git log --oneline | head -5`. They are never correct for reading,
searching or editing a file on disk. A written script that makes a repetitive edit is not a text
utility, and [A Repetitive Edit Is One Script](#a-repetitive-edit-is-one-script) sets when it is
correct.

```bash
# Disallowed: `tail` reads a file on disk, which is the Read tool's job.
tail -20 plans/session-export.md

# Correct: `tail` trims the output of another command, which no dedicated tool does.
git log --oneline | tail -20
```

The trim has a cost the shape hides. A pipe reports the status of its **last** command, so
`yarn test 2>&1 | tail -60` exits with `tail`'s status (zero, always) however many workspaces the
fan-out failed in. A trimmed run is therefore judged from its output and never from its exit code,
and where the status is the thing being checked the command runs without the pipe. `set -o pipefail`
is not the fix for a trimmed run: it would have to be chained ahead of the command, and
[One Command Per Call](#one-command-per-call) rules the chain out.

```bash
# Disallowed: the status read is `tail`'s, which is zero however many workspaces failed.
yarn test 2>&1 | tail -60

# Correct: the status read is the suite's own, because nothing follows it in a pipe.
yarn test
```

## A Packaged Skill Outranks a Hand-Rolled Sequence

Before assembling a sequence of `git`, `gh` or node calls, check `.claude/skills/` for a skill that
already covers the task. The reason is the one behind the file-operation table, a level up: the
dedicated tool exists because the shell equivalent has a failure mode, and a skill exists because
the sequence it replaces has one.

What a skill holds that a freshly written sequence cannot is the correction. Every step in it was
either right the first time or became right after something went wrong: the base branch a diff is
taken against, the thread a reply belongs on, the check that runs before the push. Writing the
sequence again from the tools up reproduces the first attempt, because nothing in the tools records
what the second attempt learned.

Naming the skill matters as much as using it. A reply that hands over the commands answers the
question and teaches the long way round, and those commands are wrong the next time the skill
changes while its name is still right.

```text
Disallowed: the reply hands over the steps, which go stale the next time the skill changes.
  "Read the base branch off the pull request, diff the branch against it, then check each file."

Correct: the reply names the skill, which stays right whatever its steps become.
  "The branch-review skill covers this: it reads the pull request's base and diffs against it."
```

## A Session's GitHub Reads Go Through the API, and Its Feedback Writes Through the Recorded Route

`.mcp.json` declares GitHub's own MCP server for every contributor, and its tools carry the
`mcp__github__` prefix. The declaration also sends an `X-MCP-Exclude-Tools` header that removes the
tools that write feedback, so the server never offers them. The session routes each GitHub action by
what it does:

| The action                                                                                                              | The route                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A read of any kind: pull requests, issues, reviews, review comments, checks, repository contents and the signed-in user | The API: a schema-validated read where one exists, and `gh api` otherwise                                                                                                 |
| A feedback write: a review, a review comment, a reply, a conversation comment, an edit, a delete or a hide              | The recorded route: `pr-submitting-review` for a review a skill posts and for the repair of a duplicate, and `pr-feedback` for the rest, a review's body rewrite included |
| A thread resolve or unresolve, the delete of a pending comment, or the discard of a pending review                      | A `gh api graphql` mutation that the `review-write-gate` hook classes as maintenance                                                                                      |
| Any other write: an issue, a pull request created or updated, a merge                                                   | The MCP server, when a tool exists and works, and the API after a failure, per the fallback section                                                                       |

A denial by the user's permission settings or by a hook is a decision, not a failed route, and the
session never routes around it with `gh`.

### Why a Read Goes Through the API

A read that a decision rests on has to return everything the question asks about, and the server's
read tools do not promise that. The default page truncates silently with nothing reporting the
total, a pull request read has no field selection and so returns the whole object, and a thread's
comments carry neither an id nor a pending state. A session that decides from such a read decides
from a truncated one, and nothing in the result says so. The API returns the fields a query names,
follows every page, and, read through a schema, fails when the response shape changes instead of
reading as an empty result. That last guarantee is the one a typed tool was chosen for, which is why
a committed read parses its response and why the API, and not the server, is the route for a read
wherever a schema-validated read or `gh api` serves it.

The server's read tools stay loaded, and a skill, agent or rule that names one reads through it.

```text
Correct: the read goes through the API and follows every page.
  gh api --paginate repos/{owner}/{repo}/pulls/123/reviews

Disallowed: the same read through an MCP tool, whose default page truncates with nothing reporting
the total.
  mcp__github__pull_request_read    method: get_reviews    pullNumber: 123
```

### Why a Feedback Write Goes Through the Recorded Route Only

The recorded route writes each feedback write to the pull request's review ledger before the call
and its outcome after it, which is what lets the review-write gate tell a write the pipeline posted
from any other and refuse a second copy of one already posted. An MCP feedback tool is a second
route that records nothing, so a session that used it would leave the ledger describing a pull
request that no longer matches GitHub. Excluding the tools at the server leaves one route to choose
from rather than two, and the tool list a session carries is smaller by every tool that
[the Tool Selection rule](../../../../.rule-library/workflow/tool-selection.md) names as excluded.
One write leaves the recorded route: a review the developer asks for by name, outside a review
invocation, goes through `gh`, per
[Outward Actions](./agent-behavior.md#a-review-the-developer-asks-for-directly). The ledger reads it
afterwards as it reads any review posted by hand.

The recorded route's skills have no subcommand for a thread resolve, a thread unresolve, the delete
of a pending comment or the discard of a pending review. Each is a `gh api graphql` mutation, and
the review-write gate classes all four as maintenance, so they stay inside the gate rather than
outside it.

The recorded route covers pull requests only, and the header also excludes the server's two
issue-comment tools, so
[the Tool Selection rule](../../../../.rule-library/workflow/tool-selection.md) sends a comment on
an issue that is not a pull request through `gh api`.

### A Committed Script Owns Its `gh` Calls

[The Tool Selection rule](../../../../.rule-library/workflow/tool-selection.md) sets how a committed
script that reads GitHub (CI status, job logs, check-run annotations, a compare, pending review
comments) makes and parses its calls. A script cannot call an MCP tool, so the server is not an
option for it, and a schema restores the guarantee the typed tool would have given: a changed
response shape fails the parse instead of reading as an empty result. The rule also keeps the
session off the calls a script wraps, which holds the permission surface at one command per script
rather than one per query.

### Where the Server Does Not Reach, `gh` Still Does

The server's reach is bounded by the toolsets it enables. The rows below are examples of the work
that [the Tool Selection rule](../../../../.rule-library/workflow/tool-selection.md) sends past the
server, and they are not a complete list of it. These things this repository does are outside the
enabled toolsets that the rule names:

| The work                                               | Still `gh`                                                |
| ------------------------------------------------------ | --------------------------------------------------------- |
| Project boards: iteration, status, points, size fields | The `projects` toolset is off by default                  |
| Actions runs and job logs                              | The `actions` toolset is off by default                   |
| Listing milestones, to find a milestone's number       | No tool lists them, and `issue_write` takes only a number |
| Pending review comments                                | REST cannot see them, so a GraphQL query reads them       |
| Comparing two commits                                  | No tool returns a compare                                 |
| Waiting for a run to finish                            | No tool polls a run, so the wait is an API call           |
| Authentication, and anything about the local checkout  | `gh auth`, and git itself, are not the server's           |

Milestones are the one row that splits a single task between the two. Every issue carries a
milestone, per [Work Attribution](./work-attribution.md), and the server's `issue_write` sets one
only by its number, while no tool in the enabled toolsets lists the numbers. The lookup goes through
`gh` and the write stays with the server, so the part that can be typed still is:

```bash
gh api --paginate 'repos/{owner}/{repo}/milestones?state=open&per_page=100' \
  --jq '.[] | "\(.number)\t\(.title)"'
```

That split is a fact about today's configuration rather than a principle.
[The GitHub MCP Server](../../reference/ai/mcp-servers/github.md) holds the current toolsets, and
[the Tool Selection rule](../../../../.rule-library/workflow/tool-selection.md) says what happens to
a capability that moves into the server.

### A Deferred Tool Is Loaded Before It Is Called

A session does not always carry a tool's schema. Claude Code can list a tool by name and hold its
schema back, and such a deferred tool fails when it is called until `ToolSearch` has loaded it. The
server's tools sit in that state in many sessions, so the first `mcp__github__` call of a task is
preceded by one `ToolSearch` call with a `select:` query naming every tool the task needs that the
session lists without its schema. A tool whose schema is already present is called directly, so a
session that holds the schemas makes no pointless `ToolSearch` call. Opening a pull request with its
issue needs two of them: `mcp__github__create_pull_request` and `mcp__github__issue_write`.

```text
Correct: the tools are loaded first, and the pull request is created through them.
  ToolSearch   query: select:mcp__github__create_pull_request,mcp__github__issue_write
  mcp__github__create_pull_request   title: ...

Disallowed: the tool was listed and never loaded, and its absence is reported as a missing server.
  "The pull request tool was not available in this session, so the branch is pushed with no pull request."
```

A deferred tool is not an unavailable server, and confusing the two sends the work to the wrong fix.
The server is unavailable, whether unconfigured or not connected, only when no `mcp__github__` tool
appears in the tool list or the deferred list, and
[A Failed MCP Call Falls Back to the API, Announced](#a-failed-mcp-call-falls-back-to-the-api-announced)
governs that case. A tool that is listed and unloaded needs one `ToolSearch` call, so reporting it
as missing sends the developer to set up a token that is already set. The rule binds the session
running a built-in skill that posts to a pull request, such as `/code-review --comment`, which did
not load the tools itself in the run that surfaced this rule, so the session running it has to.

### A Failed MCP Call Falls Back to the API, Announced

The server is declared for everyone but authenticates with a token each contributor supplies, so it
can be present and not connected, and a call can fail for other reasons as well. Once the MCP route
has failed or is blocked, the session finishes the work through the API directly. The cases are:

- **Any failed or blocked route qualifies**: a refused call, a scope error such as the
  `workflow`-scope 403 or 405 on a merge, a hang or timeout, a disconnected or unconfigured server,
  or an error the session cannot clear.
- **A call never tried through MCP does not qualify**, where a tool exists for it, and neither does
  a deferred tool that was never loaded.
- **The reply names the failed call** and says it is falling back to the API, in the turn the
  fallback happens. Where the server is unconfigured, the reply also names the one-line fix, once
  per session.
- **The fallback never asks.** The session does not stop, does not ask whether it may use `gh`, and
  does not narrow the work.
- **Every other safeguard still binds**: a merge is pinned to the head SHA, feedback is re-read
  first, CI is the gate, a pull request held for the developer's yes stays held, and the
  `checkout-selection` hook still blocks an API write to `main`.

```text
Correct: the MCP merge failed, so the reply names the failure and the session carries on.
  "mcp__github__merge_pull_request returned 405 (workflow scope missing). Falling back to the API
   directly: gh api -X PUT repos/<owner>/<repo>/pulls/<n>/merge -f merge_method=squash -f sha=<head>."

Disallowed: the MCP call failed, and the work stops or waits for an answer.
  "The MCP server is not connected, so I have not started the review. May I use `gh api` instead?"
```

Stopping on a failure would cost more than it protects. A merge blocked by a missing `workflow`
scope, or a read the server has no tool for, would stall a loop that the API completes in one call.
The announcement still gives the developer the nudge that the setup is unfinished, because the reply
names the failed call and the one-line fix, and it leaves out the stall. A fallback that asks is the
same stall with an extra turn, so the session never asks.

A denial is a different event from a failure. A permission setting or a hook that refuses a call has
made a decision, and routing around it with `gh` would defeat the control the user or the repository
set, so a denial never triggers the fallback.

## Yarn Is the Package Manager, Never npm or npx

Every install, every script and every binary invocation goes through yarn. `npm`, `npm install`,
`npm exec` and `npx` are never correct in this repository.

Yarn is not a preference between equivalent tools. The repository is a Yarn workspaces monorepo with
a `catalog:` single-version policy in `.yarnrc.yml` and a `yarn.lock`
([Single Version Policy](../monorepo/dependencies/single-version-policy.md)), and an npm invocation
resolves against none of it: it writes a competing `package-lock.json`, installs versions the
catalog never sanctioned, and hoists differently from every other checkout, so the failure it
produces is one nobody else can reproduce.

Each package-manager job has one yarn form:

| To do this                          | Use                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| Install everything                  | `yarn install`, from the repository root                                              |
| Add a dependency one workspace uses | `yarn workspace <name> add <package>`                                                 |
| Add a dependency workspaces share   | A `catalog:` entry in `.yarnrc.yml`, `catalog:` in each manifest, then `yarn install` |
| Run a workspace script              | `yarn workspace <name> <script>`                                                      |
| Run a binary from a dependency      | `yarn exec <binary>`, or `yarn workspace <name> …`                                    |

```bash
# Correct: the install and the binary both resolve through the lockfile and the catalog.
yarn install
yarn exec prettier-write docs/wiki/practices/workflow/secrets.md

# Disallowed: resolves outside the lockfile and the catalog, and may fetch a second copy.
npm install
npx prettier --write docs/wiki/practices/workflow/secrets.md
```

### `yarn exec`, Never Bare `yarn <binary>`

Bare `yarn <binary>` is the form most people reach for, and it is ambiguous by construction: yarn
resolves a **script** of that name first and only falls through to the binary when no script
matches. So the same command means different things depending on which manifest is nearest, and it
changes meaning the day someone adds a script whose name collides with a tool.

The root manifest already collides. It declares `"prettier": "prettier-all"`, a runner that checks
every file under the directory it runs from and reads only its own flags, so
`yarn prettier --write <path>` runs `prettier-all --write <path>`: the `--write` turns the check
into a rewrite, the intended path is ignored, and the command reformats the entire repository, files
belonging to other concurrent work included. Nothing fails when it happens, which is precisely why
it goes unnoticed.

`yarn exec` skips script resolution entirely and runs the binary, so the command means the same
thing from any directory and cannot be captured by a future script name.

```bash
# Disallowed: the root `prettier` script captures the command, and every file is rewritten.
yarn prettier --write docs/wiki/practices/workflow/secrets.md

# Correct: `yarn exec` skips the script, and the binary formats the one path it was given.
yarn exec prettier-write docs/wiki/practices/workflow/secrets.md
```

`npx` is the one with a legitimate-looking use: running a tool that is not a dependency. `yarn dlx`
is the deliberate equivalent, and it is reached for only when there is genuinely nothing to add to a
workspace.

## The `prefer-native-tools` Hook

The `prefer-native-tools` hook backs this page in agent sessions, and its reach is wider than the
file-operation table: interpreter one-liners used as shell utilities (`python3 -c`, `node -e`,
`perl -e`, `ruby -e`, `tsx -e` and `ts-node -e`, bare or wrapped in `npx`/`yarn exec`) are steered
the same way, because each is a `sed -i` wearing a runtime.

The hook intervenes in two strengths, split by what an intervention can still protect. A warning
from a PreToolUse hook, one Claude Code runs before each tool call, is delivered alongside a command
that has already run, so it can steer the next reach and repair nothing about this one. For a read
or a search that is enough: the worst outcome is a slower tool, so those shapes (and the one-liners)
run, with the advice injected as context. An in-place edit, and the script-shadowed `yarn prettier`
or any `yarn prettier:*` script given an argument, are the opposite case. `sed -i` reports success
whether or not it matched anything, and every one of those scripts ignores the path it is handed, so
a `--write` form rewrites the whole tree under the directory it runs from. The damage lands before
any advice is read, so both deny, whatever mode the session runs in.

A `cd` to any directory but the checkout root is the third always-denied shape, for a reach that is
not into a file at all. The Bash tool's working directory persists across calls, and a subagent
starts in whatever directory the session is in, so one `cd packages/scoring` before an experiment
moves every later command and every agent dispatched afterwards below the root, where a hook that
judges the checkout from the working directory refuses legitimate work. Nothing in this repository
needs the move: a workspace script is `yarn workspace <name> <script>`, a dependency's binary is
`yarn workspace <name> exec <binary>`, and git takes `-C <dir>`. A `cd` back to the root, bare or as
`cd "$(git rev-parse --show-toplevel)"`, is how a drifted directory is repaired, so it passes.

`PREFER_NATIVE_TOOLS_MODE=deny` selects the strict posture, blocking the advisory shapes and naming
the replacement in each denial. There the escape hatch is a trailing `# native-tool-exempt`, which
downgrades a block to a human approval rather than bypassing it. The design is the same as
`# full-lint-ok` on the `prefer-narrow-lint` hook, so an exemption is always a decision someone
made. In the default advisory mode the token is inert: the command runs either way, and honoring it
would only add a prompt. Every hook's switch, with its default and values, is
[Hook Overrides](../../reference/ai/settings/hooks/overrides.md).

The advisory default does not soften the page. The file-operation requirements still bind, and code
and sessions follow them whether or not anything blocks. The advisory mode sets only the price of a
lapse: an injected correction instead of a denied call and a re-issued turn.

## One Command Per Call

Each shell command takes a Bash call of its own, and independent calls are issued together in one
message. Chaining independent commands into one call with `;` or `&&` is disallowed, and a pipeline
is not a chain.

A shell chain looks like one action and is not. `git log …; echo …; ls` is three statements, and
every layer that inspects a Bash call takes it apart before deciding anything, so the economy the
chain appears to buy is spent again, with interest, by the machinery underneath it.

The permission engine decides a chain segment by segment. Three statements are matched three times,
so a chain can raise three prompts where the author expected one. What an approval then records is
the fragment rather than the intent: approving `echo "exit=$?"` or `awk '{print $NF}'` leaves a
standing rule for a shell fragment that will never appear on its own again. A permission list
accumulating those is a list nobody can read, and every entry in it is a decision whose context is
gone.

The decision applies to the **whole** call. One flagged statement stops every statement and nothing
runs, the parts that were fine included. The failure mode is not the denial but the diagnosis: a
reader seeing "nothing ran" concludes the separator broke, splits the chain, and re-issues the
surviving parts, which flag again. The `prefer-native-tools`, `prefer-narrow-lint` and
`worktree-isolation` hooks each say so outright when they deny a compound command, because that
misdiagnosis is the natural reading of a call in which nothing ran.

A worktree-isolated session adds a third refusal, whose shapes
[the Tool Selection rule](../../../../.rule-library/workflow/tool-selection.md) names. The refusal
exists because a git command resolved against the wrong checkout corrupts a working tree whose
session nobody is watching. The guard cannot parse intent out of arbitrary shell, so it declines to
try.

A pipeline is exempt, and deliberately so: it is one statement with one exit status, and only its
head is ever inspected. `yarn test | tail -20` was never at risk of a partial run, and splitting it
would change what the command means.

```bash
# Correct: three calls in one message, decided independently and run concurrently.
git log --oneline -3
git status --short
git branch --show-current
```

```bash
# Disallowed: one call the engine splits anyway, where a single flagged segment stops the rest.
echo "=== commits ==="; git log --oneline -3; echo "=== status ==="; git status --short
```

What replaces the chain is not a slower sequence but a faster one. Independent calls issued in a
single message run concurrently, so the batch finishes before the chain would have reached its
second statement.
