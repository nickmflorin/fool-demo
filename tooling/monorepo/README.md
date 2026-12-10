# @tooling/monorepo

The workspace graph the repository's own tooling reads: the taxonomy every type and sub-type is
declared in, the manifest reader, the structure validators, and the Node floor the root manifest
declares. Its commands also check that every compiled library has been built (`libs:check`) and that
the running Node clears the floor (`node:check`).

A module belongs here when what it **reads** is the workspace graph (the manifests, the taxonomy,
the affected map) and what it checks or writes is not a page under `docs/`. A generator or validator
of a page belongs to `@tooling/docs`, which imports this package's readers by name, so the graph is
still read in one place.

What it holds and how each part works is
[Reference → @tooling/monorepo](../../docs/wiki/reference/workspaces/tooling/monorepo/index.md).
