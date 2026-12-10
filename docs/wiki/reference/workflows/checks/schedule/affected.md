# What the Affected Scope Reaches

This page describes what the `affected` scope of the [Check Schedule](index.md#the-scope) reaches:
how a changed file is traced to the workspaces whose checks it runs, and where the two commands that
trace it differ.

The `affected` scope is the local-verifying skill's selection, read through its `reached` command,
and a check that takes it runs where a workspace it covers is among those `reached` lists. Only
`api-structure` can take it in practice, by a machine's choice. `typecheck` and `test` admit it and
never read it: each hands its work to local-verifying's `families` command, which plans the
typechecks and suites from the skill's selection and skips any the ledger holds a pass for.

Both commands trace a changed file the same way in the ordinary case. It reaches its own workspace
and each workspace with a file that imports it, directly or through other files, rather than every
workspace the manifests declare as depending on its owner. A spec file reaches its own workspace
alone, even a deleted one, because no workspace imports a spec. Other cases are traced otherwise:

- **A compiled library's file**: its consumers import the build output, so it reaches each dependent
  whose import graph reaches the declaration file the build emitted for it, and every dependent the
  manifests name where no emitted file is on disk
- **A deleted file**: no import resolves to it any longer, so it reaches every dependent the
  manifests name
- **A file a suite reads from disk**: a change under `.claude/` or to `CLAUDE.md` reaches
  `@tooling/agents`

The two commands differ in the change they read and in three kinds of change:

| Command    | Read for               | At a commit                      | At a push  | A comment-only change           | A documentation edit                                 | A root manifest                                                                             |
| ---------- | ---------------------- | -------------------------------- | ---------- | ------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `reached`  | The `affected` scope   | The staged files, against `HEAD` | The branch | The owner and its suite readers | The owner and its suite readers                      | Every workspace                                                                             |
| `families` | `typecheck` and `test` | The staged files, against `HEAD` | The branch | Nothing                         | The owner, typecheck included, and its suite readers | Every workspace, where what resolves moved, with each suite nothing else reaches left to CI |

At a commit both commands read the staged files against `HEAD`, through their `--index` flag. At a
push, and on request, both measure the working tree against its merge base with `origin/main`. A
file's suite readers are the workspaces whose suites read it from disk, and a root manifest is
`package.json`, `yarn.lock` or `.yarnrc.yml`.

CI selects its own jobs through `tooling/github/src/affected/scripts/affected/exec.mts`, which no
local check runs. It reads the manifest graph, and narrows a comment-only change or a documentation
edit to the workspace that owns the file and the file's suite readers. The local-verifying selection
starts each changed file from the same manifest graph, through `affectedWorkspaces` in
`tooling/github/src/affected/reach.mts`, and keeps only the dependents the import graph reaches. For
a spec inside a workspace, CI also starts no image build and no root check.

The validators admit `unfiltered` alone because each costs a few seconds, and a path filter over
them never stays precise: one that misses an input skips a check that would have failed.
