# Proof Runs

Two recordings of the injector, written by `yarn workspace @larder/demo record run`.

## `live-run.jsonl`: a real Claude Code session

The session ran on 2026-12-11 in a sandbox worktree cut from this branch, with no GitHub. It was
started with `LARDER_DEMO=1`, the injector on, and a schedule naming defects by write. It ran three
turns as one session (`--resume`):

1. Add `daysUntilExpiry` to `packages/pantry` with specs, without committing.
2. Finish the change and commit it.
3. Add `isExpiringSoon` on top of it, and commit it.

The session made 31 writes; 7 of them were held at the write gate. The injector planted 10 defects.

| Wanted                                     | Met    | What the events show                                                                                                                                                                                                                                                             |
| ------------------------------------------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A gate hold                                | yes    | 7 `code.written` `held` writes, each with a `check.run` `write-gate` `rules` `failed` ("write held until N rule(s) are read")                                                                                                                                                    |
| A Prettier reformat after a write          | yes    | `format-slip` in `expiry.mts`: `finding.raised` `after-write` `prettier`, then `finding.fixed` `formatter`                                                                                                                                                                       |
| An ESLint finding at Stop fixed by autofix | partly | At Stop, ESLint really did rewrite `expiry.test.mts` (`check.run` "eslint rewrote"), but the rewrite does not say which finding it fixed. The planted `let` was removed by the agent's own next edit before Stop could autofix it. The offline run shows the attributed autofix. |
| An ESLint finding fixed by the agent       | yes    | `eqeqeq` (twice), `no-unused-vars` (twice): `finding.raised` `stop` `eslint`, then `finding.fixed` `agent`                                                                                                                                                                       |
| A CSpell word                              | yes    | 3 `finding.raised` `stop` `cspell`, each fixed by the agent                                                                                                                                                                                                                      |
| A refused commit followed by a passing one | yes    | `floating-promise` in a spec: the commit's typed ESLint refused it (`check.run` `commit` `failed`, `finding.raised` `commit` `no-floating-promises`), the agent fixed it, and the next commit passed                                                                             |

Besides the planted defects, the checks raised one finding the injector did not plant: a `rules`
finding (`code-quality/variable-economy`), recorded with `injected: false`.

The run exposed two bugs in the `misspelling` defect, both fixed on this branch:

- It misspelled an import specifier, which broke the import.
- It used `teh`, which CSpell accepts, so one misspelling reached a commit.

## `offline-run.jsonl`: the real hooks, driven by synthetic payloads

This run pipes PostToolUse and Stop payloads through `tooling/agents/src/hooks/dispatcher.mts`, with
the same hook list `.claude/settings.json` registers. The commit is the real `run-checks at-commit`,
whose output is fed to the activity-log hook.

It shows `format-slip` fixed by the formatter, and `let-const` fixed by autofix at Stop. It shows
`no-unused-vars` and a CSpell word held at Stop and then fixed by the agent. It also shows a commit
refused on a rule finding, followed by a passing one.
