# The GitHub MCP Server

GitHub's own MCP server, [github/github-mcp-server](https://github.com/github/github-mcp-server),
hosted by GitHub rather than run locally. It is the route for the writes that are not feedback (an
issue, a pull request created or updated, a merge), a read goes through the API wherever a committed
read or `gh api` serves it, and feedback writes go through the recorded route. It is the only
declared server that will not connect on a fresh clone, because it is the only one that
authenticates.

## The Declaration Reads a Token From the Environment

```json
{
  "github": {
    "type": "http",
    "url": "https://api.githubcopilot.com/mcp/",
    "headers": {
      "Authorization": "Bearer ${GITHUB_PAT}",
      "X-MCP-Exclude-Tools": "pull_request_review_write,add_comment_to_pending_review,add_reply_to_pull_request_comment,add_issue_comment,update_issue_comment"
    }
  }
}
```

Claude Code expands `${GITHUB_PAT}` from the environment when it connects the server, not when the
file is written, which is what lets the declaration be tracked. No token is stored in the
repository, and each contributor supplies their own.

## The Tools the Declaration Excludes

The `X-MCP-Exclude-Tools` header takes a comma-separated list of tool names, written without the
`mcp__github__` prefix, and the server leaves each named tool out of the session's tool list. The
declaration names the five tools that write feedback: `pull_request_review_write`,
`add_comment_to_pending_review`, `add_reply_to_pull_request_comment`, `add_issue_comment` and
`update_issue_comment`. The header composes with the toolset selection, so every other tool of the
enabled toolsets stays available.

A review a skill posts, a reply, a conversation comment and an edit therefore go through the
recorded route, and a review the developer asks for directly goes through `gh`, per
`docs/wiki/practices/workflow/tool-selection.md`. A thread resolve, a thread unresolve and the
discard of a pending review are `gh api graphql` mutations that the review-write gate classes as
maintenance.

```text
Disallowed: the token is now in a tracked file, and rotating it means a commit.
  "headers": { "Authorization": "Bearer ghp_1234567890123" }
```

## Supply the Token From `gh`

A new personal access token is not needed. The `gh` CLI is already authenticated for the pull
request and issue work this repository does, and its token carries `repo`, the scope the server's
pull request and issue tools act under:

```bash
# Correct: the token gh already manages, read at shell start, never written to a file.
export GITHUB_PAT="$(gh auth token)"

# Disallowed: the token itself is written down, so a rotated credential leaves the export stale.
export GITHUB_PAT=your_github_token_here
```

The substitution runs each time a shell starts, so the profile holds the command rather than the
token and a rotated credential is picked up by the next session with nothing to edit. Append it
once, to the profile the shell actually reads:

```bash
# zsh, the default shell on macOS.
echo 'export GITHUB_PAT="$(gh auth token)"' >> ~/.zshrc

# bash.
echo 'export GITHUB_PAT="$(gh auth token)"' >> ~/.bashrc
```

The single quotes are load-bearing: they keep `$(gh auth token)` in the file as a command to run at
every shell start. Double quotes would run it once, now, and write the token itself into the
profile.

`gh auth token` returns the token of the account `gh` has active. Where `gh` holds more than one
account, name the one with access to this repository, so that a `gh auth switch` made for other work
cannot move the server onto an account that cannot see it:

```bash
# Correct: the token always belongs to the named account, whichever one gh has active.
export GITHUB_PAT="$(gh auth token --user your_github_login_here)"

# Disallowed: with two accounts in gh, the server connects as whichever one was switched to last.
export GITHUB_PAT="$(gh auth token)"
```

Then open a new shell and confirm the server connects:

```bash
claude mcp list
```

## When It Does Not Connect

`claude mcp list`, or the server's first tool call, reports each condition below that has a cause
here:

| The report                                     | What it means                                                                                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A missing-variable warning naming `GITHUB_PAT` | The session's environment does not carry the variable: the profile has not been re-read, the line went to one this shell does not load, or both hold |
| A `403` from one tool, others fine             | The scope behind that tool is missing; `gh auth status` lists the token's scopes                                                                     |
| No `github` server listed at all               | This checkout's `.mcp.json` predates the declaration                                                                                                 |
| A `404` or `422` from every repository tool    | The token belongs to an account without access to the repository; `get_me` names that account                                                        |

The missing-variable warning also appears where the profile is right. A session started in a
graphical editor inherits that editor's environment rather than a shell profile, so `GITHUB_PAT` can
be set in the profile and still be invisible to it.

The last row is the one that looks like a credential problem and is not. `.mcp.json` is tracked, so
a checkout on a branch that forked before the entry landed has no GitHub server to connect.

## The Toolsets It Exposes

The server groups its tools into **toolsets**. The default set is `context`, `issues`,
`pull_requests`, `repos` and `users`, which is what this repository's work needs; every other
toolset, `actions`, `projects` and `code_security` among them, is off unless asked for, and
`.mcp.json` configures no selection.

Some of the work this repository does sits outside that set, and stays with `gh`:

| The work                                               | Why it is not the server's                                |
| ------------------------------------------------------ | --------------------------------------------------------- |
| Project boards: iteration, status, points, size fields | The `projects` toolset is off by default                  |
| Actions runs and job logs                              | The `actions` toolset is off by default                   |
| Listing milestones, to find a milestone's number       | No tool lists them, and `issue_write` takes only a number |
| Authentication, and anything about the local checkout  | `gh auth`, and git itself, are not served                 |

The `context` toolset's `ui_get` names a `milestones` method, but the endpoint this repository
connects to does not expose `ui_get` to a session, so the milestone list stays a `gh api` call.

A locally run copy of the server takes its selection from `GITHUB_TOOLSETS`, a comma-separated list.
The remote endpoint takes the same list in an `X-MCP-Toolsets` request header, or one toolset in the
URL path as `/mcp/x/<toolset>`; `.mcp.json` sets neither form.

`docs/wiki/practices/workflow/tool-selection.md` is the rule that decides when a session reaches for
the server's tools rather than for `gh`, and it takes the toolset list on this page as the current
boundary.
