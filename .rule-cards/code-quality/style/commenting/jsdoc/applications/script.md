<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/applications/script.md by `yarn rules:build` — edit the library file, never this one. Rule body: e034add812b4 -->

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

- **Every script carries a block at the top, directly below its shebang line where it has one and above the first import, and the block replaces any `/* */` header the file carried.**
- **The what threshold is `public-surface`.**
- **The why radius is `repository`, about the command as a whole (the external system it talks to, the failure it guards against, the reason it is run by hand rather than by CI).**
- **The opening is the agent vantage, a predicate saying what running the command does: `Checks`, `Generates`, `Restores`, `Publishes`.**
- **A command taking any flag or positional argument lists every one after the description, under a paragraph reading `Arguments:`, as a bulleted list with one item per argument: the argument in backticks (`` `--fix` ``, `` `<workspace>` ``), a colon, and what supplying it does.**
- **The list is bulleted, never numbered.**
- **A command taking none has no list.**
- **The block takes the `@example` tag, required, one per invocation, each showing the command as it is run (the root script, `yarn workspace <name> <script>`, or a `bin`) and never `node <path>` unless no script runs it.**
- **Every argument appears in at least one example.**
- **No tag other than `@example` is written.**
- **Never write how the command works inside (what it reads first, how it loops, what it writes in which order), which the body states, nor a history of the file.**
- **A shell script takes the same shape as a `#` comment directly below its shebang: the description, the `Arguments:` list where there are arguments, and a `Usage:` paragraph holding one invocation per line.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/script.md
