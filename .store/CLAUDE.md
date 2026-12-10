# .store

Only `README.md` and this file are tracked here. Everything in `.data.local/` is state a tool
maintains and nobody can rebuild, so never delete, reset or clean it to fix a problem elsewhere.
Each tool keeps its state in a directory of its own, `.data.local/<tool>/`, and the table sets out
what each directory holds and the rule for each concern that touches the data directory:

| Directory or concern | What holds                                                                                                                                                                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `improve/`           | The `improve` plugin's ledger, which only the plugin writes                                                                                                                                                                                                                      |
| `handoffs/`          | One file per handoff, deleted by the pickup that reads it                                                                                                                                                                                                                        |
| `decisions/`         | The decision tables the `ask-me` skill writes and the developer fills in                                                                                                                                                                                                         |
| `statusline/`        | The per-session count of decisions waiting on the developer                                                                                                                                                                                                                      |
| Paths in code        | Tool code never writes a literal path to `.store/.data.local` and reads it from `Paths.store.data` in `@tooling/monorepo/config/paths`; the one exception is the bootstrap in `tooling/github/src/worktrees/seeding/local-corpus.mts`, which a spec keeps equal to the constant  |
| Hooks                | No hook acts on a path under `.store/.data.local/`: the write gate, `change-scope`, `local-corpus-writes` and the check runner skip it by design, a spec in each pins the skip, and a hook added later that acts on the directory breaks that contract with nothing to report it |
| Worktrees            | `.data.local` is a symlink to the main checkout's directory in every worktree, so a write from a worktree reaches the shared copy                                                                                                                                                |
| Anything else        | Nothing else belongs here: rules, skills, hooks and settings stay under `.claude/`, and scratch notes stay outside the repository                                                                                                                                                |
