# Commit Messages

This page describes the checks a commit message is held to, where they live in the package, and the
other workspaces that load them.

## What Is Checked

`src/commits/` holds what a commit message is checked with: the reader that finds a co-author
trailer naming an AI coding tool, the trailers the portrait import writes, the commitlint rule built
from the reader, and the `commit-attribution` hook. The Conventional Commit types and the AI coding
tools themselves are declared in `@tooling/monorepo/config/commits`. The root
`commitlint.config.mjs` reads the types from there, and the rule and the predicate that decides
which messages commitlint ignores from `@tooling/github/commits`, and `@tooling/agents` loads the
`commit-attribution` hook from this package by name. A spec holds the type table in the
work-attribution rule to `CommitTypes`.
