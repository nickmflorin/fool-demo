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

Each row below counts only findings that a failing `check.run` covers. The recorder used for this
run also emitted `finding.raised` for planted defects that the agent removed before any check
reported them: `teh` in turn 1, and in turn 3 the `let`, the misspelling, the unused variable and
the floating promise. Those events are not evidence, and the recorder no longer emits them (the
defect is `withdrawn` instead).

| Wanted                                     | Met                     | What the events show                                                                                                                                                                                                                                          |
| ------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A gate hold                                | yes                     | 7 `code.written` `held` writes, each with a `check.run` `write-gate` `rules` `failed` ("write held until N rule(s) are read")                                                                                                                                 |
| A Prettier reformat after a write          | yes                     | `format-slip` in `expiry.mts`: `check.run` `after-write` "prettier rewrote expiry.mts", `finding.raised` `prettier`, `finding.fixed` `formatter`                                                                                                              |
| An ESLint finding at Stop fixed by autofix | not met live            | At Stop, ESLint really did rewrite `expiry.test.mts`, but the rewrite does not say which finding it fixed. The planted `let` was removed by the agent's own next edit before Stop. The offline run below shows the attributed autofix.                        |
| An ESLint finding fixed by the agent       | yes                     | Turn 1's Stop held on `eqeqeq` in `expiry.mts` and `no-unused-vars` in `expiry.test.mts`; the agent fixed both                                                                                                                                                |
| A CSpell word                              | yes                     | Turn 1's Stop held on `expirey` in `index.mts`; the agent fixed it                                                                                                                                                                                            |
| A refused commit followed by a passing one | yes, but not by a plant | Turn 3's first commit was refused by `docs:structure:check` on this branch's own `demo/README.md` (a real finding, not a planted one). The agent restructured the section, and the next commit passed. The planted floating promise never reached the commit. |

Besides the planted defects, the checks raised two findings the injector did not plant:

- a `rules` finding (`code-quality/variable-economy`), recorded with `injected: false`;
- the validator that refused the commit.

The run exposed these bugs, all fixed on this branch:

- The recorder emitted raises that no tool produced (see above).
- The commit's validator section was not parsed, so the refusal was recorded as a bare "commit
  refused".
- A plant in an Edit landed on lines the agent had not written, so the agent noticed the plants and
  said so. A plant now lands only on the lines the Edit wrote.
- The `misspelling` defect misspelled an import specifier, which broke the import.
- The `misspelling` defect used `teh`, which CSpell accepts, so one misspelling reached a commit.

The fixes are covered by unit tests; no second live run was made with them.

## `offline-run.jsonl`: the real hooks, driven by synthetic payloads

This run pipes PostToolUse and Stop payloads through `tooling/agents/src/hooks/dispatcher.mts`, with
the same hook list `.claude/settings.json` registers. The commit is the real `run-checks at-commit`,
whose output is fed to the activity-log hook.

It shows `format-slip` fixed by the formatter, and `let-const` fixed by autofix at Stop. It shows
`no-unused-vars` and a CSpell word held at Stop and then fixed by the agent. It also shows a commit
refused on a rule finding, followed by a passing one.
