<!-- Generated from .rule-library/documentation/reference-scope.md by `yarn rules:build` — edit the library file, never this one. Rule body: 36774152bad1 -->

# Reference Scope

Some directories under `docs/wiki/reference/` are held: write net-new documentation in one only when
the request asks for it. A change that touches what a held directory describes, without being asked
to document it, corrects the existing pages where the change made them false and adds nothing: no
page, no section, no example.

## The Held Directories
- **`docs/wiki/reference/ui/` is a held directory.**
- **A directory joins the table by a decision of the repository owner, never as a side effect of a change.**
- **A row added here is added to the `paths` in the same edit.**
- **A directory outside the table, `docs/wiki/reference/features/` included, takes net-new documentation without a request, and every page written there still passes `docs/wiki/practices/documentation/reference-value.md`'s test of whether it is warranted.**

## What a Change Does Unasked
- **Correct what the diff made false, and only that.**
- **A class list the page quotes that the diff changed, a prop the diff renamed, a file the diff moved, a statement about something the diff deleted: each is corrected in place.**
- **Every statement that is still true stands as written, per the correction rule in `docs/wiki/practices/workflow/agent-behavior.md`.**
- **A correction is never withheld because the fix adds a line.**

## What Waits for a Request
- **A page for a subject that has none is written only on request.**
- **A section describing a mechanism the change introduced (a token, a step, a variant, a slot) is written only on request.**
- **An example, whether in a new block or added to an existing one, is written only on request.**
- **A paragraph restating an obligation the code or its JSDoc already carries is written only on request.**
- **The request names the page or the subject.**
- **A checklist line in an issue's definition of done that reads "documentation updated" is not that request, and the correction pass satisfies it.**
- **A page the owner has asked for is written in full, with the examples and sections it needs.**

Full rule: .rule-library/documentation/reference-scope.md
