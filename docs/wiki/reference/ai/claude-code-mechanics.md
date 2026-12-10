# Claude Code Loading Mechanics

This page describes how Claude Code actually loads this repository's configuration: which files
reach a session, what they cost, when they reload, and which of those behaviors change in a
monorepo. Everything on this page is mechanism rather than convention: the conventions built on top
of it are in [practices/](../../practices/index.md), and the specific choices this repository has
made are in [Claude Settings](./settings/index.md) and [Skills](./skills/index.md).

**Verified 2026-10-12** against `code.claude.com/docs/en/memory`, `.../skills`,
`.../large-codebases`, `.../settings`, `.../permissions`, `.../worktrees`, `.../hooks` and
`.../context-window`. Claude Code updates itself and nothing in a manifest pins it, so every figure
below is a reading of the documentation on that date rather than a version-locked guarantee.
Re-check before relying on a number, through the `claude-code-guide` agent, which answers from the
documentation's MCP server and names the page each answer came from. On 2026-10-12 a request for
`docs.claude.com/en/docs/claude-code/settings` answered with a 301 to
`code.claude.com/docs/en/settings`, which is why the `prefer-claude-docs-mcp` hook, in
`tooling/agents/src/guards/hooks/prefer-claude-docs-mcp/hook.mts`, matches both old hosts,
`docs.claude.com` and `docs.anthropic.com`, as well as the new one.

## The Loading Tiers

Four mechanisms carry instructions into a session, and they differ by what they cost when the
session does not need them. That cost, not the subject matter, is what decides where a piece of
guidance belongs:

| Tier | Mechanism                               | Always-on cost               | Loads when                                     |
| ---- | --------------------------------------- | ---------------------------- | ---------------------------------------------- |
| 0    | `.claude/rules/<name>.md`, no `paths:`  | The full file, every session | Always                                         |
| 1    | `.claude/rules/<name>.md` with `paths:` | Zero                         | Claude touches a file matching the glob        |
| 2    | `.claude/skills/<name>/SKILL.md`        | Name plus description        | The description matches, or `/<name>` is typed |
| 3    | `.claude/skills/<name>/references/*.md` | Zero                         | `SKILL.md` tells Claude to read the file       |

Tier 0 is the only one that is guaranteed present at every moment of every session. Tiers 1 through
3 are conditional, and the condition is a tool call that may never happen. Tier 2's listing is not
re-injected after a compaction, so its cost, and the matching it buys, lasts only until the first
one.

## CLAUDE.md Discovery

Lookup walks up from the working directory, loading every `CLAUDE.md` and `CLAUDE.local.md` it
finds, root to leaf. Within one directory, `CLAUDE.local.md` is appended after `CLAUDE.md`, so it is
the last thing read at that level. Files in subdirectories below the starting point load **on
demand**, when Claude first reads, writes or edits a file there.

`./.claude/CLAUDE.md` is an accepted alternative location for project instructions, and
`CLAUDE.local.md` is **not deprecated**: the documentation still describes it as the personal,
gitignored channel, which is what `CLAUDE.local.md` at this repository's root relies on.

Two size figures are routinely conflated. "Target under 200 lines per CLAUDE.md" is **advisory**: a
file past it raises a warning at startup and in `/status`, and still loads in full up to 4 MiB, past
which it is skipped. Shorter files are recommended because they produce better adherence. The hard
truncation, the first 200 lines or 25 KB, whichever comes first, applies to auto-memory `MEMORY.md`,
not to `CLAUDE.md`.

Block-level HTML comments in a `CLAUDE.md` are stripped before injection, so a maintainer note costs
nothing in context, only in reader attention when someone opens the file directly:

```markdown
<!-- This block never reaches the model. Comments inside fenced code blocks are preserved. -->
```

### `@path` Imports

An import pulls another file into a `CLAUDE.md`. Both relative and absolute paths work; a relative
path resolves against the **importing file**, not the working directory. Imports may nest, to a
maximum depth of four hops, and a `@path` inside backticks or a fenced code block is ignored:

```markdown
See @docs/wiki/reference/codebase-index.md for the package table.

The literal string `api` is a package name, not an import, because it is in backticks.
```

**Imports do not save context.** The imported file loads into the context window at launch exactly
as if its text had been pasted in; what an import buys is organization. An import in a project-level
file that resolves outside the working directory (`@~/.claude/notes.md`, for instance) triggers a
one-time approval dialog per project, and declining leaves those imports disabled without asking
again. An import in a user-scope file such as `~/.claude/CLAUDE.md` loads without the dialog.

## `.claude/rules/` Discovery

Rules are discovered **recursively**, so the nested layout this repository uses works:
`.claude/rules/monorepo/structure/taxonomy.md` is found without any registration step.

A rule with no `paths` frontmatter loads at launch, with the same priority as `./.claude/CLAUDE.md`.
A rule with `paths` loads only when Claude reads, writes or edits a matching file:

```yaml
---
paths:
  - 'packages/**/*.{ts,tsx}'
description: 'One-line summary shown when the rule attaches'
---
```

Details that matter when writing the frontmatter:

- **Brace expansion is budgeted.** Each brace group multiplies the pattern count
  (`{a,b}/{c,d}/*.{ts,tsx}` expands to eight), and a rule's whole `paths` list shares one budget of
  1,000 expanded patterns and 4 MiB. A pattern that would exceed the budget is used **unexpanded**,
  and its literal braces then match no files, so the rule silently attaches to nothing. Patterns
  without braces do not count against the budget.
- **Symlinks are supported**, per file and per directory, and circular links are detected and
  handled. A link whose target is outside the working directory is held like an external import:
  nothing loads until the project's external imports are approved, and then only the links with no
  `paths` field. Path matching also works when Claude reaches a file through a symlinked path to the
  project directory.
- **This repository relies on links.** Every entry under `.claude/rules/` is a symlink into
  `.rule-library/`, inside the working directory, where the body lives, and a rule that should not
  attach on read has no link. The layout is
  [Mirrored to the agent rule trees](../../practices/index.md#mirrored-to-the-agent-rule-trees).
- **`~/.claude/rules/` is the user-level equivalent**, applying to every project and loading before
  project rules, so a project rule appears later in context. Neither set overrides the other: where
  a user rule and a project rule conflict, Claude may follow either.
- **Project rules are skipped entirely** if `project` is excluded from `--setting-sources`.

## When a Hook's Output Arrives

Checked against `code.claude.com/docs/en/hooks` on 2026-10-12. A hook's text reaches the model at a
time the event decides, not at the moment the hook runs, and each row below has shaped a hook in
this repository:

| Output                               | Arrives                                                                          |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `additionalContext` at `PreToolUse`  | Beside the tool result, after the tool has run                                   |
| `permissionDecisionReason` on a deny | Before the tool runs, in place of it                                             |
| `additionalContext` at `Stop`        | As feedback that continues the conversation, like `decision: "block"`            |
| `systemMessage` at `Stop`            | To the developer as a warning, rather than into the model's context              |
| Any string over 10,000 characters    | As a file path and a preview of up to 2,000 characters, the text saved to a file |

A hook that has to shape a write before it happens therefore denies it once rather than injecting
context, a `Stop` hook that means to let the turn end speaks through `systemMessage`, and a hook
that hands over a long selection writes it to a file and passes the path. `stop_hook_active` is true
for every `Stop` in a continuation, whichever hook caused it, and the harness ends the turn after
eight consecutive continuations. The count resets each time Claude calls a tool, and
`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` raises the cap.

## What Survives Compaction

This is the asymmetry that decides which tier a short, high-frequency rule belongs in, and it is the
mechanic most often misremembered:

| Mechanism                                   | After `/compact`                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| System prompt and output style              | Unchanged, as never part of message history                                                 |
| Project-root `CLAUDE.md` and unscoped rules | Re-injected from disk                                                                       |
| Auto memory                                 | Re-injected from disk                                                                       |
| The skill listing                           | Not re-injected; only the bodies of invoked skills come back                                |
| Rules with `paths:` frontmatter             | Lost until a matching file is read, written or edited again                                 |
| Nested `CLAUDE.md` in a subdirectory        | Lost until a file in that subdirectory is read, written or edited again                     |
| Invoked skill bodies                        | Re-injected, capped at 5,000 tokens per skill and 25,000 tokens total; oldest dropped first |
| Context hooks added earlier                 | Summarized with the rest of the conversation                                                |
| `SessionStart` hooks matching `compact`     | Run, and their output is added to the compacted context                                     |

Path-scoped rules and nested `CLAUDE.md` files enter the message history when their trigger file is
read, written or edited, so compaction summarizes them away with everything else and they reload on
the next matching touch. The last row is what the `session-sentinels` hook relies on to re-arm the
reminders a compaction emptied. A rule that must hold for a whole long session either drops its
`paths:` frontmatter or moves into the project-root `CLAUDE.md`, and there is no third option.

Skill-body truncation keeps the **start** of the file, which is the practical argument for putting a
skill's standing instructions above its reference material rather than after it.

## Skills

The skill body loads only on use, so long reference material costs almost nothing until it is
needed. What is scarce is the **listing** every turn carries until the first compaction:

- Every skill's **name** is always listed.
- The combined `description` and `when_to_use` text is capped at **1,536 characters** per skill,
  tunable through `skillListingMaxDescChars`.
- The whole listing is capped at a fraction of the model's context window, default **0.01** (1%),
  tunable through `skillListingBudgetFraction`. The `SLASH_COMMAND_TOOL_CHAR_BUDGET` environment
  variable sets the budget as a fixed character count instead.
- On overflow, descriptions for the **least-used** skills are dropped and only their names remain,
  so a rarely-invoked skill silently loses the text that made it matchable. `/doctor` estimates the
  listing cost against the budget.

The documentation recommends keeping `SKILL.md` under **500 lines** and moving depth into sibling
files in the skill directory. Those files have no documented size limit and load only when the body
tells Claude to read them, which is what makes tier 3 free.

Skills accept **`paths` frontmatter**, in the same format as path-scoped rules: when set, Claude
loads the skill automatically only while working with matching files. Two other frontmatter fields
change a skill's cost profile:

```yaml
---
name: deploy-preview
description: 'Deploy a preview environment from the current branch'
disable-model-invocation: true
context: fork
---
```

`disable-model-invocation: true` removes the description from context entirely, so the skill is
reachable only by typing `/deploy-preview`, and `context: fork` runs the skill in its own subagent,
so its reference files never touch the main context window.

Invoked skill content enters the conversation as a single message and stays for the rest of the
session; Claude Code does not re-read the file on later turns. Guidance meant to apply throughout a
task is therefore written as a standing instruction, not a one-time step.

### Per-Developer Opt-Out

There is **no mechanism that hides a committed skill from one developer by convention**: everything
under `.claude/skills/` is discoverable by everyone who clones. The nearest thing is the
`skillOverrides` setting, keyed by skill name, written to `.claude/settings.local.json` by the
`/skills` menu:

```json
{
  "skillOverrides": {
    "committing-with-commitlint": "name-only",
    "review": "off"
  }
}
```

The four values are `"on"`, `"name-only"` (the name is listed, the description is not),
`"user-invocable-only"` (Claude will not invoke it; a person still can) and `"off"`. Because
`settings.local.json` is gitignored, this is a genuine per-machine opt-out, but it is not a property
of the skill, and nothing in the repository can record that a developer has taken it. Plugin skills
are outside its reach and are managed through `/plugin`.

## Monorepo Behavior

### Settings Are Not Inherited

`.claude/settings.json` loads **only from the session's primary working directory** (the directory
it started in, until `/cd` or entering a worktree moves it), and is not inherited from parent
directories the way `CLAUDE.md` is. A settings file at the repository root applies only to sessions
working at the repository root:

```text
Session started at the repo root:      .claude/settings.json          → loaded
Session started in services/api/:      .claude/settings.json          → NOT loaded
                                       services/api/.claude/settings.json → loaded, if it exists
```

Every hook this repository wires, and every permission rule `.claude/settings.json` carries,
therefore apply only to sessions working at the root of a checkout. A contributor who habitually
runs `claude` from inside `services/api/` gets none of it, and nothing warns them.
`.claude/settings.local.json` is the exception: it is read at the repository root whatever the
starting directory, and in a worktree from the main checkout's root. `CLAUDE.md` does not share the
behavior either: starting from a subdirectory loads that directory's `CLAUDE.md` plus every
ancestor's, and scopes file access to that subtree.

### Where an Instruction Belongs

The documentation gives an explicit routing rule for the two ways to target part of a tree:

| Approach                             | Lives                                    | Loads when                                                                | Use when                                                                         |
| ------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Per-directory `CLAUDE.md`            | Inside the directory, alongside its code | At launch when started there, or on demand when Claude reads a file there | Directory owners maintain their own conventions, versioned with the code         |
| Path-scoped rule in `.claude/rules/` | The central `.claude/` at the repo root  | Claude works with a file matching the rule's `paths:` glob                | Conventions belong in one place, or one rule applies to many **scattered** paths |

Scatter is the deciding word. A convention that follows a file type across every package is a
path-scoped rule; a convention that describes one area's own stack belongs to that area, which is
the side of that line this repository's package-level `CLAUDE.md` files are written for.

`claudeMdExcludes` is the escape valve in the other direction: glob patterns matched against
absolute paths, merged across scopes, naming `CLAUDE.md` files that should never load. Managed
policy files cannot be excluded.

Per-package skills live at `packages/<pkg>/.claude/skills/`; shared ones live at the repository root
so they load from any starting directory.

### Worktrees Do Not Get `.claude` for Free

`--worktree` checks out the whole repository by default. The `worktree.sparsePaths` setting narrows
that to the listed directories through git sparse-checkout, and the rule that makes it a hazard is:
**root-level files are always checked out, root-level directories are not.** A sparse worktree that
does not list `.claude` has no rules and no project settings. It keeps its skills only because a
worktree with no `.claude/skills` of its own loads the main checkout's project skills.

```json
{
  "worktree": {
    "sparsePaths": [".claude", "docs", "services/api", "scripts"]
  }
}
```

Paths are relative to the repository root regardless of where the session started, and all worktrees
in a session share one `sparsePaths` list, so a subagent needing `apps/kitchen` fails unless that
directory is listed too. The lists **merge across scopes**, which means
`.claude/settings.local.json` can add paths to the committed list but cannot remove them.

`symlinkDirectories` points each worktree's named directories at the main checkout's copies rather
than duplicating them. Both settings are read from the starting directory **before** the worktree
exists; afterward the session's project settings come from the worktree's own checked-out copy of
the root `.claude/settings.json`.

Sparse or whole, Claude Code was observed on 2026-10-04 to create the worktree without a checkout:
the tree is populated by a `reset` rather than the checkout `git worktree add` performs, so a
`post-checkout` hook never fires for it. The documentation does not describe this. This repository
sets neither setting, and seeds each new worktree from hooks instead;
[claude-settings.md](./settings/index.md) says why.
