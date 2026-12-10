<!-- Generated from .rule-library/documentation/durable-statements.md by `yarn rules:build` — edit the library file, never this one. Rule body: b3b30f916595 -->

# Durable Statements

State a fact only as specifically as the sentence's purpose needs. A specific that nothing generates
or checks goes false on an ordinary change, so replace it with the general statement unless the
specific is the sentence's point.

## Where It Reaches
- **This rule reaches every page under `docs/wiki/` and every rule under `.rule-library/`.**
- **This rule reaches every comment and every JSDoc block** in source, in each file type the comment rules govern.
- **This rule does not reach `docs/engineering-journal/`, `docs/protocols/` or `docs/business/`**: a plan, a specification, a design document, a decision record or a protocol is dated by nature and keeps its counts and figures.

## The Specifics That Go Out of Date
- **Generalize a count of things, an enumeration, a version number, a date or a line number, a byte or time figure, a word that dates the sentence, a named list of sibling files and a claim about what another file does, unless a tool produces or checks it.**

## The Test
- **Ask whether the next ordinary change to the thing described makes the sentence false** without anyone touching the sentence.
- **Where it does, and the specific is not the point, generalize**: say what kind of thing it is, that there are several, or what the code enforces.

## When a Specific Stays
- **A specific stays only where it carries the sentence's point.**
- **A specific that stays is held true by a tool** that produces or checks it: a generated table, a validator, `yarn docs:paths:check`, a spec that pins it.
- **A specific nobody can hold true by a tool is put to the developer rather than written**, who decides whether a tool holds it or the sentence generalizes.

Full rule: .rule-library/documentation/durable-statements.md
