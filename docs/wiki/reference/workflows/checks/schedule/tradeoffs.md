# Check Schedule Trade-Offs

This page describes what a check costs each time it runs, why the defaults of the
[Check Schedule](index.md) sit where they do, and worked configurations a machine can set in its
`checks.config.local.mts` instead. The settings' shape, the checks and the triggers these choices
are made among are on that page, and the postures are on [Check Schedule Runs](runs.md).

## What Each Invocation Costs

Every check pays its own startup per invocation, and a cell that is on after every edit pays it on
every edit. The figures below were observed on 2026-09-12 on a warm machine, and are a dated
measurement rather than a current one: they predate Prettier and the JSDoc check running at `Stop`,
so the at-stop row omits both.

| Invocation                                                   | Cost                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| ESLint `edit-safe` tier, one file in `tooling/eslint`        | 0.8 s, of which nearly all is loading the workspace's config and plugins |
| ESLint `edit-safe` tier, one `.tsx` file in `kitchen/web`    | 1.3 s, the React plugins being the difference                            |
| The whole at-stop pass, 25 changed files across 3 workspaces | 3.0 s, ESLint `program-free` tier plus CSpell over every file            |
| Prettier, one file                                           | under 0.3 s, one parse                                                   |

Three consequences follow from those figures, and each is a reason a default sits where it does:

- **The after-edit ESLint cell is off by default** because a second per edit is paid on every edit
  of every file, and the edit that produced the file is usually not the last edit into it.
- **The cost is startup, not files.** ESLint loads a workspace's flat config and every plugin it
  imports once per workspace, so the at-stop pass over twenty-five files costs about what three
  single-file passes cost. This is why the runner hands ESLint a file list per workspace.
- **The content cache buys the hook nothing.** Each tier writes `.eslintcache.<tier>` in its
  workspace, keyed by content, and the type-aware run writes `.eslintcache.type-aware-typed`. Every
  file the hook names has changed by definition, so the hook's run is all misses; the cache is kept
  because the same scripts serve a human at the keyboard.

## Why an After-Edit `warn` Empties the Stop Pass Rather Than Easing It

Scheduling CSpell at `warn` after an edit and `fix` at `Stop` looks like two chances at the same
finding, and it is not. A finding after an edit arrives beside a file that is open, while the intent
behind the word is fresh, so resolving it is one edit to a line the agent just wrote. By `Stop`
there is then nothing left to hold the turn on.

Where the agent reads the warning and does nothing, `Stop` lists the same words again and is no
easier for the warning having existed. Locality is the whole difference, and the price of it is a
checker's startup, paid on every edit, which _What Each Invocation Costs_ measures. The default
leaves every after-edit cell but Prettier's off for that reason, and a machine that wants the
locality turns one on.

## Why a Check at Several Triggers Is Layered, Not Duplicated

A check on at more than one trigger does a different job at each, in three cases:

- **ESLint after an edit and at `Stop`** runs two different tiers: the guardrail rules on the one
  file, and every program-free rule over the changed set. A sorter reports after an edit, because
  its fix moves lines the next edit was written against, and is fixed at `Stop`.
- **The four file checks at `Stop` and at a commit** are one check twice, and the ledger makes the
  second a no-op for a file the first passed. The commit's run is what reaches a file the session
  committed before `Stop` fired, which `Stop` no longer sees, and a file a Bash command or a person
  wrote, which no session ledger records.
- **Prettier after an edit and at `Stop`** splits the file kinds: markdown is skipped after an edit
  and formatted once the sequence is finished.

## Worked Configurations

Each is a complete `checks.config.local.mts`, naming only the settings that differ from the
defaults; the type it satisfies is imported as [The Settings](index.md#the-settings) shows.

```typescript
export default {
  checks: {
    cspell: { on: { 'at-commit': 'off', 'at-stop': 'off' } },
    eslint: { on: { 'at-commit': 'off', 'at-stop': 'off' } },
    'eslint-typed': { on: { 'at-commit': 'off' } },
    jsdoc: { on: { 'at-commit': 'off', 'at-stop': 'off' } },
    prettier: { on: { 'after-edit': 'off', 'at-commit': 'off', 'at-stop': 'off' } },
  },
} satisfies CheckOverrides;
```

This configuration turns every file check off, and runs automatically only the cells it leaves at
their committed values, which [The Defaults](index.md#the-defaults) lists: the commit's
`api-structure`, `rule-cards` and validator-member cells, and the push's typecheck. The agent still
owes every rule, and nothing catches what it misses until a request or CI.

```typescript
export default {
  checks: {
    cspell: { on: { 'after-edit': 'warn' } },
    eslint: { on: { 'after-edit': 'block' } },
  },
} satisfies CheckOverrides;
```

This configuration catches a finding on the file. After every edit Prettier formats the file,
ESLint's `edit-safe` tier reports on it with nothing rewritten, and unknown words are injected
beside the findings. It pays an ESLint startup per edit.

```typescript
export default {
  checks: {
    test: { on: { 'at-push': 'block' } },
    typecheck: { on: { 'at-push': 'block' } },
    validators: { on: { 'at-commit': 'block' } },
  },
} satisfies CheckOverrides;
```

This configuration checks everything locally. Each commit runs the whole ESLint configuration over
the staged files and every repository validator, and each push typechecks and tests what it reaches,
unless a local-verifying run already covers every pushed commit's tree and `trustLedger` is on.

```typescript
export default {
  checks: { prettier: { on: { 'at-stop': 'block' } } },
  'at-commit': { eslint: 'fix' },
} satisfies CheckOverrides;
```

This file carries two mistakes: Prettier does not admit `block`, and `at-commit` at the top level is
a trigger-first shape the file does not take. Both are reported where the schedule is read, and the
settings keep their committed values.

## Content

### What Belongs Here

This page describes what the schedule's checks cost, the reasoning the defaults turn on, and the
configurations a machine can take in their place.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                            | It goes here instead                                      |
| --------------------------------------------------- | --------------------------------------------------------- |
| The settings, checks, triggers, scopes and defaults | [Check Schedule](index.md)                                |
| The postures and how each kind of file is checked   | [Check Schedule Runs](runs.md)                            |
| The hook switches that are not checks               | [Hook Overrides](../../../ai/settings/hooks/overrides.md) |
