# Git and gh

This page describes how the repository's modules run `git` and `gh`, which modules read what the two
report, how another workspace imports them, and which modules run git without the shared runner.

## One Runner

Every module in the repository that runs `git` or `gh` runs it through `src/git/runner.mts`, apart
from those _Git Without the Runner_ names, and everything else imports this package rather than
carrying a runner of its own. `src/git/` holds the runner beside the modules that read what git
reports, such as what a branch changed, the files and blobs at a ref, and the git calls a shell
command runs.

Three modules outside `src/git/` answer the neighboring questions:

- **`src/checkouts/roots.mts`**: says which checkout a path is in
- **`src/pull-requests/references.mts`**: says which branch a pull request targets
- **`src/api/gh-commands.mts`**: reads a shell command's `gh` calls

Each exported function in `src/git/` and in the three modules carries its own JSDoc saying what it
answers.

## Importing the Modules

The `exports` map names each subpath and holds no wildcard. A module another workspace imports is
reached at its folder, `@tooling/github/<module>`, through the folder's `index.mts`, and a file or a
hook a consumer needs on its own keeps an entry of its own, such as `@tooling/github/git/runner` or
`@tooling/github/worktrees/hooks/worktree-isolation/hook`.

```typescript
// tooling/prettier/src/run-prettier.mts
// Correct: the package's name, through the git module's entry in its exports map.
import { entriesOf, isLocalPath, localFiles } from '@tooling/github/git';

// Disallowed: a relative path into another package, which the workspace boundary rule reports.
import { entriesOf, isLocalPath, localFiles } from '../../github/src/git/index.mts';
```

`runner.mts` imports nothing but `node:*` builtins, and `src/checkouts/roots.mts` nothing but those
and the runner, so `affected` can reach the runner by relative path. `files.mts` also imports
`@tooling/lib/local-files`.

## Testing Against Git

`src/testing/` holds the modules a spec uses to run against git or in place of it, each published as
`@tooling/github/testing/<module>`:

- **`scratch-repo`**: the throwaway checkout an integration spec runs real git in, built on
  `withScratchDir` from `@tooling/testing`. Integration specs import it alone, because a unit spec
  starts no process.
- **`fake-git`**: the scripted runner a spec answers git and gh calls with instead of running them.
  A spec puts its `FakeGit` in the runner's place by creating it inside `vi.hoisted` and returning
  `runnerModule(original)` from `vi.mock('@tooling/github/git/runner', …)`. `runCommand()` adapts
  the fake to the `RunCommand` a `Repository` takes, and `resetBeforeEach(setup?)` registers the
  reset, and any extra scripting, in a `beforeEach`.
- **`fake-outgoing`**: scripts the outgoing flow, the changes hidden in a stash while a commit or a
  push is checked, onto a `FakeGit`.
- **`stub-checkout`**: `withStubCheckout`, which hands a spec a checkout's root without running git,
  a scratch directory whose `.git/HEAD` names a branch, `main` by default.

## Git Without the Runner

Some modules run git without the runner:

- **`@tooling/testing`'s `git-environment.mts`**: asks git which variables address a repository, and
  cannot import the runner because `@tooling/testing` sits below this package
- **`src/worktrees/seeding/`**: runs from the post-checkout hook before the new worktree has a
  `node_modules`, so it loads nothing but `node:*` and modules it imports by relative path, and it
  carries its own git probe
- **`src/worktrees/head-source.mts`**: extracts the last commit's source for
  [a failed hook's second run](../../../ai/settings/hooks/runner.md#running-a-failed-hook-from-the-last-commit),
  and loads nothing but `node:*` at run time
