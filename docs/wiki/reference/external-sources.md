# External Sources

This page names one authority per domain: the single external documentation site a rule, a review or
an agent session consults when the repository's own corpus does not answer the question.

`docs/wiki/practices/workflow/rule-precedence.md` places official documentation for the
**installed** version of a dependency above existing code and below the committed and local rules.
That tier is only usable if the reader knows which site counts as official for a given subject,
which is what this page records. The precedence rule names two authorities inline, react.dev and
reactrouter.com, and this page names one for every other domain of the stack.

## The Ledger

The ledger holds one row per domain. **Installed** is the range declared in the manifest named in
the last column: the `catalog:` block in `.yarnrc.yml` for anything shared by two or more
workspaces, the package's own manifest otherwise. The column exists to say _which major the
documentation must be read at_, not to be a second version registry. The table is maintained by
hand, so a change that moves a dependency's range moves its row in the same change.

| Domain                                        | Authority                                                                                             | Installed                      | Declared in                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------ |
| React idiom, hooks, primitives                | [react.dev](https://react.dev)                                                                        | `^19.3.1`                      | `.yarnrc.yml` catalog                |
| TypeScript language and compiler              | [typescriptlang.org](https://www.typescriptlang.org/docs/)                                            | `~7.0.2` `tsc`                 | `.yarnrc.yml` catalog                |
| TypeScript compiler API                       | [typescriptlang.org](https://www.typescriptlang.org/docs/)                                            | `^6.0.2` compatibility package | `.yarnrc.yml` catalog                |
| Core lint rules and flat config               | [eslint.org](https://eslint.org)                                                                      | `^10.4.1`                      | `.yarnrc.yml` catalog                |
| Type-aware lint rules                         | [typescript-eslint.io](https://typescript-eslint.io)                                                  | `^8.72.2`                      | `.yarnrc.yml` catalog                |
| Formatting                                    | [prettier.io](https://prettier.io)                                                                    | `^3.8.3`                       | `.yarnrc.yml` catalog                |
| Workspaces, the catalog protocol, constraints | [yarnpkg.com](https://yarnpkg.com)                                                                    | `4.19.0`                       | root `packageManager`                |
| Unit and integration tests, every workspace   | [vitest.dev](https://vitest.dev)                                                                      | `^5.1.0`                       | `.yarnrc.yml` catalog                |
| The transform under the tests                 | [vite.dev](https://vite.dev)                                                                          | `^8.0.16`                      | `.yarnrc.yml` catalog                |
| Runtime schema validation                     | [zod.dev](https://zod.dev)                                                                            | `^3.25.76`                     | `.yarnrc.yml` catalog                |
| The agent harness itself                      | [code.claude.com/docs](https://code.claude.com/docs), through its Model Context Protocol (MCP) server | -                              | not a dependency; see below          |
| Documentation prose                           | [vercel-labs/writing-guidelines](https://github.com/vercel-labs/writing-guidelines)                   | -                              | adapted, with the divergences listed |

Two rows have no version because nothing in a manifest pins them. Claude Code updates itself, so
[reference/ai/claude-code-mechanics.md](./ai/claude-code-mechanics.md) carries a verification date
instead of a version and is re-checked rather than assumed, through the server
[Served Rather Than Vendored](#served-rather-than-vendored) describes. The writing guidelines were
adapted once rather than tracked; `docs/wiki/practices/documentation/prose-style.md` lists the calls
this repository deliberately did not adopt, so nobody "fixes" toward the upstream.

## Vendored Rather Than Linked

A link is not context. An agent mid-edit does not open a browser, so a source that only exists as a
URL influences nothing at the moment it would matter, which is why the material a rule leans on
heavily is **vendored into the repository** as a skill, and the ledger row records where the copy
came from.

Vendoring is what `.claude/skills/` is for, and a vendored skill carries a `metadata.json` beside
its `SKILL.md` naming the upstream and the exact commit it was taken at:

```json
{
  "upstream": {
    "repository": "https://github.com/conventional-changelog/commitlint",
    "path": "skills/committing-with-commitlint",
    "pinnedCommit": "36dc150fc3c0ef5f0860e9f2ef7729a6d9c7db72",
    "verified": "2026-10-01"
  },
  "license": "MIT"
}
```

The pinned commit is what makes a re-sync a diff against a known baseline rather than a re-read.

**No domain in the ledger is vendored.** The vendored skills, `committing-with-commitlint` and
`codebase-design`, carry a procedure and a vocabulary rather than a domain's documentation. The
agent harness is served rather than vendored, below, and every other row in the ledger is consulted
online, which is the correct answer for most of them: a row is a candidate for vendoring only when
sessions consult it often enough that the round trip costs more than the listing budget the skill
would occupy. [Skills](./ai/skills/index.md) covers that budget and how a skill is added.

### Served Rather Than Vendored

The agent harness's own documentation is the one domain a session reads through a server rather than
from a vendored copy or a fetched page. The pages sessions in this repository ask about most (hooks,
settings, skills, subagents) run to hundreds of kilobytes each and change with every release, so a
vendored copy would be large, churn on every sync and carry no commit to pin, and a cached copy
would be stale within the week. The documentation site publishes an MCP server that searches the
current pages and runs `rg` over them, and `.mcp.json` declares it as `claude-code-docs`.
[The Claude Code Docs MCP Server](./ai/mcp-servers/claude-code-docs.md) holds the declaration, the
`claude-code-guide` agent that answers through it in place of the built-in one, and the hook that
turns a WebFetch of the documentation back toward it.

The instruction in `docs/wiki/practices/workflow/agent-behavior.md` to find current documentation
rather than recall it binds this domain as it binds every other, whatever the route: the harness
releases several times a week, and an answer recalled from training data is the error the
instruction exists to prevent. What the ledger adds is the route: a row names where a domain's
documentation is read, and for this row that is the server rather than the site.

## How a Rule Names Its Authority

A rule cites the domain's authority by name in prose, not as a bare URL, and never in place of
stating the requirement itself:

```markdown
Correct: `forwardRef` is not used. React 19 passes `ref` as an ordinary prop, and the migration is
documented at react.dev; a component that still forwards is a migration artifact.

Disallowed: See react.dev for how refs work in React 19.
```

The disallowed form is a rule with a hole in it, and
`docs/wiki/practices/documentation/mirrored-cross-references.md` states the standing version of that
requirement: cite a reference, never depend on one. The citation exists so a human can go read the
argument, and so that a pattern found in neighboring code can be checked against the major actually
installed.

## Adding a Domain

A domain earns a row when a rule, a review lens or a recurring question needs an answer this
repository does not own, not when a package is merely installed. Add the domain as a row of the
ledger with its authority and the manifest its version is declared in, and pick exactly one site:
two authorities for one subject reproduces the ambiguity the ledger exists to remove.

When a dependency's major changes, the authority usually does not, but the documentation at that URL
does. The obligation is to read at the installed major, and the ledger's **Installed** column is the
reminder that the two can drift apart.
