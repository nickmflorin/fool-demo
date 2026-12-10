# The Contract Every Hook Keeps

A hook is a script the harness runs at one event with a JSON payload on stdin, and it answers on
stdout in the harness's JSON contract or says nothing. Every hook in this repository keeps one
contract, whose parts are these:

1. **Failing Open**: a hook that fails lets the session carry on
2. **Registered Variables**: a hook reads its settings through variables the override registry holds
3. **A Registered Timeout**: every registration names how long its hook may run
4. **The Session's Checkout**: a hook runs from the checkout the session is in

## Failing Open

A hook that meets a malformed payload, a missing binary, a checker that cannot load or a crash exits
0, silently or with a note on stderr, unless
[the last commit's copy answers for it](runner.md#running-a-failed-hook-from-the-last-commit). A
hook that throws exits 1, which the harness reports as a hook error on every turn while the check it
exists for never runs, so silence is always the safer failure. Some exceptions are deliberate:

- **A `Stop` hold**: a `Stop` hook holding the turn on findings is working as designed rather than
  failing
- **A worktree hold**: a worktree that cannot resolve a hook's packages itself is covered by
  [The Worktree Hold](runner.md#the-worktree-hold)
- **A runner failure**: where the runner itself cannot run the hook, as when one of its modules does
  not load, and the last commit's copy does not answer, the process exits 1
- **An agent's guard**: a hook an agent definition registers refuses the call with exit 2 where it
  fails at `PreToolUse` and the last commit's copy does not answer, as
  [The Registrations](index.md#the-registrations) covers

## Registered Variables

A hook reads only registered variables from the `env` block the settings carry: its mode or policy,
its state directory, or both, as the `change-scope` and `local-verifying-gate` hooks do. Every such
variable is in the override registry at `tooling/monorepo/src/config/settings.mts`, and a test scans
the modules under `tooling/agents/src/` for `process.env.NAME` reads and fails on an unregistered
one, passing only the variables the harness, the system or the package manager sets.

The sentinel-reset hook reads more than its own: every state directory the registry marks
`resetsOnCompaction`, through the registry rather than by name, so a reminder hook added later is
reset without editing it, and beside them the one policy that decides what the reset keeps. The
check runner also reads `CHECKS` and `CHECKS_LOCAL_CONFIG`, which belong to the check schedule
rather than the override registry.

## A Registered Timeout

The harness's default for a command hook is 600 seconds on most events, which is far too long to
hold a tool call or a turn on, so every registration names a smaller one. A hook that overruns it is
cancelled and produces no decision, which is the fail-open outcome again. Two registered events
default lower: `UserPromptSubmit` to 30 seconds, and `SessionEnd`, whose hooks share a 1.5 second
budget that the highest `timeout` registered raises, up to 60 seconds.

## The Session's Checkout

A hook runs from the checkout the session is in, which the registration resolves rather than the
harness. `$CLAUDE_PROJECT_DIR` is pinned to the directory the session started in and never follows
Claude into a worktree, where the payload's `cwd` does, so a registration naming it would run the
launch checkout's copy of a hook against a worktree's settings, and would fail outright for a hook
the launch checkout does not have yet. [The Shape Every Registration Takes](registration-shape.md)
resolves the checkout from git instead. Which checkout a **file** is in is a different question, and
a hook still answers it from the payload through `tooling/github/src/checkouts/roots.mts`.
