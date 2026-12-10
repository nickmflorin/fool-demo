# The Hook Runner

<!-- illustrative-paths: .cache/hook-fallback .store/.data.local/hooks/failures.jsonl -->

Every hook is a function. Its module, `hooks/<name>/hook.mts` in the module whose subject it acts
on, exports `hook`, which takes the payload and a context and returns its answer, written on the
terms `docs/wiki/practices/monorepo/scripts.md` states. One runner,
`tooling/agents/src/hooks/exec.mts`, takes the hook's identifier as its argument and owns stdin, the
mode, the answer, the exit code and failing open; the identifier's registry entry is in
`tooling/monorepo/src/config/hooks.mts` and its loader in `tooling/agents/src/hooks/loaders.mts`.
Two hooks are scripts that their registrations run with a flag instead of through the runner:
`setup-worktree/exec.mts --hook` and `validate-settings/exec.mts --session`.

At load, `exec.mts` imports only Node's built-ins. It turns on Node's module compile cache, so a
later hook process reads the modules it loads next compiled from disk, then reads the payload once
and dynamically loads `entry.mts`, which applies the bulk edit skip or runs the hook in the same
process. A runner module that does not load therefore counts as the hook failing, and so does a
crash that escapes the runner's catch, such as an error thrown from a callback nothing awaits. Such
a crash exits 1 where unanswered, and it gets no second run once the hook has written its answer.

## Several Hooks in One Process

A matcher group that runs more than one hook registers one command, which starts
`tooling/agents/src/hooks/dispatcher.mts` once with every hook's identifier as its own word, in
settings order. A hook that takes arguments joins them to its identifier with a colon, as in
`change-scope:pre-edit`, so each stays one shell word. A group of one hook keeps `exec.mts`, since a
dispatcher saves it no process.

The dispatcher reads the payload once and runs each hook in turn, the same way `exec.mts` runs one:

- **Every hook runs**, even after an earlier one denies, so a hook that counts the calls it sees
  counts a refused one too.
- **A failure stays with its hook.** A hook that throws, or whose modules do not load, is run from
  the last commit on its own, and the hooks after it still run. An agent-registered `PreToolUse`
  hook left unanswered refuses the call with exit 2, as it does under `exec.mts`.
- **The answers merge, never the text.** The `HookAnswers` model takes each hook's structured
  answer: a deny outranks an ask, which outranks an allow, and the winning decision's reasons join
  in settings order; added context, block reasons and system messages join with a blank line.
- **The exit status is 2 where any hook exited 2**, since Claude Code discards the output of a
  blocking exit. Otherwise it is 0 where any hook answered, because Claude Code reads an answer only
  on exit 0, and the first non-zero status where none did.

Where the dispatcher's own modules do not load, it runs itself from the last commit and records one
failure per identifier. Its group's timeout is the sum of its hooks' timeouts, since the hooks run
one after another where separate registrations would run in parallel.

## The Worktree Hold

The runner runs every hook but `missing-install`, whose imports never reach a package, through the
worktree guard. In a managed worktree with no `node_modules`, or where the module's import reaches a
fence stand-in, the hook is held closed rather than failing open, because either way out would run
the guards from the primary checkout or not at all. What the hold does depends on the event and the
call:

| The event    | Exit | Effect                                                                       |
| ------------ | ---- | ---------------------------------------------------------------------------- |
| `PreToolUse` | 2    | The call is blocked, and the reason names the seed command                   |
| `PreToolUse` | 0    | The call is the seed command, with or without `--install`, or `yarn install` |
| Any other    | 1    | A hook error the harness shows; exit 2 would hold `Stop` or discard a prompt |

A main checkout with no install fails open, since holding it would block the install that repairs
it. The guard holds a hook before the runner counts a failure, so a held hook is neither run from
the last commit nor recorded as a failure.

## Running a Failed Hook From the Last Commit

A hook that half-edited code breaks can still answer from the checkout's last commit, `HEAD`. The
runner tries that for a `SyntaxError`, a `ReferenceError`, a `TypeError`, or an error whose code
`HookDefectCodes` in `tooling/monorepo/src/config/hook-fallback.mts` lists, and any other error gets
no second run. The second run is the same hook, with the same arguments and payload, in a child
process that takes its modules under `tooling/` and `packages/node-library/` from that commit:

- **Extracted source**: the runner extracts each commit's source once, into a directory of its own
  under `.cache/hook-fallback/`. A later run touches the directory it reuses, and extracting another
  commit's source removes the other entries there that have gone untouched past a retention period.
- **Module paths**: each module keeps its path in the working tree, and only its text comes from the
  commit
- **Missing files**: a file the commit lacks loads from the working tree, and an import missing from
  the working tree resolves from the commit. A relative import resolves against the importing file,
  and an import by package name resolves through the `exports` of the commit's copy of that
  package's `package.json`. A package outside the extracted source resolves from the working tree
  alone.
- **Runner variables**: the runner sets `HOOK_RUNNER_FALLBACK`, `HOOK_RUNNER_FALLBACK_ROOT` and
  `HOOK_RUNNER_FALLBACK_SNAPSHOT` on the child alone, so none of them is an override variable

The second run counts as answered only when the child reports, on a pipe of its own, both that the
commit's source loaded and that the hook ran with no failure. The stderr lines follow from the
outcome, and the exit status also follows from where the failure arose, inside the hook or in a
runner that cannot run it:

| The second run | The call    | Exit, hook failure | Exit, runner failure | What stderr says                                                                                                                                        |
| -------------- | ----------- | ------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Answered       | Any         | The second run's   | The second run's     | `<hook> ran from the last commit: <error>`                                                                                                              |
| Unanswered     | Failed open | 0                  | 1                    | `<hook> failed open: <error>`, then `<hook> did not run from the last commit: <why>`                                                                    |
| Unanswered     | Refused     | 2                  | 2                    | `<hook> failed: <error>`, then `<hook> did not run from the last commit: <why>`, then `<hook> did not fail open: it refused the call, because <reason>` |
| Not tried      | Failed open | 0                  | 1                    | `<hook> failed open: <error>`                                                                                                                           |
| Not tried      | Refused     | 2                  | 2                    | `<hook> failed: <error>`, then `<hook> did not fail open: it refused the call, because <reason>`                                                        |

The runner refuses the call only for [an agent's guard](contract.md#failing-open), on the terms
[The Registrations](index.md#the-registrations) gives, and the `<reason>` is that an agent
definition registers the hook.

A second run that was tried goes unanswered in cases such as these:

- The commit's source cannot be extracted, or the child does not load it
- The committed copy fails too, or predates the second run and so reports no answer
- The commit does not register the hook's identifier
- The run reaches its 50-second limit, which a shorter
  [registered timeout](contract.md#a-registered-timeout) preempts by cancelling the hook

### Limits of the Last-Commit Run

The second run does not cover everything an edit in the working tree can break:

- **Runner modules**: `exec.mts` itself must load. The modules that start the second run, such as
  `fallback.mts` and `head-source.mts`, load from the working tree. Where they fail to load, no
  second run happens, that error is on the `did not run from the last commit` line, and the exit
  status is the outcome table's for an unanswered run.
- **Started processes**: a process a hook starts runs the working tree's files

## The Hook Failure Record

The runner appends every failure it sees, whether or not the last commit answered it, to
`.store/.data.local/hooks/failures.jsonl` as one JSON line. The line holds the time, the hook, its
arguments, the first 300 characters of the error and whether the last commit answered. Only the
parent process appends. It appends before any second run, as unanswered, and marks that line in
place once the run answers, so a hook the harness cancels during the run still leaves its line.
