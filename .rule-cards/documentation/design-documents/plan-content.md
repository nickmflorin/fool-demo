<!-- Generated from .rule-library/documentation/design-documents/plan-content.md by `yarn rules:build` — edit the library file, never this one. Rule body: 38cf063a21c2 -->

# Plan Content

A plan under `docs/engineering-journal/plans/` describes the core implementation: the work that
changes the product, the tooling or the documentation. It lists no work whose subject is checking
that implementation or carrying it through a pull request.

- **No verification work.**
- **No pull request steps.**
- **No closing phase for either.**
- **An exit states a result.**
- **A check the plan builds is core work.**
- **An existing plan converts when a change edits it**, per `docs/wiki/practices/workflow/change-scope.md`, and is never swept on its own.

## A Checklist Item States One Result
- **An item states one result.**
- **The behavior comes before the file name.**
- **An item names what calls, registers or reads its result**, so a result built and never wired is not done.
- **An item is judgeable from the code, a page or the tracker's state**, never from the plan's own statement of it.
- **No box for a decision, a check, a GitHub action or work outside the repository.**
- **No nested boxes.**
- **A phase carries 3 to 12 items.**
- **No heading in a phase is named for verification or finishing**, as no phase is.

## A Pull Request Ticks the Items It Completes
- **Tick an item only where it holds in full**, on the evidence of the code, the rule, the skill or the page the item names on the branch's tree, or of the issue or milestone state the item names, read from the tracker, and never on a belief.
- **Append a dated note to the ticked line** naming the pull request, as `(<date>: landed in #<pull request number>)`, and never rewrite the item's text apart from the split the next requirement sets.
- **Split an item that holds in part, and never leave it partial.**
- **Write each part as a self-contained item**, one result each, per the section before this one.
- **Never split off or tick work found only in another open or draft pull request.**
- **A sync confirms a partial with the refuting read before it edits the item**, as it confirms a tick.
- **The split is the one rewrite of an item a progress update makes.**
- **An older `(<date>) Partly landed` sub-item is still read**, and the next sync that applies a partial to its item splits the item and drops that sub-item.
- **Leave an item a later decision or design replaced unticked**, and add a dated sub-item that starts `Superseded:` and names what replaced it.
- **Leave a ticked item that no longer holds ticked**, and add a dated sub-item that starts `No longer holds:` and says what changed.
- **Name a pull request that has no number yet in the first push after it opens.**
- **Correct a status line the pull request made false**, such as a phase's status or a Today statement, in the same pull request.

## A Plan's Partly Done Issue Is Split
- **Narrow the issue to what landed and close it**, and move the remainder into one or more new issues, each with its full title, body, template and milestone.
- **Place every acceptance criterion of the original** in the closed issue or in a new one, and show that mapping in the proposal, so nothing of the concept is dropped.
- **Repoint the plan references the remainder moves to**: the sentence naming the issue a phase lands as, the phase table, the roadmap and the sequencing diagram.
- **Flag, and never split, an issue an open pull request is set to close**, or one whose remainder that pull request covers.
- **Write to GitHub only on the developer's word, as one approved batch.**

Full rule: .rule-library/documentation/design-documents/plan-content.md
