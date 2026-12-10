# Commands

This page describes what sits behind the `@tooling/monorepo` commands whose behavior reaches past
the one-line comment [@tooling/monorepo](./index.md) gives each of them: who runs each one, what it
decides and what it leaves alone.

## Commands With Behavior Beyond Their Names

Each command is the `exec.mts` of one entry folder behind a workspace script of the same name, and
the ones with a root script are run through it. Seven of them carry behavior a reader needs before
opening the entry folder, and this page describes them in this order:

1. **dev:guard**: runs an app's dev server and refuses a second one for the same app
2. **env:ensure**: stops a workspace's dev start without a `.env`, or creates it
3. **node:check**: fails when the running Node is below the `engines.node` floor
4. **libs:check**: names each compiled library whose `dist/` is missing or stale
5. **libs:compile**: compiles the compiled libraries in scope that are unbuilt, stale or downstream
   of a recompiled one
6. **images:check**: holds each image and deploy trigger to the workspace manifests
7. **ci:check**: reports a `:check` script that no workflow runs

### dev:guard

`dev:guard` runs an app's dev server, given the app's workspace name and the dev server's command,
and it is how the api's `start`, `start:dev` and `start:debug` and the `dev` script of kitchen,
cookbook and pantry-console start.

It refuses to start while another dev server for the same app is running, from any checkout, because
every checkout serves an app on the same fixed port, which the identity provider redirects back to.
Setting `LARDER_DEV_REPLACE=1` stops the running dev server and starts the new one in its place. How
the lock is held is documented on `holder.mts` of the `guard-dev-server` entry folder.

### env:ensure

`env:ensure` takes a workspace name and checks that the workspace has a `.env`. With the file
present it does nothing. Without it, the command prints the exact command that creates it and exits
1, so a dev start stops there instead of booting with no configuration. The api's `start:dev` runs
it before starting its dev server, and its `env:scaffold` script runs it with `--scaffold`.

```bash
yarn workspace @tooling/monorepo env:ensure <workspace> [--scaffold] [--map <file>:<FROM>=<TO>]...
```

The flags change what happens when `.env` is missing:

- **`--scaffold`**: copies the workspace's `.env.example` to `.env`, never overwriting an existing
  file. It generates no secrets, because several placeholders must equal values in other files.
- **`--map <file>:<FROM>=<TO>`**: sets `TO` in the new file from `FROM` in a repository-relative
  file. The api passes `--map docker/.env:LARDER_POSTGRES_PORT=DB_PORT`, so a moved Postgres host
  port reaches the api.

### node:check

`node:check` fails when the running Node is below the floor the root manifest declares as
`engines.node`, and names `nvm install 24` as the fix. The root `postinstall` runs it first, so an
install on a Node that would load the repository's commands and run none of them fails instead. Yarn
itself ignores `engines`, which is why the check exists. It reads the floor through
`node/floor.mts`, the same module the SessionStart hook, the local-verifying skill and the worktree
seed script import as `@tooling/monorepo/node/floor`; the last two move a run below the floor onto
the Node `.nvmrc` pins.

### libs:check

`libs:check` names each compiled library whose `dist/` is missing, was compiled from other sources
than its `src/` holds now, or holds a compiled module, declaration or source map of a source that no
longer exists, and builds nothing. It compares those sources and the build-info files with the
[source stamp](../../../workflows/git-hooks/checkout-upkeep.md#the-source-stamp) that
[`libs:compile`](#libscompile) writes, so a `dist/` with no stamp is stale too. Three callers run
it:

- **The root scripts**: `dev`, `typecheck`, `test` and `test:cov` open with it.
- **The check runner**: the one in `@tooling/agents` scopes it to the affected workspaces.
- **The api and the item evaluation CLI**: each runs it from inside its own scripts with its own
  workspace name, through `yarn workspace @tooling/monorepo libs:check`, since Yarn resolves a
  colon-named script from inside another workspace only while exactly one manifest declares it.

`workspaces:check` reports a workspace script that runs `yarn <name>` for a colon-named script it
does not declare itself.

### libs:compile

The command `libs:check` sends a developer to is `libs:compile:fast`, the fast form of
`libs:compile`. `libs:compile` takes `[--all | --only] [<workspace>…]` and runs the `compile` script
of each library it selects, while `libs:compile:fast` runs `compile:fast` instead. After each
compile that succeeds, either command writes the library's source stamp, which a library's own
compile script does not write. Each run is decided as follows:

- **Scope**: with no workspace named, every compiled library another workspace consumes. A named
  workspace contributes every compiled library it depends on, and itself when it is one, so
  `yarn libs:compile:fast api` covers the compiled libraries the api depends on, and a named
  compiled library covers itself and its own compiled dependencies.
- **Selection**: a library in scope whose `dist/` is missing or stale, and every library in scope
  that compiles against one that the run recompiles or whose output changed after the library was
  compiled, which the run reports as "A dependency was rebuilt after it". `--all` selects every
  library in scope.
- **Named libraries alone**: `--only` selects the libraries the scopes name, built ones included,
  and none of their dependencies, and refuses a name that is no compiled library. Each named library
  is rebuilt in full where a run without `--only` would rebuild it.
- **Dependencies under `--only`**: the run compiles nothing where a named library has a compiled
  dependency that is unbuilt or stale and is not named too, and it prints those dependencies with
  the command that compiles them. The option serves a caller that orders the dependencies itself and
  compiles one library at a time.
- **Cleanup**: a stale library is rebuilt in full, with its build-info files removed before the
  compile. Before a selected library compiles, the run removes the compiled modules, declarations
  and source maps its `dist/` holds for a source that no longer exists, and the build-info with
  them, so that library is rebuilt in full.
- **Order**: each library follows the compiled dependencies that the same run compiles. A library
  prebuild that a compile script chains ahead of itself is left out of the run.

The command prints one line per library it compiles, naming the reason, and one muted count of the
libraries in scope that are already built from their current sources. Under `--all` it prints
neither, and under `--only` a named library with no reason of its own gets no line and no count is
printed. Where the command selects no library, it prints a single line saying so. `--list` prints
the scope on one line and compiles nothing, which is how the `build-libs` CI action learns which
caches to restore.

### images:check

`images:check` holds each image workspace's Dockerfile and each `cloudbuild.trigger.yaml` under
`deploy/` to the workspace manifests: a dependency is declared once in a manifest and restated in
the image and the trigger, and the check reports each restatement that is missing.

Some workspaces are held to less than the full restatement:

- **A product workspace taken only as a devDependency**, such as `@larder/node-lib`, is held to its
  manifest `COPY` alone: the image installs it and never compiles it, so it takes no source `COPY`
  and no trigger entry.
- **A product workspace reached only through a just-in-time package** is held to its manifest `COPY`
  alone, because the consumer's bundler reads only the modules it imports from that package.
- **The tooling workspaces** are checked per stage for the manifest `COPY` only, because
  `yarn workspaces focus` resolves the whole `workspace:*` graph before it installs any of it and a
  stage starts from its own base image.

The findings the check already reports on `main` are listed by key in `PendingImageFindings` in
`tooling/monorepo/src/config/image-findings.mts` and held back; the list only shrinks.

### ci:check

`ci:check` holds
[CI Runs a Superset of What Runs Locally](../../../../practices/monorepo/guardrails/ci-superset.md).
It reads every script whose name ends in `:check`, in the root manifest and in every workspace's,
and reports one that no `run` step of a workflow or composite action under `.github/` runs, in a
step whose failure fails its job. What counts as running a check is documented in the
`validate-ci-checks` entry folder's `main.mts`. `EquivalentCiCommands`, in `config/ci.mts`, records
the command CI runs a checker under where that is not the check's own script, and `PendingCiChecks`
beside it lists the checks no workflow runs yet. That list only shrinks, and it is empty.
