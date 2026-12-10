---
description:
  'Committed rules outrank local ones, which outrank existing code; a conflict between them is
  reported, never resolved silently'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/rule-precedence.md -->

# Rule Precedence

When two sources of guidance conflict, resolve in this order, highest first:

1. **A direct user directive in the session overrides everything below it.**
2. **Committed rules rank second.** They are `docs/wiki/practices/`, `.rule-library/` (which
   `.claude/rules/` links into), `.github/instructions/`, and the committed root `CLAUDE.md` with
   the nested `CLAUDE.md` files that every session merges.
3. **Local, uncommitted rules rank third.** They are `CLAUDE.local.md`, the gitignored
   `.claude/local/rules/` directory, and any file carrying the `.local.` filename marker
   (`mine.local.md`, `mine.local.instructions.md`). Local rules may sit directly beside committed
   ones in the rule trees: the marker is gitignored there, excluded from the parity contract, and
   recognized as lower-precedence by name alone.
4. **Official documentation and current best practices for the installed version of a dependency
   rank fourth.** They are the project's own published documentation and migration guides online
   (react.dev, reactrouter.com), read at the major actually in `package.json`, found rather than
   recalled.
5. **Existing code, in-repo examples and sibling files rank fifth.**

- **A committed rule beats a local one: where they disagree, follow the committed rule.**
- **A local rule beats existing code.** Uniform surrounding style is legacy rather than precedent,
  and matching it is not a defense.
- **Documentation for the installed version beats existing code.** A pattern right under a previous
  major is a migration artifact: `forwardRef` under React 19 is legacy however many files carry it.
- **The documentation tier binds downward only.** It never overrides a rule, because the house
  diverges from upstream in places and records each divergence in the rule that makes it (see the
  Deliberate House Calls list in `docs/wiki/practices/documentation/prose-style.md`).
- **Where no rule speaks, check the official documentation online, at the installed major, before
  mirroring the neighboring code.** The ledger `docs/wiki/reference/external-sources.md` names the
  official site for each domain, the manifest that holds its installed major, and the route a
  session reads it through.
- **Take the official site, the manifest that holds the installed major and the route a session
  reads it through from the ledger rather than from memory.**

## Report the Conflict

A local rule contradicting a committed one is not a tie to be broken quietly. It means one of two
things, and both need a human:

- The local rule was **already ported** and the local copy is a stale duplicate that should be
  deleted.
- The local rule is **better** and the committed rule should be amended.

- **A local rule contradicting a committed one is never a tie to be broken quietly.**
- **Follow the committed rule, then say which one you hit and which of the two cases it looks
  like.**
- **"Mine the existing pattern" applies to architecture and API shape, never to a discipline a rule
  governs.**
- **Where a rule speaks, follow the rule and flag the discrepancy with the neighboring code rather
  than matching it.**

```text
Correct: the rule is followed, and the neighbors that break it are named.
  "The new loader returns a typed result, as the data-loading rule requires. The two loaders
   beside it still throw on a miss, which the rule rules out."

Disallowed: the neighbors are matched, and the rule they break goes unmentioned.
  "The new loader throws on a miss, matching the two loaders beside it."
```
