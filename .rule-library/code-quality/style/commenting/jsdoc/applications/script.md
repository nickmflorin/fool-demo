---
description:
  'JSDoc at the top of a file that runs as a command: what the command does, its arguments, and an
  @example per way it is invoked'
paths:
  - '**/*.<js-ts>'
  - '**/*.sh'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  text: ['jsdoc']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/script.md -->

# The Script (code = `script`, path = `script`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

A script is a file that runs as a command, wherever it sits: a module in any `scripts/` directory
that a manifest script, a `bin`, a hook registration or a person runs, and any other module that
runs itself through a shebang or an `import.meta.main` branch. Every script carries a block at the
top, directly below its shebang line where it has one and above the first import, and the block
replaces any `/* */` header the file carried. A module a script imports (a shared CLI helper, a
library the command composes) is not a script; it is `file`.

- **Every script carries a block at the top, directly below its shebang line where it has one and
  above the first import, and the block replaces any `/* */` header the file carried.**

- **The what threshold is `public-surface`.** The reader runs the command without opening it, so the
  what stands alone however well the file is named.
- **The why radius is `repository`, about the command as a whole (the external system it talks to,
  the failure it guards against, the reason it is run by hand rather than by CI).**
- Reader: someone about to run the command (at a terminal, in a manifest, in a CI step) who needs
  what it does, what it takes and how to invoke it, and has not opened the file
- **The opening is the agent vantage, a predicate saying what running the command does: `Checks`,
  `Generates`, `Restores`, `Publishes`.**
- **A command taking any flag or positional argument lists every one after the description, under a
  paragraph reading `Arguments:`, as a bulleted list with one item per argument: the argument in
  backticks (`` `--fix` ``, `` `<workspace>` ``), a colon, and what supplying it does.**
- **The list is bulleted, never numbered.**
- **A command taking none has no list.**
- **The block takes the `@example` tag, required, one per invocation, each showing the command as it
  is run (the root script, `yarn workspace <name> <script>`, or a `bin`) and never `node <path>`
  unless no script runs it.**
- **Every argument appears in at least one example.**
- **No tag other than `@example` is written.**
- **Never write how the command works inside (what it reads first, how it loops, what it writes in
  which order), which the body states, nor a history of the file.**

- **A shell script takes the same shape as a `#` comment directly below its shebang: the
  description, the `Arguments:` list where there are arguments, and a `Usage:` paragraph holding one
  invocation per line.**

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
