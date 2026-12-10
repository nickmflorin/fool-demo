<!-- Rule-sync: 189cb28315d6 -->

# Rule Library Voice

This page argues how a file under `.rule-library/` is worded, given that a session pays for every
word of it each time it loads, and that the rule's wiki page carries the argument at no cost to any
session.

## Why a Library File Is Dense

A library file is loaded into a session automatically, and every load costs its full length in
tokens:

- **An always-on rule** loads on every turn of every session.
- **A rule that attaches on read** loads each time a session reads a matching file.
- **A write-only rule** loads each time a session edits or creates a matching file.

`yarn context-budget:report` prints what a turn pays before it reads a file and what reading each
file type adds, and `yarn rules:cost` prints what each rule costs. Nothing loads a rule's wiki page
into a session. A paragraph that argues a rule is therefore paid for on every load when it sits in
the library file, and costs nothing when it sits on the wiki page, where the people who decide
whether the rule should change still read it.

## Density Comes From Form, Never From Fragments

A list item or a table row carries one requirement with nothing around it, which is where most of
the saving lies: a paragraph that builds to a requirement spends its first sentences on context the
agent does not act on.

Telegraphic prose saves far less than it appears to. Articles, subjects and verbs are a small share
of a rule's tokens, and they are the words that say how the remaining words relate: "no `.Provider`"
may be a ban, a description of the current code or a note that something is missing. An agent
supplies the missing relation by guessing, and a guess is a deviation from the rule that nobody
sees. Every sentence in a library file therefore stays complete, as
[Complete Sentences](./complete-sentences.md) requires everywhere.

```markdown
<!-- Disallowed: density bought by dropping subjects and verbs, so the reader supplies them. -->

- React 19: no `forwardRef`, `use` over `useContext`, no `.Provider`. Lint-enforced.

<!-- Correct: the same requirements in one complete sentence, with the exception beside them. -->

- On React 19, `ref` is an ordinary prop (no `forwardRef`), `use(Context)` replaces `useContext`,
  and a context renders directly (no `.Provider`). Lint rejects all three.
- A workspace on `configs/react-18` keeps all three forms, which are correct there.
```

## What Stays in the Library File

Everything an agent acts on stays: the requirement, its scope, every exception, every path, command,
value and threshold it names, and its `Correct` and `Disallowed` example pairs. A path a rule cites
only as an example is not something an agent acts on, and [Code Examples](./code-examples.md)
removes it. The exception is the part most easily cut and most expensive to lose. In a rule banning
three pre-React 19 forms, the line saying a workspace on `configs/react-18` keeps all three is what
stops an agent from "fixing" a workspace that is correct as it stands, and a condensed rule without
it is shorter and wrong. The example pairs stay because a requirement with a shape is one a reader
can get wrong, which is the case [Code Examples](./code-examples.md) exists for.

## What Moves to the Wiki Page

The argument moves: why the rule holds, the failure it prevents stated as a mechanism in the present
tense, the alternatives it rejected, and how the tooling that enforces it is assembled. It moves
rather than being deleted, in the same change that takes it out of the library file. The argument is
the record of why the rule exists, and the person who next proposes changing the rule needs it more
than any agent applying it does. An incident is not the argument: the commit and the pull request
that introduced the rule already record it, and a wiki page describes the present, per
[Transitional Content](./transitional-content.md), so the condensing pass keeps the mechanism the
incident showed and leaves the incident behind.

## The Rule Still Stands Alone

Moving the argument out never moves a requirement out. A library file is read by agents that never
open the wiki, so it states every requirement completely and cites its wiki page only for the
reasoning, as [Cross-References in Mirrored Pages](./mirrored-cross-references.md) requires of every
rule. A library file that says "see the wiki page for what to declare" has moved a requirement, not
an argument.

## Applying the Convention

The voice this page argues governs every new rule and every section of an existing rule that a
change rewrites. An existing rule is condensed as a deliberate change of its own, with its argument
moved to its wiki page in that change, and never as a side effect of unrelated work.

This page's requirement does not reach a machine-local rule, whose filename carries the `.local.`
marker. Moving argument to a rule's wiki page is the density the requirement buys, and a local rule
has no wiki page to move it to, so it keeps its own argument.
