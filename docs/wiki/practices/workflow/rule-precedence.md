<!-- Rule-sync: a8b909fb16f3 -->

# Rule Precedence

This page sets which source of guidance wins when two of them disagree.

## Sections

This page has no child pages; it states one ordering and how to act on a conflict.

## Content

Guidance in this repository arrives from five places that do not always agree, and the resolution
order is not arbitrary: it tracks how widely each source binds and how much scrutiny it survived.
The five resolve in this order, highest first:

1. **A direct user directive in the session**: overrides everything below it
2. **Committed rules**: `docs/wiki/practices/`, its two rule-tree mirrors, and the committed root
   `CLAUDE.md` with the nested `CLAUDE.md` files that every session merges
3. **Local, uncommitted rules**: `CLAUDE.local.md`, the gitignored `.claude/local/rules/` directory,
   and any file carrying the `.local.` filename marker (`mine.local.md`,
   `mine.local.instructions.md`). A local rule may sit directly beside the committed ones in the
   rule trees: the marker is gitignored there and excluded from the parity contract, the check that
   holds a rule's wiki page, library file and mirror in step
   ([Practices](../index.md#keeping-a-rules-faces-in-step)), so the filename alone declares its
   tier. Nothing else distinguishes a per-dev rule from a committed one, which is exactly why the
   marker has to.
4. **Official documentation and current best practices for the installed version of a dependency**:
   the project's own published documentation and migration guides online (react.dev,
   reactrouter.com), read at the major actually in `package.json`, found rather than recalled from
   training data
5. **Existing code, in-repo examples and sibling files**

### What Belongs Here

This page sets the ordering, argues the reasoning behind it, and says what to do when a conflict
surfaces.

### What Does Not

Two neighboring subjects are covered by [Practices](../index.md):

- **The rules themselves**: each in its own section of [Practices](../index.md)
- **How a rule's wiki page, library file and mirror are kept in step**:
  [Practices](../index.md#mirrored-to-the-agent-rule-trees)

## Committed Beats Local

A rule that survived review and landed in source control binds everyone working in the repository. A
local rule binds one machine and one person, and nobody else can see it, argue with it, or be held
to it. Where the two disagree, the committed rule wins.

Local rules are a staging area for content on its way into the committed trees, and the direction of
travel is one-way.

## Local Beats Existing Code

A local rule still outranks the code around it. Much of this repository predates the rule corpus
entirely, so uniform surrounding style is legacy rather than precedent, and "the neighboring file
does it this way" is not a defense.

"Mine the existing pattern" governs architecture and API shape: where something has been done
before, the most recent real example is evidence to read and weigh, not automatically the template
([Change Scope](./change-scope.md) owns the protocol). It never governs the disciplines a rule
covers. Where a rule speaks, the rule is followed and the neighboring code that departs from it is
flagged rather than matched, so the discrepancy reaches someone who can decide whether the old code
is fixed:

```text
Correct: the rule is followed, and the neighbors that break it are named.
  "The new loader returns a typed result, as the data-loading rule requires. The two loaders
   beside it still throw on a miss, which the rule rules out."

Disallowed: the neighbors are matched, and the rule they break goes unmentioned.
  "The new loader throws on a miss, matching the two loaders beside it."
```

## Documentation Beats Existing Code

The fourth tier exists because the failure mode it prevents is quiet and common: an agent (or a
person) infers "how we do it here" from whatever the neighboring files show, and the inference is
sticky even when the pattern is obsolete. Much of this codebase was written under earlier majors of
its own dependencies, so the most uniform pattern in sight can be precisely the one the installed
version deprecates: `forwardRef` under React 19 is legacy however many files still carry it, and
mirroring it writes new legacy. When no rule speaks, the dependency's official documentation (the
published source online, read at the installed major) is consulted before the surrounding code is
mirrored. The documentation is found rather than recalled, because training data lags the installed
major for exactly the dependencies that move fastest.

The [External Sources](../../reference/external-sources.md) ledger names the official site for each
domain, the manifest that holds its installed major, and the route a session reads it through, and a
session takes all three from the ledger rather than from memory. Without the ledger, the tier states
a requirement and leaves the choice of site to memory, which is the recall the tier exists to
replace.

The tier binds downward only. Upstream guidance never overrides a committed or local rule, because
the house deliberately diverges from upstream in places and records each divergence in the rule that
makes it, and the Deliberate House Calls list in [Prose Style](../documentation/prose-style.md) is
the model. A divergence that is recorded is a decision; one that is silently "fixed" back toward
upstream is a regression.

## A Conflict Is a Signal, Not a Tie

When a local rule contradicts a committed one, the disagreement is itself information. It means one
of two things:

- The local rule was **already ported**, and the local copy is a stale duplicate left behind by an
  incomplete migration; it should be deleted.
- The local rule is **better**, and the committed rule should be amended to match.

Follow the committed rule, then report which pair collided and which case it looks like. Resolving
it silently in either direction throws away the only evidence that the two trees have drifted, and
the same conflict is then rediscovered by the next person.
