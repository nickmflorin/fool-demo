---
description:
  'A change searches every documentation surface for each name it renamed, removed or changed, and
  corrects what it made false in the same change; a stale page left uncorrected is put to the
  developer, never mentioned in passing'
paths:
  - '**/*'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.truth']
  - type: 'hold'
    severity: 'warn'
    when:
      'renaming, moving, removing or changing any name, path, behavior or command that documentation
      mentions'
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/docs-follow-the-change.md -->

# Docs Follow the Change

<!-- illustrative-paths: docs/assets docs/business docs/protocols -->

A change that makes documentation false corrects it in the same change. Before a change is reported
done, search the documentation for every name it renamed, removed, moved or changed the meaning of
(a symbol, a type, an enum member, a file path, a script, a rule path), and correct each statement
the search finds false.

## The Search Covers Every Documentation Surface

One search per altered name, across:

- `docs/wiki/`, every `CLAUDE.md`, the rule library, `.claude/skills/`, every README and the `docs/`
  folder of any package
- `docs/protocols/` and `docs/assets/`, where a stale name is asked about, never edited (below)
- Exempt: `docs/engineering-journal/`, whose artifacts are superseded rather than updated. Out of
  scope: `docs/business/`.

- **Search every documentation surface once per altered name.**

```bash
# Correct: one search per altered name, across every documentation surface.
git grep -n 'SessionStatus' -- docs/wiki docs/protocols docs/assets \
  .rule-library .claude/skills '*/docs/*.md' '*CLAUDE.md' '*README.md'
git grep -n 'endSession' -- docs/wiki docs/protocols docs/assets \
  .rule-library .claude/skills '*/docs/*.md' '*CLAUDE.md' '*README.md'

# Disallowed: the wiki alone, so a package CLAUDE.md, a skill or a README naming the old symbol
# stays false and nothing reports it.
git grep -n 'SessionStatus' -- docs/wiki
git grep -n 'endSession' -- docs/wiki
```

The correction changes what is false and leaves every true statement as it stands, per
`docs/wiki/practices/workflow/agent-behavior.md`. In a held reference directory it is all a change
makes unasked, per `docs/wiki/practices/documentation/reference-scope.md`.

- **A correction changes the statements that are false and leaves every true statement as it
  stands.**

## What Is Not Corrected Is Asked, Never Mentioned

A stale statement the change does not correct goes to the developer as a question, one per page,
stating what the page says, what the change made it, and what fixing it would touch. That covers:

- A page needing net-new content a held directory does not admit unasked
- A protocol (reissued at a new version) or an asset (regenerated) naming the old name
- A page outside this checkout
- A correction that needs a decision

A sentence in a report noting that a page may be stale is not that question, and "the docs were not
checked" is never how a report ends.

- **A stale statement the change does not correct goes to the developer as a question, one per page,
  stating what the page says, what the change made it, and what fixing it would touch.**
- **A passing sentence noting that a page may be stale is never a substitute for that question.**

```text
Disallowed: a passing sentence in a long report, which reads as a decision already made.
  "The sessions reference page may still mention SessionStatus; the docs were not checked."

Correct: the search ran, the false statements were corrected, and what remains is a question.
  "The sessions reference page has no section on endSession's new return value, and the page sits
   in a held directory. Add a section, or leave it?"
```

<!-- only: claude -->

Ask it with `AskUserQuestion`, one question per page, as the adjacent-finding question in
`docs/wiki/practices/workflow/questions-to-the-developer.md` is asked.

<!-- /only -->

- **Where the developer declines, the pull request body names what was left undocumented**, per
  `docs/wiki/practices/workflow/pr-descriptions.md`.
