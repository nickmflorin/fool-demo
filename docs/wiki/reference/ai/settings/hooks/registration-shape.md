# The Shape Every Registration Takes

Every registration is one line, identical apart from the hook's identifier and the arguments after
it:

```bash
r="$(git rev-parse --show-toplevel 2>/dev/null || echo "$CLAUDE_PROJECT_DIR")"; h="$r/tooling/agents/src/hooks/exec.mts"; [ -f "$h" ] && exec node "$h" local-verifying-gate || exit 0
```

A group of several hooks names `dispatcher.mts` in place of `exec.mts` and lists every hook's
identifier after it, each with its arguments joined by a colon, as
[the runner](runner.md#several-hooks-in-one-process) sets out. The settings check reads each word as
the registration it stands for.

Each of the three parts earns its place:

- **`git rev-parse --show-toplevel`** returns the root of the checkout the hook is running in, from
  any depth inside it, so a session that has moved into a worktree runs that worktree's hooks and a
  session that has moved into a subdirectory still finds them. `$CLAUDE_PROJECT_DIR` is the fallback
  for a working directory outside any checkout, which is what the harness falls back to when the
  directory a session started in has been removed.
- **`exec`** replaces the shell, so the hook's own exit code reaches the harness. Without it a hook
  that blocks with a `2` would be reported as a shell exiting `0`.
- **`[ -f "$h" ]`** makes a script this checkout does not carry exit `0` and say nothing. A missing
  script otherwise exits `127`, which the harness reports on every turn while the check silently
  never runs, which is the failure the fail-open contract exists to prevent.

## A Registration Lands With Its Script

The third part is what a branch adding or renaming a hook depends on. A registration lands with the
script in the same commit, but a checkout that does not have that commit yet reads the registration
from its own settings and finds nothing to run; exiting `0` is the honest answer there.

## A Hook That Depends on a Second Registration

A hook whose behavior depends on a second registration carries a check for it as well. The harness
reads project settings from the session's primary working directory, which moves with `/cd` and into
a worktree the session enters, so the registrations and the scripts the `git rev-parse` resolves
normally come from the same checkout; a worktree session started from the desktop app is the
exception, and reads its project settings from the main checkout's root.

### The Write-Scope Gate's Recorder Check

The write-scope gate, which is released by the recorder registered at `PostToolUse`, holds nothing
once it finds the recorder missing. It reads these settings files:

- **`~/.claude/settings.json`**: the user's file
- **`.claude/settings.json`**: read under the checkout holding the payload's `cwd`, under
  `$CLAUDE_PROJECT_DIR` where the payload carries no `cwd`, or under the file's own checkout where
  neither is available
- **`.claude/settings.local.json`**: read from the primary checkout of that checkout's clone, which
  is the first entry of `git worktree list --porcelain`, because a local file exists only in the
  primary checkout and a worktree holds at most a seeded link or copy of it; where git cannot list
  the worktrees, it reads the local file from the checkout itself

The recorder is missing where none of these registers it and at least one of the committed and local
files could be read. The alternative is a gate that holds a write nothing can release.

### The Desktop-App Limit

The desktop-app case is a known limit. Its session loads `.claude/settings.json` from the main
checkout's root, while the gate reads that file from the worktree holding the payload's `cwd`, so
where the worktree's branch registers the recorder differently from the main checkout's, the gate
can find a recorder the session never loaded, or miss one it did.

## What the Settings Check Enforces

`yarn settings:check` enforces all of it.
`tooling/agents/src/settings/validation/validate-settings/exec.mts` matches every registration
against this shape and reports one written any other way as `unresolved`, then checks that the
script each one names exists in the checkout being validated and reports an `absent` one, so a typo
in a path fails CI rather than silently disabling a gate.
