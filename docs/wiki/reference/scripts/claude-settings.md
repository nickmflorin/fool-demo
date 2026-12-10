# Claude Settings Scripts

Claude Code merges `.claude/settings.json` with the per-machine `.claude/settings.local.json` key by
key and reads an `env` value as a bare string, so it accepts a hook mode the hook does not know. One
script holds both files to the repository's own grammar.

## `settings:check`

The script checks `.claude/settings.json` on three counts, and fails when any of them finds a
problem:

1. **Its `env` block**, against the override registry in `tooling/monorepo/src/config/settings.mts`:
   every mode and policy variable is present at the default its hook runs, no value is outside its
   set, no name inside the repository's namespace is unregistered, and no test-isolation path
   override is committed
2. **Its hook registrations**: each command takes the shape that resolves the checkout from git,
   exits zero where the checkout lacks the script and hands back the script's own exit code, a
   command that runs the hook runner names a hook the hook registry declares, and the script it
   names exists in this checkout
3. **Its `worktree.sparsePaths`**, which it refuses, because the repository's tools read the disk as
   a full checkout holds it and a sparse worktree reports what it left off as missing

```bash
yarn settings:check
```

It writes nothing, and it collects every problem before it exits rather than stopping at the first.
Each problem is printed under the count it failed, naming the variable or the registration and the
kind of mistake: `invalid`, `unrecognized`, `missing` or `drifted` for a variable, `absent`,
`unknown-hook` or `unresolved` for a registration, and `sparse` for the worktree setting. Any
problem exits non-zero. A clean run prints how many variables it checked and how many hook
registrations the file carries.

The same run reads `.claude/settings.local.json`, the per-machine layer, and reports an invalid or
unrecognized variable there, or a file it cannot read, beneath the verdict. A local problem never
changes the exit code.

The module also runs at `SessionStart` with `--session`, over the committed file's `env` block
merged with `.claude/settings.local.json` and over the committed hook registrations. That run always
exits zero, a settings file it cannot read included, so a malformed per-machine override is put in
front of the session that opened with it rather than failing it. The grammar it checks is
[Hook Overrides](../ai/settings/hooks/overrides.md).
