<!-- Generated from .rule-library/code-quality/external-references.md by `yarn rules:build` — edit the library file, never this one. Rule body: 5de3388c3c06 -->

# External References

An **external reference** is a pointer to something a tracker owns rather than the repository: an
issue or pull request number, a ticket id, a link to an issue, a review thread or a spec, or prose
standing in for one ("per the review", "as discussed on the PR").

- **None appears anywhere in the tree except the three exemptions below, and three further things that look like references are not references at all.**
- **The ban covers every comment, JSDoc block, string literal, `it` or `test` or `describe` title, error message, log line and configuration comment.**
- **State the constraint the reference stood for.**

## Test and Describe Titles
- **A title states the behavior under test.**

## Never Transcribe a Specification
- **Never reproduce a specification's text in a comment, a block, a string or a test title.**
- **State the constraint the code turns on and stop.**
- **Naming the specification and its section beside that sentence is not an exception: it adds a document to open.**

## A Gitignored Path Is a Reference Too
- **A pointer to such a path is banned on every surface above and in outbound prose: a pull request or issue body, a review comment, a commit message.**
- **None of the three exemptions below admits one outside a labelled example.**
- **Naming the local layer as a category stays legal, as `docs/wiki/practices/workflow/rule-precedence.md` does to describe precedence.**
- **Naming the conventional per-machine location a reader is told to create or write stays legal, such as `.claude/settings.local.json` in a how-to that says where a hook's mode is set.**
- **A pointer that sends the reader to read one ignored file the author made is banned.**
- **Put its substance in the tracked text, or commit the file first and link that.**

### A Path Inside This Repository
- **A tracked repository path is owned here, found by `git grep` and corrected here when it moves, so it is outside this rule's scope.**
- **Naming one is how a reason that is a configuration stays actionable, and `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` effectively requires it.**
- **Write a path because the reason needs it, never as decoration; a path naming a file that does not exist is a defect.**

### A Format Named as What Something Is
- **A standard's name used as a descriptor is a noun, like `UUID` or `base64url`.**
- **The test is what the name is doing in the sentence.**

### An Attributed Quotation in Documentation Prose
- **Naming the author and title of a published work beside a sentence quoted from it is attribution, not a pointer.**
- **The scope is documentation prose, the wiki and the rule trees that mirror it.**
- **A comment, a block, a string literal and a test title still carry none, and the transcription ban above is untouched: this admits a sentence quoted and credited, never a specification reproduced.**
- **Anything reproduced verbatim carries its attribution.**

## The Three Exemptions
- **Outside these three, nothing in a rule file, a wiki page or a `CLAUDE.md` may carry a reference.**
- **The engineering journal, everything under `docs/engineering-journal/`, may carry a reference.**
- **A `forward-ref` marker, which `docs/wiki/practices/documentation/forward-references.md` requires, carries an issue number.**
- **A labelled example of prose that lives outside the tree may carry a number.**
- **The label marks it: a number inside a block labelled `Correct:` or `Disallowed:` that shows prose written somewhere this rule does not reach is a demonstration, and the same number in surrounding prose or in a comment doing real work is a violation.**

## Applying the Convention
- **`larder/no-external-references` reports the token forms at `error` in every workspace**: a bare `#` followed by an issue or pull request number, the `GH-` form, and a GitHub issue, pull request or review-thread URL, in every comment, string, template literal and run of JSX text in the code.
- **`larder/no-external-references-in-specs` takes its place in a spec**, where it reads the comments and the `it`, `test` and `describe` titles, and leaves every other string alone as fixture data.
- **`yarn docs:references:check` reports the same token forms in every markdown file outside the engineering journal.**
- **Both rules and the docs validator skip a `forward-ref` marker and a labelled example**: everything from the first line that opens on `Correct:`, `Disallowed:`, `Justified:`, `Preferred:` or `Error:` to the end of that comment for the rules, and to the end of that fenced block for the docs validator.
- **Neither the rules nor the docs validator reaches prose standing in for a reference, a transcribed specification or a pointer to a gitignored path**, so those parts bind on their own.

Full rule: .rule-library/code-quality/external-references.md
