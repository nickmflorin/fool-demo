<!-- Rule-sync: e034add812b4 -->

# The Script (code = `script`, path = `script`)

A script is a file that runs as a command, wherever it sits: a module in any `scripts/` directory
that a manifest script, a `bin`, a hook registration or a person runs, and any other module that
runs itself through a shebang or an `import.meta.main` branch. The leaf attaches to every script
file, because whether a file runs is a fact about it rather than about its folder, and a list of
folders misses the command that lives outside them. It does not reach a test file: a `*.test.*` or
`*.spec.*` file is outside it.

A leaf is a place in the taxonomy [Applications](./index.md) draws where a block can attach. The
same page defines the terms every leaf states: the trigger that earns a standalone what
(`public-surface` or `why-bound`), the radius a why must clear (`repository`), and the position the
reader meets the declaration from, which decides how its block opens. A leaf's two thresholds
together are its coordinates.

A script is a leaf beside [The File](./file.md) rather than beneath it, because the two sit at
opposite coordinates: a file's block is `why-bound`, and a script's is required. The difference is
the reader. Someone opening an ordinary module has its name, its path and every line of it, so a
summary of what it does restates what they are looking at. Someone about to run a command has none
of that. They have a script name in a manifest, a line in a runbook or a failing CI step, and what
they need is what running it does, what it takes, and how it is invoked. None of that is visible
without reading the body, and a flag's meaning is usually buried in a parser. The block at the top
of the file is where they look, and the one place that answer can live beside the code it describes.

A module a script imports (a shared CLI helper, a library the command composes) is not a script,
because nobody runs it. It is `file`, and keeps that leaf's thresholds.

- **What**: `public-surface`. The reader runs the command without opening it, so the what stands
  alone however well the file is named.
- **Why**: `repository`, about the command as a whole: the external system it talks to, the failure
  it guards against, the reason it is run by hand rather than by CI
- **Reader**: someone about to run the command (at a terminal, in a manifest, in a CI step) who
  needs what it does, what it takes and how to invoke it, and has not opened the file
- **Opening**: the **agent** vantage, a predicate saying what running the command does: `Checks`,
  `Generates`, `Restores`, `Publishes`
- **Arguments**: a command taking any flag or positional argument lists every one after the
  description, under a paragraph reading `Arguments:`, as a bulleted list with one item per
  argument: the argument in backticks, a colon, and what supplying it does. The list is bulleted
  rather than numbered, unlike the discrete sets [What a Block Says](../content.md) numbers: a
  reader scans it for the flag they are holding, and the items have no order to number. A command
  taking none has no list, and the absence says so.
- **Tags**: `@example`, required, one per invocation, each showing the command as it is run (the
  root script, `yarn workspace <name> <script>`, or a `bin`) and never `node <path>` unless no
  script runs it. Every argument appears in at least one example, so a reader can copy a working
  line rather than assemble one from the list. The block carries no other tag.
- **Never**: how the command works inside (what it reads first, how it loops, what it writes in
  which order), which the body states and the reader running it does not need; and a history of the
  file

The block sits directly below the shebang line where the file has one, and above the first import.
It replaces any `/* */` header the file carries, which
[Comments and Deferred Work](../../comments.md) already bans in a node file: a header in comment
syntax is a doc written in the wrong shape, and it is invisible to every tool that reads JSDoc.

An example shows the invocation a person actually types, which is a script name, not a file path.
[Workspace Contents](../../../../../monorepo/structure/layout.md) keeps a command from being run by
its path from outside its package, so a `node tooling/…/src/scripts/…` line in the block teaches
exactly the invocation the layout rules out, and it goes stale the first time the file moves.

A shell script cannot carry JSDoc, and it gets the same shape in the comment syntax it has: the
description, the `Arguments:` list where there are arguments, and a `Usage:` paragraph with one
invocation per line, directly below the shebang.

```typescript
// Correct: what running it does, every argument, and one example per way it is invoked.
/**
 * Checks that every compiled library a workspace depends on has been built.
 *
 * Arguments:
 * - `<workspace>`: limits the check to the compiled libraries that workspace depends on.
 *
 * @example
 * yarn libs:check
 *
 * @example
 * yarn workspace @tooling/monorepo libs:check api
 */
import { existsSync } from 'node:fs';
```

```typescript
// Disallowed: a bare-block header, a how in place of a what, and an invocation by path.
/* Walks the workspace graph from the named workspace, collects every compiled dependency and stats
   its dist/ directory.

     node tooling/monorepo/src/workspaces/validation/check-libs/exec.mts api */
import { existsSync } from 'node:fs';
```

```bash
# Correct: a shell script takes no arguments here, so it has no list, and its usage is one line.
#!/usr/bin/env bash
# Deploys the vLLM benchmark service to Cloud Run, from the settings in config.json beside it.
#
# The weights are served from a Cloud Storage volume mount, because a download at boot lands in the
# instance's in-memory filesystem and exceeds its 32Gi limit.
#
# Usage:
#   packages/agents/scanner/scripts/llm-bench/deploy-vllm.sh
```

```bash
# Disallowed: the description and the why are there and the usage is not, so a reader assembles
# the invocation from wherever the file happens to sit.
#!/usr/bin/env bash
# Deploys the vLLM benchmark service to Cloud Run, from the settings in config.json beside it.
#
# The weights are served from a Cloud Storage volume mount, because a download at boot lands in the
# instance's in-memory filesystem and exceeds its 32Gi limit.
```
