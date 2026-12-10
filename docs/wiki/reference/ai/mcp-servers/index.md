# MCP Servers

The Model Context Protocol servers this repository declares for every contributor's sessions: what
each exposes, the scope model that decides which declarations are shared, and the one that needs a
credential before it will connect.

## Sections

1. [GitHub](./github.md): the hosted server behind every pull request, issue and review operation:
   the token it reads from the environment, how to supply it from `gh` without creating one, and the
   toolsets it does and does not expose
2. [Claude Code Docs](./claude-code-docs.md): the hosted server behind the Claude Code documentation
   site: the two read-only tools it exposes, the `claude-code-guide` agent that answers through it
   in place of the built-in one, the hook that turns a WebFetch of the documentation back toward it,
   and why it is approved in the committed settings

## Content

This module describes the servers a session is offered and what each one needs before it works. It
is descriptive throughout: what a session should reach for when several tools would do is a
practice, not a reference.

What the index carries rather than a child page is the part no single server owns: the declaration
file, the scope model, and the expansion mechanic that decides whether a tracked declaration can
safely carry a credential reference.

### What Belongs Here

This module holds the declared servers and their transports, the scope model, and a page for each
server whose setup or surface needs more than its row in the table of declared servers.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                                | It goes here instead                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| When to reach for a server's tools over a shell command | [Tool Selection](../../../practices/workflow/tool-selection.md)               |
| Which lint path to reach for, and when                  | [Verification Commands](../../../practices/workflow/verification-commands.md) |
| How a credential is handled in general                  | [Secrets](../../../practices/workflow/secrets.md)                             |
| The hooks and skills that make up the rest of the tier  | [AI Tooling](../index.md)                                                     |

## The Declared Servers

A server is declared in `.mcp.json` at the repository root, which is tracked, so a clone gets every
one of them without configuring anything. Claude Code holds a project server at pending approval
until it is approved, and remembers the answer; `claude mcp list` reports each server's status in
the current checkout.

| Server             | Transport     | Exposes                                                                 |
| ------------------ | ------------- | ----------------------------------------------------------------------- |
| `claude-code-docs` | HTTP (remote) | Search and `rg` over the Claude Code documentation, for the guide agent |
| `eslint`           | stdio         | `mcp__eslint__lint-files`, which lints an explicit list of paths        |
| `github`           | HTTP (remote) | Pull requests, issues, repository contents and the signed-in user       |
| `shadcn`           | stdio         | The component registry `@ui/base` installs primitives from              |

`eslint` is the narrowest lint path the verification rules name, because it takes a file list and
builds no type program over a whole workspace, and
[Verification Commands](../../../practices/workflow/verification-commands.md) places it first among
the narrow options.

`github` is the only one that will not connect on a fresh clone, because it is the only one that
authenticates. [GitHub](./github.md) covers what it needs.

## Scope, and Why These Are Tracked

Claude Code writes an MCP declaration into one of three places, and only one of them is shared:

| Scope     | Lands in                           | Reaches                         |
| --------- | ---------------------------------- | ------------------------------- |
| `local`   | `~/.claude.json`, per project      | The one contributor, one repo   |
| `user`    | `~/.claude.json`, top level        | The one contributor, every repo |
| `project` | `.mcp.json` at the repository root | Everyone who clones             |

Every server `.mcp.json` declares is `project` scope deliberately: each is about this repository,
and a contributor should not have to discover them.

One mechanic decides whether that is safe. The shell expands a variable in a
`claude mcp add -e KEY=$VALUE` or `claude mcp add --header "Authorization: Bearer $TOKEN"` command
before Claude Code sees it, so adding a credentialed server that way at `project` scope writes the
token into the tracked file. A `${VAR}` reference survives to runtime only where the shell never
expands it: in a hand-written `.mcp.json`, or in an argument the shell leaves alone, such as one in
single quotes. The GitHub entry carries its token as such a reference.

```bash
# Correct: the single quotes keep the reference, and Claude Code expands it when it connects.
claude mcp add --scope project --transport http github https://api.githubcopilot.com/mcp/ \
  --header 'Authorization: Bearer ${GITHUB_PAT}'

# Disallowed: the shell expands the variable first, and the token lands in the tracked .mcp.json.
claude mcp add --scope project --transport http github https://api.githubcopilot.com/mcp/ \
  --header "Authorization: Bearer $GITHUB_PAT"
```

`docs/wiki/practices/workflow/secrets.md` governs the general case: a credential lives in the
environment and only its name appears in the source.
