---
applyTo: 'docs/wiki/**/*.md,.rule-library/**/*.md,**/*.ts,**/*.tsx,**/*.mts,**/*.cts,**/*.js,**/*.jsx,**/*.mjs,**/*.cjs,**/*.yaml,**/*.yml,**/*.sh,**/*.py,**/*.toml,**/*.sql,**/Dockerfile,apps/**/*.css,apps/**/*.scss,apps/**/*.sass,clis/**/*.css,clis/**/*.scss,clis/**/*.sass,demo/**/*.css,demo/**/*.scss,demo/**/*.sass,packages/**/*.css,packages/**/*.scss,packages/**/*.sass,services/**/*.css,services/**/*.scss,services/**/*.sass,tooling/**/*.css,tooling/**/*.scss,tooling/**/*.sass,ui/**/*.css,ui/**/*.scss,ui/**/*.sass'
description:
  'A wiki page, a rule, a comment or a JSDoc block states a fact only as specifically as its purpose
  needs; a count, a list or a figure nothing generates or checks is generalized unless it is the
  point, and a kept one is held by a tool'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/documentation/durable-statements.md by `yarn rules:build` — edit the library file, never this one -->

# Durable Statements

<!-- illustrative-paths: docs/business docs/protocols -->

State a fact only as specifically as the sentence's purpose needs. A specific that nothing generates
or checks goes false on an ordinary change, so replace it with the general statement unless the
specific is the sentence's point.

## Where It Reaches

- **This rule reaches every page under `docs/wiki/` and every rule under `.rule-library/`.**
- **This rule reaches every comment and every JSDoc block** in source, in each file type the comment
  rules govern.
- **This rule does not reach `docs/engineering-journal/`, `docs/protocols/` or `docs/business/`**: a
  plan, a specification, a design document, a decision record or a protocol is dated by nature and
  keeps its counts and figures.

## The Specifics That Go Out of Date

Each of these is a specific nothing keeps true unless a tool produces or checks it:

- **Generalize a count of things, an enumeration, a version number, a date or a line number, a byte
  or time figure, a word that dates the sentence, a named list of sibling files and a claim about
  what another file does, unless a tool produces or checks it.**
- A count of things: "the nine workspaces", "483 sites", "three callers".
- An enumeration of members, files, workspaces or callers.
- A version number, a date or a line number.
- A byte or time figure.
- A word that dates the sentence: "currently", "today", "so far", "for now".
- A named list of sibling files.
- A claim about what another file does.

## The Test

- **Ask whether the next ordinary change to the thing described makes the sentence false** without
  anyone touching the sentence.
- **Where it does, and the specific is not the point, generalize**: say what kind of thing it is,
  that there are several, or what the code enforces.

## When a Specific Stays

- **A specific stays only where it carries the sentence's point.**
  - a threshold the code enforces;
  - a protocol or an external constant;
  - a number the reader acts on.
- **A specific that stays is held true by a tool** that produces or checks it: a generated table, a
  validator, `yarn docs:paths:check`, a spec that pins it.
- **A specific nobody can hold true by a tool is put to the developer rather than written**, who
  decides whether a tool holds it or the sentence generalizes.

## A Comment, a Block and a Page

```yaml
# Disallowed: the count and the list go false the day a workspace gains an image.
# The matrix builds the nine workspaces that ship an image: currently the api, the kitchen and
# the seven agents.
strategy:
  matrix: ${{ fromJSON(needs.plan.outputs.images) }}

# Correct: the comment states what decides membership, which stays true as members change.
# The matrix builds every workspace whose manifest declares an image, so a new one needs no edit
# here.
strategy:
  matrix: ${{ fromJSON(needs.plan.outputs.images) }}
```

```typescript
// Disallowed: the second paragraph counts and names the senders, which change without this file.
/**
 * Defines how many reminders are dispatched each second.
 *
 * Ten is the rate the three senders currently share: the reminder queue, the digest job and the
 * retry worker.
 */
const ReminderDispatchRatePerSecond = 10;

// Correct: the limit is an external constant and the point of the sentence, so it stays.
/**
 * Defines how many reminders are dispatched each second.
 *
 * The messaging provider rejects a sender that exceeds ten messages a second for the rest of the
 * minute, so a faster rate delays every reminder rather than speeding any of them up.
 */
const ReminderDispatchRatePerSecond = 10;
```

```markdown
<!-- Disallowed: the count and the timing go false with the next page added, and nothing checks
     either. -->

The check reads the 412 pages under `docs/wiki/` and currently finishes in 9 seconds.

<!-- Correct: the general statement, with the reason a reader needs and no figure. -->

The check reads every page under `docs/wiki/`. A run over a tree that size is slow, which is why it
runs at every commit rather than in CI alone, where it would hold the whole run.
```

## How It Differs From Its Neighbors

- `docs/wiki/practices/documentation/reference-value.md` weighs whether a reference page or section
  earns its upkeep at all. This rule governs one statement's specificity, on any page that exists.
- `docs/wiki/practices/documentation/transitional-content.md` admits a state other than the present
  only inside a registered region. This rule governs a statement about the present, and a region's
  own content still states its facts no more specifically than its purpose needs.
- `docs/wiki/practices/code-quality/style/commenting/comments.md` and
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` ban history and facts owned
  outside the file. This rule reaches a present, file-owned fact stated more specifically than it
  needs to be.
- The Precision section of `docs/wiki/practices/documentation/prose-style.md` makes a surviving
  detail exact. This rule decides which specifics survive.
