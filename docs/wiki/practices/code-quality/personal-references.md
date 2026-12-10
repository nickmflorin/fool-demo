<!-- Rule-sync: f62d4e83c877 -->

# Personal References

<!-- illustrative-paths: docs/business -->

No developer name, email or handle appears in a tracked file or outbound text, and work is written
from the standpoint of any developer who picks it up

## Content

This page argues why a developer's name does not belong in a tracked file or in outbound text, who
counts as a developer, and the four places a name is still correct.

A **developer** is anyone who writes, reviews or maintains this repository. A **developer
reference** is a name, email address, handle or any other pointer to one. The requirement is that
none appears in code, comments, strings, test titles, rule and wiki pages, plans, specs and other
design documents, or pull request, issue and review text. Everything is written from the standpoint
of any developer working on or picking up the work, so "the decision", "the plan", "the reviewer"
and "the author" replace a name. Where a sentence cannot be written without naming the person, the
sentence or the paragraph is omitted.

### What Belongs Here

This page sets where a developer reference may appear, what is written in its place everywhere else,
and why nothing checks it.

### What Does Not

Two neighboring subjects have pages of their own:

- **Issue numbers, ticket ids, tracker links and gitignored paths**:
  [External References](./external-references.md)
- **Whose files a commit may carry and which trailers it keeps**:
  [Work Attribution](../workflow/work-attribution.md)

## Why a Name Does Not Belong in the Tree

A name costs the reader three things, and it buys none of what the text is for:

- **It dates the document.** A page that says a person decided something reads as a record of that
  person's moment, and a reader a year later cannot tell whether the decision still stands.
- **It makes a decision look personal.** A decision attributed to a person invites a question about
  that person rather than about its reasoning, and a reviewer weighing it has to separate the two.
- **It goes stale when the person moves on.** A name pointing at someone who left the project tells
  a developer picking the work up to ask somebody who cannot answer.

Any developer picking the work up needs the reasoning, never the attribution. The statement of a
decision carries that reasoning whoever made it, and the authorship stays where tooling maintains
it: `git blame` connects every line to its commit and its author.

```text
Disallowed: the decision is attributed to a person, so the sentence reads as theirs alone.
  Alex decided on 2026-11-09 to merge the three phases into one pull request.

Correct: the same decision, stated for whoever picks the work up.
  The three phases merge into one pull request (decided 2026-11-09).
```

## Who Counts as a Developer

A developer is anyone who writes, reviews or maintains this repository, whether or not they hold the
repository's own account. The rule reaches them and no one else.

A person the product presents is product content, not a developer reference. An item, a founder
shown on a page and a persona in seed data or in a test fixture are written as the product needs
them, because the product's own text names them. The test is whose text the name sits in: the
repository's account of its own work, or the product's.

## The Exceptions

Four places keep a name, and each has a reason that is not the rule's:

1. **`docs/business/`**: the one non-engineering zone, outside the rule, because its text is written
   for readers who are not developers working on the code
2. **Third-party licence and vendored attribution text, and the author fields of dependency
   manifests**: kept verbatim, because the licence requires them
3. **Git history**: not text in the tree, so commit authors, committers and a person's
   `Co-Authored-By` trailer, which [Work Attribution](../workflow/work-attribution.md) keeps, are
   outside the rule
4. **An attributed quotation of a published work in documentation prose**: credit for quoted words,
   fixed at publication, as [External References](./external-references.md) admits

## Why Nothing Checks It

No hook or validator enforces this rule, because no pattern over text separates a developer's name
from a persona's. A name in a fixture and a name in a comment are the same characters, and only the
reader who knows whose text the line sits in can tell them apart. A reviewer reads for it, and the
`when` line of the rule's `warn` hold entry puts it in front of the writer at the moment a sentence
attributes a decision or work to a person.

## Applying the Convention

The rule governs new text and text a change already edits. Existing text converts when a change
edits it and is never swept, per [Change Scope](../workflow/change-scope.md).
