# The Claude Code Docs MCP Server

The hosted server behind the Claude Code documentation site. The site advertises it in the `Link`
header of every page and in the server card at
`code.claude.com/docs/.well-known/mcp/server-card.json`, it authenticates nothing, and it is how a
session here reads the harness's documentation: the `claude-code-guide` agent answers through it,
and the `prefer-claude-docs-mcp` hook turns a WebFetch of the documentation back toward it.

## The Declaration Carries No Credential

```json
{
  "claude-code-docs": {
    "type": "http",
    "url": "https://code.claude.com/docs/mcp"
  }
}
```

The server reads public documentation and takes no token, so the declaration is complete as written
and nothing is supplied from the environment. `.claude/settings.json` lists it under
`enabledMcpjsonServers`, so a session in a trusted checkout connects it without the approval prompt
a project server otherwise raises. It is the one declared server approved that way: it is the one an
agent the harness launches depends on, and it is a remote endpoint that serves public documentation,
where the stdio servers run a process on the contributor's machine and the GitHub server needs a
credential first.

## The Tools It Exposes

The server exposes three tools, two of them read-only:

| Tool                                     | What it does                                                                                                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search_claude_code_docs`                | Searches the documentation for a question in plain words and returns the pages that cover it, each with its title, a passage and its path                                             |
| `query_docs_filesystem_claude_code_docs` | Runs one read-only shell command (`rg`, `grep`, `find`, `tree`, `ls`, `cat`, `head`, `tail` and the text utilities) against an in-memory filesystem holding the documentation's pages |
| `submit_feedback`                        | Reports a documentation page that is incorrect, outdated, confusing or incomplete to the docs team, and is the one tool that writes anywhere                                          |

The filesystem holds the site's pages under `/`, one `.mdx` file per page at the page's URL path, so
`/en/hooks.mdx` is the page served at `code.claude.com/docs/en/hooks`. Every call starts at `/` with
no shell state carried over from the one before, and a call's output is cut at 30 KB, so a page is
read by the ranges a search matched rather than whole:

```bash
# Correct: the match and its surroundings, from a page that runs to several hundred kilobytes.
rg -n -i -C 6 "context: fork" /en/skills.mdx

# Disallowed: the whole page, of which the first 30 KB arrive and the rest does not.
cat /en/settings-reference.mdx
```

## The Agent That Answers Through It

Claude Code ships a built-in subagent named `claude-code-guide` for questions about Claude Code, and
the built-in one looks the documentation up over the network. A project subagent carrying a
built-in's name replaces it, so `.claude/agents/claude-code-guide.md` is what a session launches
under that name in this repository, and that definition answers from the server's tools alone.

The override is the route rather than a hook on the launch, because the launch itself is the right
call: the harness's own delegation lands on an agent that reads the server, and nothing has to
refuse it.

## The Hook That Holds a WebFetch

`prefer-claude-docs-mcp`, in `tooling/agents/src/guards/hooks/prefer-claude-docs-mcp/hook.mts`,
denies a `WebFetch` of a documentation page and names the agent and the server's two read tools. A
WebFetch answers a prompt against the page through a small model, so what reaches the session is a
summary of the page; the server returns the page's text, which is what a question about a field name
or a default needs.

It denies rather than warns, because a `PreToolUse` hook's advice reaches the model beside the
tool's result, after the fetch it advises against has run. `PREFER_CLAUDE_DOCS_MCP_MODE` takes
`deny`, `warn` or `off`, and [Hook Overrides](../settings/hooks/overrides.md) carries the row.

## When It Does Not Connect

`claude mcp list` reports the server's status, and `claude mcp get claude-code-docs` reports one
status the list leaves out. Three reports have a cause here:

| The report                                                                        | What it means                                                                                                                                         |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `⏸ Pending approval (run claude to approve)`, from either command                 | The checkout is not yet trusted, so the approval `.claude/settings.json` carries is ignored; run `claude` in it and accept the workspace trust dialog |
| `✘ Rejected (see disabledMcpjsonServers in settings)`, from `claude mcp get` only | A settings file on this machine rejects the server by name; remove it from that list                                                                  |
| No `claude-code-docs` server listed at all                                        | This checkout's `.mcp.json` predates the declaration                                                                                                  |

The agent reports the same condition from inside a session: launched without the server's tools, it
says the server is not connected and names this page rather than answering from memory.
