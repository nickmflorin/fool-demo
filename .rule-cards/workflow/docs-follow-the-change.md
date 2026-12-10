<!-- Generated from .rule-library/workflow/docs-follow-the-change.md by `yarn rules:build` — edit the library file, never this one. Rule body: 66fbb94d0f00 -->

# Docs Follow the Change

A change that makes documentation false corrects it in the same change. Before a change is reported
done, search the documentation for every name it renamed, removed, moved or changed the meaning of
(a symbol, a type, an enum member, a file path, a script, a rule path), and correct each statement
the search finds false.

## The Search Covers Every Documentation Surface
- **Search every documentation surface once per altered name.**
- **A correction changes the statements that are false and leaves every true statement as it stands.**

## What Is Not Corrected Is Asked, Never Mentioned
- **A stale statement the change does not correct goes to the developer as a question, one per page, stating what the page says, what the change made it, and what fixing it would touch.**
- **A passing sentence noting that a page may be stale is never a substitute for that question.**
- **Where the developer declines, the pull request body names what was left undocumented**, per `docs/wiki/practices/workflow/pr-descriptions.md`.

Full rule: .rule-library/workflow/docs-follow-the-change.md
