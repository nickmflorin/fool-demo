# statusline

The `statusline` Claude Code plugin, `statusline@larder`, renders a committed status line in the
terminal, records what the session is doing for that line to show, and shows the pending decisions
and the unsaved work in the VS Code chat panel.

## Content

The plugin lives at `tooling/agents/src/plugins/statusline/`, inside the `@tooling/agents`
workspace, and the `larder` marketplace declared in `tooling/agents/.claude-plugin/marketplace.json`
serves it. This module is one page, because the plugin's parts (the renderer, the activity hooks and
the panel mod) share one subject: the lines a developer reads at the foot of a session.

### What Belongs Here

This page describes what the status line prints, what each indicator means, how a developer
configures or removes it, and what state it keeps. Where the page and the code under
`tooling/agents/src/plugins/statusline/` disagree, the code is right and the page is corrected.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                                      | It goes here instead                           |
| ------------------------------------------------------------- | ---------------------------------------------- |
| When a plugin is the right tool, and what a plugin may import | [Plugins](../../../../practices/ai/plugins.md) |
| Every plugin the repository ships                             | [Plugins](../index.md)                         |
| What the committed settings register                          | [Claude Settings](../../settings/index.md)     |

## How the Parts Are Registered

The status line has two registrations in the committed `.claude/settings.json`, and each reaches a
different part:

- **The `statusLine` entry**: runs `bin/statusline` from the session's own checkout, which renders
  the lines in the terminal
- **The `enabledPlugins` entry**: `"statusline@larder": true` enables the plugin, which brings the
  activity hooks on `PreToolUse`, `UserPromptSubmit` and `Stop`, and the VS Code panel mod. A mod is
  a module the plugin's `hooks/hooks.json` lists under `modules`, which Claude Code loads into the
  session and hands an engine to read the session and set the panel's status text through

```json
{
  "enabledPlugins": {
    "statusline@larder": true
  },
  "statusLine": {
    "type": "command",
    "command": "r=\"$(git rev-parse --show-toplevel 2>/dev/null || echo \"$CLAUDE_PROJECT_DIR\")\"; exec node \"$r/tooling/agents/src/plugins/statusline/bin/statusline\"",
    "refreshInterval": 5
  }
}
```

The renderer is TypeScript that Node runs directly, and the only programs it calls are `git` and
`gh`, so it runs the same on macOS, Linux and Windows.

## The Status Line's Rows

The status line prints up to six rows, top to bottom, each a row of segments separated by a bar. A
pull request title too long for one line wraps onto further lines under its row. A segment with
detail behind it is a terminal hyperlink to a file holding that detail. The rows are:

1. **Identity row**: the model, the checkout, the branch and its git state
2. **Activity row**: the branch's pull request and the tool the session is running
3. **Primary rules row**: the rule files the session loaded or read, and their estimated tokens
4. **Distinct rules row**: the same figures with each rule file counted once
5. **Subagents line**: the subagent count and the reads and tokens summed over every context,
   indented under the distinct row
6. **Indicators row**: the open decisions and the work not yet saved, under a `convo` label

### Identity Row

The identity row names the model, then the checkout (`main checkout`, or `worktree` and the
worktree's directory name), then the branch. The branch's git state follows: the count of changed
files and the count of unpushed commits, each linking to a file holding the diff or the commit log,
`no upstream` for a branch that has none, a check mark when the branch is safe, and a `?` when git
could not report the branch's state.

### Activity Row

The activity row shows the branch's pull request and the tool the session is running with its
target, such as the file it edits or the command it runs. The activity hooks record the tool as each
call starts, mark the session as thinking when a prompt is submitted, and clear the record when the
turn stops. The row prints even with no pull request and no tool running, so the line count does not
change while the session works.

### Primary Rules Row

The primary rules row counts the rule files the session loaded or read and estimates their tokens at
four characters per token. It links to a report listing each rule file and its figures.

### Distinct Rules Row

The distinct rules row gives the same figures with each rule file counted once, however many agents
touched it, and counts a file as loaded where any agent loaded it. The `rules` label on the primary
row is the link to the report, and the distinct row carries none of its own.

The two rules rows right-align every figure to the wider of the two rows' values, so the files,
tokens, loaded and read columns and their bars line up with no padding beyond the digits. Both rows
start at the margin the activity row sets for its pull request number.

### Subagents Line

The subagents line sits under the distinct row, indented two columns past it. It reports how many
subagents the session ran and the reads and estimated tokens summed over the main session and every
subagent, counting a rule file once for each of those contexts that touched it.

### Indicators Row

The indicators row is present unless both its indicators are hidden. It opens with a `convo` label
in the margin the `rules` label uses, so its indicators start under the rules rows, and it carries
two indicators:

| Indicator | What it counts                                                                                        | Where it reads it                                               |
| --------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Decisions | The decisions the session is waiting on, and how many of them block it                                | `.store/.data.local/statusline/decisions/<session>.json`        |
| Unsaved   | Changed and untracked files, commits not pushed to the upstream, and a branch with no upstream at all | `git`, which it only reads: it never commits, pushes or stashes |

A session writes the decisions file under the `workflow/pending-decisions` rule, named for the
session's id. The unsaved indicator, labeled `work`, reads `safe` when the checkout has no changed
files and no unpushed commits, whether or not the branch has an upstream, and `unknown` when git
could not report them. On a branch with no upstream, an unpushed commit is one no remote holds.

A count of zero, and a `safe` reading, print in light gray so they recede. A non-zero decision count
is emphasized, and unsaved work prints in the dirty color the identity row uses for its git state.

## Configuring the Status Line

A developer configures the status line from their own `.claude/settings.local.json`, which outranks
the committed settings. Three variables in its `env` block set the renderer, and its own
`statusLine` entry replaces the renderer:

| Setting            | Value                                      | Effect                                                 |
| ------------------ | ------------------------------------------ | ------------------------------------------------------ |
| `STATUSLINE`       | `off`, `0` or `false`, in any letter case  | Prints nothing, in the terminal or the panel           |
| `STATUSLINE_HIDE`  | Row names, comma separated                 | Leaves the named segments out                          |
| `STATUSLINE_THEME` | `light`                                    | Picks colors for a light terminal; dark is the default |
| `statusLine`       | A status line entry of the developer's own | Runs that command instead of `bin/statusline`          |

```json
{
  "env": {
    "STATUSLINE_HIDE": "rules,activity",
    "STATUSLINE_THEME": "light"
  }
}
```

The renderer reads the `env` blocks of the user, project and local settings files itself, lowest
precedence first, and the process environment overrides all three. It reads them because the Claude
Code documentation does not say whether a status line command inherits the settings `env`. The panel
mod reads the `env` setting as Claude Code resolves it, and no file of its own.

### Hiding Rows

`STATUSLINE_HIDE` takes the names below. The table lists exactly the members of `StatuslineRows` in
`tooling/agents/src/plugins/statusline/lib/toggles.mts`, the one declaration of the names, and
`tooling/agents/tests/plugins/statusline/docs.test.mts` fails when the two differ:

| Name        | Row it sits on                  | What hiding it leaves out                        |
| ----------- | ------------------------------- | ------------------------------------------------ |
| `model`     | Identity row                    | The model                                        |
| `checkout`  | Identity row                    | The main checkout or worktree                    |
| `branch`    | Identity row                    | The branch                                       |
| `git`       | Identity row                    | The changed files, unpushed commits and upstream |
| `pr`        | Activity row                    | The pull request                                 |
| `activity`  | Activity row                    | The whole activity row                           |
| `rules`     | Primary and distinct rules rows | Both rules rows and the subagents line           |
| `decisions` | Indicators row                  | The decisions indicator                          |
| `unsaved`   | Indicators row                  | The unsaved indicator                            |

### Turning the Status Line Off

Two switches turn parts of the status line off, and only `STATUSLINE` removes the terminal line:

| Switch                                           | Terminal status line | Activity hooks | Panel mod |
| ------------------------------------------------ | -------------------- | -------------- | --------- |
| `STATUSLINE` set to `off` in `env`               | Removed              | Kept           | Cleared   |
| `"statusline@larder": false` in `enabledPlugins` | Kept                 | Removed        | Removed   |

Disabling the plugin leaves the committed `statusLine` entry in place, so the terminal line still
renders, with an activity row no hook updates. To remove the status line, set `STATUSLINE`:

```json
{
  "env": {
    "STATUSLINE": "off"
  }
}
```

## The VS Code Panel

The Claude Code documentation for the `statusLine` setting does not state that it renders in the VS
Code chat panel, so the panel mod shows the two indicators there through its engine's `ui.status`
call. It sets the text only when the session draws on VS Code and on no terminal, so the indicators
never appear twice. The panel cuts a mod's status line at two rows or 200 characters, which is why
the mod carries the indicators alone, as plain text with no gray and no color. It refreshes when the
session starts, after each tool call and when each turn completes.

## Trying a Branch's Copy of the Plugin

A session in a worktree runs the renderer from its own branch and the rest of the plugin from the
main checkout, so a branch's changes to the plugin reach no session until the session loads the
plugin from the branch's folder. The committed settings enable the plugin by name and register the
`larder` marketplace as the directory `./tooling/agents`. Claude Code resolves a relative directory
marketplace path against the repository's main checkout, even from a worktree, so the activity hooks
and the panel mod come from the main checkout's copy. A branch's changes to them reach no session
through the settings until the branch is merged and the main checkout carries them. The `statusLine`
command is different, because it resolves the session's own checkout:

| Part                        | Copy a worktree session runs | Why                                                     |
| --------------------------- | ---------------------------- | ------------------------------------------------------- |
| Renderer (`bin/statusline`) | The worktree's               | The command resolves the session's own checkout         |
| Activity hooks              | The main checkout's          | The marketplace path resolves against the main checkout |
| Panel mod                   | The main checkout's          | The marketplace path resolves against the main checkout |

### Starting a Session With the Branch's Copy

To run a branch's copy of the activity hooks and the panel mod, start the session with the plugin
folder, from the worktree's root:

```bash
claude --plugin-dir tooling/agents/src/plugins/statusline
```

The command `/reload-plugins` applies a plugin enabled or edited after the session started. It
cannot load a folder that no marketplace lists, so a branch's copy is loaded with the flag when the
session starts.

### Loading the Folder Without the Flag

The variable `CLAUDE_CODE_PLUGIN_DIRS` loads plugin folders without the flag, and the repository
cannot set it. Claude Code ignores the variable in a project or a local settings file, so no file in
the checkout can make the loading automatic. Three routes load the folder instead:

- **The shell environment**: the variable is exported before `claude` starts
- **The flag**: `--plugin-dir` names the folder for one session
- **The `env` block of the developer's user-level settings**: the variable then reaches every
  project on the machine, so setting it there is the developer's own choice

### Trying the Copy in the VS Code Panel

The VS Code chat panel loads the branch's copy only when the extension is launched with
`CLAUDE_CODE_PLUGIN_DIRS` in its environment. Set the variable in a user-level settings `env` entry,
or start VS Code from a shell that exports it. The panel mod then appears after one message in a new
chat.

## State and Caches

The status line keeps all of its state under `.store/.data.local/statusline/` in the checkout, its
caches in that folder and the decision counts in a `decisions/` folder inside it. A missing cache is
rebuilt, and a missing decisions file reads as zero decisions. A decisions file that does not parse
shows `open decisions: ?`, which a missing file never does:

| File                                           | Holds                                        | Written by         |
| ---------------------------------------------- | -------------------------------------------- | ------------------ |
| `decisions/<session>.json`                     | The decision counts                          | The session        |
| `claude-statusline-pr-<key>`                   | The pull request lookup for a branch         | The renderer       |
| `claude-statusline-rules-<session>.json`       | Each transcript's rule files and byte offset | The renderer       |
| `claude-rules-<session>.md`                    | The report the rules rows link to            | The renderer       |
| `claude-uncommitted-<key>.md` and its `.stamp` | The diff the git state links to              | The renderer       |
| `claude-unpushed-<key>.md`                     | The log the git state links to               | The renderer       |
| `claude-activity-<session>`                    | The tool the session is running              | The activity hooks |

<!-- illustrative-paths: .store/.data.local/statusline/decisions .claude/settings.local.json -->
