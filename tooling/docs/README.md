# @tooling/docs

This package holds the generators and validators whose subject is the documentation tree: the
codebase index and the generated-page writer, the docs-structure and transitional-region checks, the
checks that hold a page restating a declaration to it, and the architecture diagram and design-token
exports the wiki and the design assets carry.

A module belongs here when it validates or generates something under `docs/`, whatever it reads to
do so. The exception is a module whose subject is a rule, a skill or a hook, which `@tooling/agents`
owns. A rule's own content lives in `.rule-library/` and is read directly rather than generated.

What it holds and how each part works is
[Reference → @tooling/docs](../../docs/wiki/reference/workspaces/tooling/docs/index.md).
