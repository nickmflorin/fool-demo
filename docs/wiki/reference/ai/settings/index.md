# Claude Settings

This page describes what lives in the checked-in `.claude/settings.json`, what stays per-machine,
and why the line falls where it does.

## Structure

Child modules at this level are `[settings-key]/`, one per key of the settings file whose subject
needs pages of its own beyond a section here. A key that fits a section of this page, such as the
`env` block or the plugin registration, is a section here and never a sibling module.

## Content

Claude Code merges settings in order (user, then project, then local), so a later file overrides an
earlier one. `.claude/settings.json` is the project layer and is committed;
`.claude/settings.local.json` is the local layer and is gitignored.

The rule for deciding which a value belongs in is whether it is **the same for everyone**. The hook
wiring is: every contributor's session should run the same hooks at the same defaults, and a fresh
clone should behave like an established one with no setup. Credentials are not: they are per-person
by definition and cannot be committed.

### What Belongs Here

The committed file holds the configuration that is identical for every contributor and safe to
commit: the enabled plugins and MCP servers, the hook wiring and every hook override's default, the
permission rules and the commit attribution.

### What Does Not

Four kinds of value stay out of the committed file deliberately, so that nobody promotes them into
it:

| Not this                                      | Why                                                                                                                                                                                                                                                                                      |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Credentials or auth state                     | Per-person by definition, and committing them would leak them                                                                                                                                                                                                                            |
| Hook wiring or other paths naming one machine | Correct on one clone and wrong everywhere else, and a hook path into another clone couples the two checkouts so editing it in one changes the other; the committed wiring resolves each hook from the session's own                                                                      |
| A personal model pin                          | A working preference rather than a repository decision, which would override every contributor's own choice; a floor, if one is ever wanted, is a constraint in `availableModels` rather than a pin                                                                                      |
| The question auto-continue timeout            | Claude Code reads `askUserQuestionTimeout` from user or managed settings alone and ignores it in both project files, so each developer sets it for themselves, as [Unanswered Questions](../../../practices/workflow/unanswered-questions.md#configuring-the-question-timeout) describes |

## The `env` Block Carries the Hook Overrides

The committed file's `env` block carries every mode and policy variable a hook reads, each at the
default its hook runs, so a contributor who opens the file sees what runs and the per-machine file
overrides one key at a time:

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "env": {
    "LOCAL_VERIFYING_GATE_MODE": "warn",
    "PREFER_NATIVE_TOOLS_MODE": "warn"
  }
}
```

The harness merges the two files key by key, local over project, and hands the result to every hook
as its environment; a value set in the shell before `claude` launches is replaced by either. The
`$schema` line gives an editor the harness's own key validation, and
`tooling/agents/src/settings/validation/validate-settings/exec.mts` validates the values against the
override registry: at `SessionStart` over the merged pair, and in CI over the committed file, which
is held to carry every default. The variables and their grammar are
[Hook Overrides](hooks/overrides.md). Which checks run when is no variable: it is
`checks.config.mts`, which the git hooks read as well, and
[Check Schedule](../../workflows/checks/schedule/index.md) describes it.

## Plugins Are Registered and Enabled Here

The committed file registers the repository's own marketplace and enables its plugins, beside the
published ones it already enables:

```json
{
  "extraKnownMarketplaces": {
    "larder": { "source": { "source": "directory", "path": "./tooling/agents" } }
  },
  "enabledPlugins": {
    "improve@larder": true
  }
}
```

The `directory` source makes Claude Code read the marketplace at
`tooling/agents/.claude-plugin/marketplace.json` and each plugin in place from
`tooling/agents/src/plugins/`, so an edit reaches a session at its next start or at
`/reload-plugins`. A developer who does not want a plugin sets its `enabledPlugins` entry to `false`
in `.claude/settings.local.json`, which overrides the committed key.

The `improve` plugin reads one key of its own from the settings files, `improve`, whose `focusAreas`
declares focus areas and whose `enabledFocusAreas` lists the committed areas a developer turns on.
`enabledFocusAreas` belongs in `.claude/settings.local.json` alone, because whether a committed area
runs is a per-developer choice. The sources, their precedence and the plugin's `userConfig` toggles
are the [improve plugin reference](../plugins/improve/index.md), and the plugins as a set are
[Plugins](../plugins/index.md).

## API Routing

The committed file carries **no API routing**: sessions use each contributor's own Anthropic
authentication. A Vertex routing block (`CLAUDE_CODE_USE_VERTEX`, `ANTHROPIC_VERTEX_PROJECT_ID`,
`CLOUD_ML_REGION`) is never put in the committed layer, because switching a session's routing
mid-task breaks the API. A machine that routes through Vertex sets the block in
`settings.local.json`, beside whatever hook overrides that machine sets.

**Authentication is per-machine either way.** Routing says _where_ to send requests; it does not
authenticate them. For Vertex, each contributor runs `gcloud auth application-default login` once.

## Worktree Checkout

The committed settings carry no `worktree` block, so a worktree from `--worktree`, `EnterWorktree`
or a subagent's `isolation: "worktree"` checks out the whole repository.

No worktree is a sparse checkout. The repository's tools read the disk as a full checkout holds it,
so in a sparse worktree a tracked file the checkout left off reads as missing: an index drops a
project, a link check reports a link into it as broken, and a document read throws. Each is found
only by breaking, and each answer is a local result CI contradicts. `yarn settings:check` fails the
committed settings file where it sets `worktree.sparsePaths`, so a full checkout is the price of
every tool seeing what CI sees.

`worktree.symlinkDirectories` naming `node_modules` is out for a related reason: the workspace links
inside the tree are relative, so a symlinked tree resolves `@larder/*` and `@tooling/*` into the
main checkout's packages, and the worktree compiles against another branch's source. A worktree gets
a tree of its own instead. Claude Code creates a worktree without a checkout, so the `post-checkout`
hook that seeds a `git worktree add` never fires for one, and
`tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --hook` seeds it at `SessionStart`,
after `EnterWorktree` and at `SubagentStart`. [Hooks](hooks/index.md) lists the registrations.

Two consequences of the settings model still apply to anything added to the `worktree` block:

- **The lists merge across scopes, additively.** `.claude/settings.local.json` can add entries but
  cannot remove committed ones.
- **The block is read from the starting checkout before the worktree exists.** A session started on
  a branch that still carries `sparsePaths` keeps creating sparse worktrees until that branch is
  rebased.

The full mechanics, including why a settings file at the repository root does nothing for a session
started in `services/api/`, are in [Claude Code Loading Mechanics](../claude-code-mechanics.md).
