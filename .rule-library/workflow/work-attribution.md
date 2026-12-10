---
description:
  'Every PR links an issue, every issue carries a milestone, and commit types are classified
  honestly'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['process.commits']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/work-attribution.md -->

# Work Attribution

<!-- illustrative-paths: docs/business/finance/software-capitalization.md -->

Every unit of work is attributable to a deliverable and to the people accountable for it. Six habits
carry that. The first four feed the software-capitalization policy at
`docs/business/finance/software-capitalization.md`, where a milestone is the unit of accounting and
the commit type is an input to a financial classification.

This rule attaches to no file read, so the `rule-reminder` hook shows it once per session by denying
the first pull request create (through the MCP tools, `gh pr create`, `hub` or a REST or GraphQL
create) and the first pull request edit carrying a body, and the repeat passes (`PR_RULES_MODE`
takes `deny`, the default, `warn`, or `off`, which turns off that hold and nothing else).

## Every Pull Request Links an Issue

- Open no pull request without an issue, and leave no issue without a milestone.
- Link the issue in the pull request body with a closing keyword, or with `Part of` where the pull
  request only advances the issue, as `.github/pull_request_template.md` gives it.
- File an issue from a template under `.github/ISSUE_TEMPLATE/` (a task, a bug or a deferred item),
  each of which reminds the filer to set the milestone and to name the kind of work the closing pull
  request carries.

```text
Correct: the body links the issue, so the PR joins a deliverable.
  mcp__github__create_pull_request   title: 'feat(dunning): plan-driven grace period'
                                     body: <a description of the change, then: Closes #424>

Disallowed: the body links no issue, so the work reaches main attached to no deliverable.
  mcp__github__create_pull_request   title: 'feat(dunning): plan-driven grace period'
                                     body: <a description of the change, and nothing else>
```

## Commit Types Are a Classification, Not a Style Choice

The conventional commit type states what the change actually did. Pick it from what the change did,
never from how significant it felt: a `feat:` on a refactor is a misclassification.

| Type                   | Means                                                  |
| ---------------------- | ------------------------------------------------------ |
| `feat`                 | Functionality that did not exist before                |
| `fix`                  | A defect in functionality that already shipped         |
| `perf`                 | Existing behavior made faster or cheaper, and no other |
| `refactor`             | Restructuring that adds no functionality               |
| `style`                | Formatting alone, with nothing the code does changed   |
| `revert`               | An earlier commit undone                               |
| `build`, `chore`, `ci` | Dependencies, tooling, configuration, pipelines        |
| `docs`, `test`         | Documentation and tests                                |

`CommitTypes` in `tooling/monorepo/src/config/commits.mts` declares the set, and no other type
exists. The commitlint config refuses any other on a commit message and on a pull request title, and
a spec in `@tooling/github` fails when this table and the declaration disagree.

## Milestones Are Deliverables That Close

- A milestone names a coherent piece of functionality that starts, gets built and goes live.
- Scope a milestone so it can finish, and close it when it does.
- Close abandoned work, its milestone and its issues, as **not planned**. Never leave it open
  indefinitely.

## No Tool Is Credited as an Author

A commit carries no `Co-Authored-By` trailer naming an AI tool, and a pull request body carries no
generated-with footer. A person who co-wrote a change keeps their `Co-Authored-By` trailer.

```text
Disallowed: the trailer credits a tool with authorship of the change.
  feat(dunning): plan-driven grace period

  Co-Authored-By: Claude <noreply@anthropic.com>

Correct: the commit states the change, and the committer is its author of record.
  feat(dunning): plan-driven grace period
```

- `.claude/settings.json` sets `attribution.commit` and `attribution.pr` to empty strings. The
  setting reaches one tool, so the rule still binds a trailer another assistant adds, one a commit
  template suggests, and one typed by hand.
- Commitlint's `no-ai-co-author` rule refuses the trailer at the commit-msg hook and in CI, and the
  `commit-attribution` hook refuses it before an agent's `git commit` runs.
- Commitlint and the hook identify a tool by the address it writes, which `AiCodingTools` in
  `tooling/monorepo/src/config/commits.mts` lists.

## A Commit Carries Only What This Change Wrote

A checkout holds work this change did not write: a hand edit made while a session runs, a
half-written file, work meant for another branch.

- Stage by path, and commit those paths. `git commit -- <paths>` takes them whatever else the index
  holds, and refuses a path git does not track yet, so stage the paths first. A case-only rename is
  the one exception, covered in "A Case-Only Rename Is Committed From the Index".
- Before each commit, read `git status --short`. Where it lists a file this change did not write,
  name that file and ask before staging it.
- Ask once for the whole set, and keep committing this change's own work while the answer is
  outstanding.
- State what declining costs: a commit carrying this change alone leaves the pull request lagging
  the working copy, and a file left unstaged across several pushes can be lost.
- Never stage an approved outside file blind. Read it first so the message describes what it
  changes, and name it in the body, grouped by subject: a docstring fixed on a module the commit
  already touches rides along, and an unrelated feature edit takes its own commit.

```bash
# Correct: the paths this change wrote are staged, and the commit names them, so nothing else in
# the index rides along.
git add -- services/api/src/roster.service.ts services/api/tests/roster.service.test.ts
git commit -m 'feat(roster): seat ordering' -- \
  services/api/src/roster.service.ts services/api/tests/roster.service.test.ts

# Disallowed: `add` names paths and `commit` then takes the whole index, including anything
# another process staged.
git add services/api/src/roster.service.ts
git commit -m 'feat(roster): seat ordering'
```

### A Case-Only Rename Is Committed From the Index

On a case-insensitive disk, git refuses a pathspec that names both case variants of one path
(`will not add file alias`).

- Stage a change that only renames a path's case with `yarn move:paths <from> <to>` or `git mv`, and
  commit it from the index with no pathspec.
- Read `git status --short` first, as above. The index holds only this change's paths when the
  commit runs; anything else staged is unstaged or committed on its own before it.

```bash
# Correct: `git status --short` showed nothing staged, `yarn move:paths` (or `git mv`) stages the
# rename, so the index holds it alone, and a commit with no pathspec takes exactly it.
git status --short
yarn move:paths app/features/rooms/tests/roomBanner.test.tsx app/features/rooms/tests/RoomBanner.test.tsx
git commit -m 'test(rooms): name the banner spec after its component'

# Disallowed: the pathspec names both case variants, and git refuses it as a file alias.
git status --short
git mv app/features/rooms/tests/roomBanner.test.tsx app/features/rooms/tests/RoomBanner.test.tsx
git commit -m 'test(rooms): name the banner spec after its component' -- \
  app/features/rooms/tests/roomBanner.test.tsx app/features/rooms/tests/RoomBanner.test.tsx
```
