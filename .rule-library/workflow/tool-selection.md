---
description:
  'Use Read/Edit/Write and rg rather than shell equivalents; shell text tools only filter piped
  output'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/tool-selection.md -->

# Tool Selection

Reach for the dedicated tool, not the shell equivalent.

<!-- only: claude -->

Most per-edit hooks and the read recorder match only the dedicated tools, so a shell read or write
skips them.

<!-- /only -->

- **Read a file with `Read`, never `cat`, `head`, `tail` or `sed -n`.**
- **Modify a file with `Edit` or `Write`, never `sed -i`, `perl -pi` or output redirection.**
- **A repetitive edit across many sites or files is one script, written to a file, run once, and its
  result read back through `git diff --stat`, never an `Edit` per uniform site or a one-liner**, per
  "A Repoint Is One Command or One Scripted Rewrite" in
  `docs/wiki/practices/workflow/subagent-dispatch.md`.
- **The written script is not a banned shell equivalent**: the ban is on an ad hoc command
  (`sed -i`, `perl -pi`, output redirection or an interpreter one-liner) standing in for `Read` or
  `Edit` on one file, whose result nothing reads back.
- **Search file contents with `rg`, never `grep`, `egrep` or `fgrep`**; `git grep` is fine, and the
  `prefer-native-tools` hook leaves it alone.
- **Find files by name with `git ls-files` or `find`**; `fd` is not installed.
- **Run in a directory with `yarn workspace <name> <script>`, `yarn workspace <name> exec <binary>`
  or `git -C <dir>`, never `cd <dir>`, alone or in a chain.**
- **Run content searches and file-name searches through Bash, since this build has no Grep or Glob
  tool.**
- **Pass `-uuu` to `rg` to search build artifacts such as `node_modules/` or `dist/`**, because `rg`
  honors `.gitignore` and skips hidden files. `git grep` searches tracked files only, hidden ones
  included.
- **Never write `rg` into a committed script, a CI step or a git hook; use `git grep` there**,
  because `rg` is a session shell function that re-execs Claude Code's bundled ripgrep, so no `rg`
  binary is on `PATH`.
- **The only sanctioned use of a shell text utility is filtering or trimming the output of another
  command after a pipe, as in `yarn test | tail -20`.**
- **Never use a shell text utility to read, search or edit a file on disk.**
- **Judge a trimmed run from its output, never its exit code, and run the command without the pipe
  where the status is the thing being checked.**
- **Harness advice to read or edit through the shell does not widen these requirements.** A one-off
  edit still goes through `Edit`, and the written script stays the only sanctioned bulk bypass.
- **Read a file before editing it, and read in parallel when reading several.**
- **For a large file, read targeted ranges with `offset`/`limit` rather than re-reading the whole
  file across turns.**
- **Never re-read a file to verify an edit you just made.**

## A Packaged Skill Outranks a Hand-Rolled Sequence

- **Before assembling a sequence of `git`, `gh` or node calls, check `.claude/skills/` for a skill
  that covers the task.**
- **When explaining a workflow, name the skill rather than handing over its commands.**

## A Session's GitHub Reads Go Through the API, and Its Feedback Writes Through the Recorded Route

`.mcp.json` declares GitHub's own Model Context Protocol (MCP) server, whose tools carry the
`mcp__github__` prefix, and excludes the tools that write feedback with an `X-MCP-Exclude-Tools`
header: `pull_request_review_write`, `add_comment_to_pending_review`,
`add_reply_to_pull_request_comment`, `add_issue_comment` and `update_issue_comment`. The session
routes each GitHub action by what it does:

- **A read of any kind (pull requests, issues, reviews, review comments, checks, repository contents
  and the signed-in user) goes through the API wherever a schema-validated read or `gh api` serves
  it**: a schema-validated read where one exists, and `gh api` otherwise.
- **The MCP read tools stay loaded, and a skill, agent or rule that names one reads through it.**
- **A feedback write (a review, a review comment, a reply, a conversation comment, an edit, a delete
  or a hide) goes through the recorded route only, never an MCP tool and never a hand-run `gh`
  call**, apart from a review the developer asks for by name outside a review invocation, which goes
  through `gh`, per _Outward Actions_ in `docs/wiki/practices/workflow/agent-behavior.md`.
- **The recorded route is `pr-submitting-review` for a review a skill posts and for the repair of a
  duplicate (`repair-duplicates`), and `pr-feedback` for the rest, the rewrite of a review's body
  included (`pr-feedback edit --review`).** A duplicate is repaired as
  `.rule-library/workflow/duplicate-posts.md` sets out.
- **A comment on an issue that is not a pull request goes through `gh api`**, because the recorded
  route covers pull requests only and the server's issue-comment tools are excluded.
- **A thread resolve, a thread unresolve, the delete of a pending comment and the discard of a
  pending review are the gated `gh api graphql` mutations that the `review-write-gate` hook classes
  as maintenance.**
- **Any other write (an issue, a pull request created or updated, a merge) goes through the MCP
  server when a tool exists and works, and through the API after a failure**, per "A Failed MCP Call
  Falls Back to the API, Announced".
- **A committed script under `tooling/` that reads GitHub calls `gh api` through `@tooling/github`
  and parses every response with a schema**, as `pull-requests/checks.mts` already does, and the
  session runs the script and never the `gh` calls it wraps.
- **A denial by the user's permission settings or by a hook is a decision, not a failed route, and
  the session never routes around it with `gh`.**

```text
Correct: the read goes through the API and follows every page.
  gh api --paginate repos/{owner}/{repo}/pulls/123/reviews

Disallowed: the same read through an MCP tool, whose default page truncates with nothing reporting
the total.
  mcp__github__pull_request_read    method: get_reviews    pullNumber: 123
```

### Where the Server Does Not Reach, `gh` Still Does

The server's enabled toolsets are `context`, `issues`, `pull_requests`, `repos` and `users`, and the
`projects` and `actions` toolsets are off by default. The server therefore does not reach all of
this repository's GitHub work:

- **Any action the server has no tool for goes to the API**, and the work this section names gives
  examples of that rule, never its list.
- **Project boards (iteration, status, points and size fields), Actions runs and job logs, milestone
  listing, pending review comments, comparing two commits and waiting for a run to finish go through
  `gh`**, and a GraphQL query reads the pending review comments, which REST cannot see.
- **Authentication and anything about the local checkout stay with `gh auth` and git itself.**
- **A milestone is looked up by `gh` and set by the server**: the number the lookup prints is what
  `mcp__github__issue_write` takes as `milestone`.

```bash
gh api --paginate 'repos/{owner}/{repo}/milestones?state=open&per_page=100' \
  --jq '.[] | "\(.number)\t\(.title)"'
```

- **Check the current toolset list in `docs/wiki/reference/ai/mcp-servers/github.md` rather than
  assuming the split is fixed.** A capability moving into the server moves out of the section's list
  of `gh` work.

### A Deferred Tool Is Loaded Before It Is Called

- **Load a deferred tool, one the session lists by name without its schema, with `ToolSearch` before
  calling it.**
- **Before the first `mcp__github__` call of a task, load every tool the task needs that the session
  lists without its schema, in one `ToolSearch` call with a `select:` query.**
- **A tool whose schema is already present is called directly.**
- **A deferred tool is not an unavailable server.**
- **The server counts as unavailable, whether unconfigured or not connected, only when no
  `mcp__github__` tool appears in the session's tool list or its deferred list**, and then "A Failed
  MCP Call Falls Back to the API, Announced" applies.

```text
Correct: the tools are loaded first, and the pull request is created through them.
  ToolSearch   query: select:mcp__github__create_pull_request,mcp__github__issue_write
  mcp__github__create_pull_request   title: ...

Disallowed: the tool was listed and never loaded, and its absence is reported as a missing server.
  "The pull request tool was not available in this session, so the branch is pushed with no pull request."
```

### A Failed MCP Call Falls Back to the API, Announced

Once the MCP route has failed or is blocked, the session finishes the work through the API directly:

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

## Yarn Is the Package Manager, Never npm or npx

- **Every install, script and binary invocation goes through yarn, never `npm`, `npm install`,
  `npm exec` or `npx`.**
- **Install everything with `yarn install`, from the repository root.**
- **Add a dependency one workspace uses with `yarn workspace <name> add <package>`.**
- **Add a dependency workspaces share as a `catalog:` entry in `.yarnrc.yml` and `catalog:` in each
  manifest, then run `yarn install`.**
  `docs/wiki/practices/monorepo/dependencies/single-version-policy.md` sets when a dependency is
  shared and what the policy checks.
- **Run a workspace script with `yarn workspace <name> <script>`.**
- **Run a binary from a dependency with `yarn exec <binary>` or `yarn workspace …`, never bare
  `yarn <binary>`.**
- **Use `yarn dlx`, the equivalent of `npx`, only for a one-off tool that is not a dependency and
  only when there is nothing to add to a workspace.**

```bash
# Correct: the workspace's own toolchain, resolved through the lockfile.
yarn workspace api test
yarn exec prettier-write docs/wiki/practices/workflow/secrets.md

# Disallowed: resolves outside the lockfile and the catalog, and may fetch a second copy.
npm install
npx prettier --write .
```

The root manifest declares the script `prettier` as `prettier-all`:

```bash
# Disallowed: the root `prettier` script captures the command, and every file is rewritten.
yarn prettier --write docs/wiki/practices/workflow/secrets.md

# Correct: `yarn exec` skips script resolution, and the binary formats the one path it was given.
yarn exec prettier-write docs/wiki/practices/workflow/secrets.md
```

## The `prefer-native-tools` Hook

The `prefer-native-tools` hook backs the file-operation requirements in agent sessions, in two
strengths:

- The hook always denies in-place edits (`sed -i`, `perl -pi`), `yarn prettier` or any
  `yarn prettier:*` script given an argument, which every one of those scripts ignores, and a `cd`
  to any directory but the checkout root. The Bash tool's working directory persists across calls
  and a subagent starts in it, so one `cd` into a subdirectory moves every later command and every
  dispatched agent. A `cd` to the root itself passes, since that is how a drifted directory is
  repaired.
- The hook is advisory (the command runs, with the advice injected as context) for shell reads and
  searches, and for interpreter one-liners used as shell utilities (`python3 -c`, `node -e`,
  `perl -e`, `ruby -e`, `tsx -e` and `ts-node -e`, bare or wrapped in `npx`/`yarn exec`).
- **The advisory default does not soften the rule: the file-operation list is still the
  requirement.**

`PREFER_NATIVE_TOOLS_MODE=deny` makes the advisory shapes block too, naming the replacement; there
`# native-tool-exempt` downgrades a block to a human approval, and in advisory mode the token is
inert. Every hook's switch is in `docs/wiki/reference/ai/settings/hooks/overrides.md`.

## A Large Document Is Written in Pieces

- **A document past about 200 lines is never written with one `Write` call, in any session.**
- **Write a skeleton first (the frontmatter, the title, every heading and the first section), then
  add each remaining section with an `Edit` of its own, in reading order.**
- **A rewrite of an existing document takes the same shape: one `Edit` per section that changes,
  never a `Write` that replaces the file.**

```text
Correct: the skeleton lands first, and each section follows as a call of its own.
  Write  plans/session-export.md   (frontmatter, title, every heading, the first section)
  Edit   plans/session-export.md   (the second section, under its heading)
  Edit   plans/session-export.md   (the third section, under its heading)

Disallowed: one call carrying the whole document, which exists nowhere until its last line is
generated.
  Write  plans/session-export.md   (1,100 lines)
```

## One Command Per Call

- **Run independent tool calls in parallel, and give each shell command its own call.**
- **Chaining independent commands into one invocation with `;` or `&&` is disallowed.**
- **A pipeline is not a chain**: it is one statement, so `yarn test | tail -20` stays a single call.
- **A chain is decided segment by segment**: each statement is matched for permission on its own, so
  a three-statement chain can raise three prompts, and each approval is remembered as a rule for
  that fragment.
- **One flagged segment stops every segment**: a permission decision applies to the whole Bash call,
  so nothing runs, and re-running the surviving parts flags again.
- **A worktree-isolated session refuses what it cannot verify**: a loop, a command substitution or a
  nested shell whose text cannot be shown not to reach git is rejected outright.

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
