# The `rewriting-prose` Skill

`rewriting-prose` brings a scope of markdown pages into line with the documentation rules under
`.rule-library/documentation/`, through the sweep engine and one `prose-rewriter` agent per shard. A
page is held to those rules on every change that touches it, so a page nothing has touched since a
rule tightened keeps its older shape, and a rule and its wiki page drift apart one edit at a time;
the skill is how a set of pages is brought up to date deliberately, as a change of its own.

A practices page argues the library rule at the same path under `.rule-library/`, and the two are
twins the skill keeps in one shard. It changes a page's form, and a statement only where the page
itself shows it false, and never the requirement a page argues; a page whose argument disagrees with
its library rule goes to the developer as drift. Holding a reference page's statements to the code
is the [docs-sweeping-references](./docs-sweeping-references.md) skill's, and comments and JSDoc are
the `normalizing-comments` and `rewriting-jsdoc` skills'.

## When It Runs

The skill runs when a developer asks for wiki pages, practices pages, library rules or a
documentation directory to be swept, most often after a change to a documentation rule has landed,
and as the last step of a `refining-documentation` pass. It never runs inside another change: the
documentation rules forbid sweeping a page as a side effect of unrelated work, so the change that
tightens a rule and the sweep that follows it are two changes.

## The Run

A run names its scope and its fixes, and lands area by area:

1. **Shards**: `yarn workspace @tooling/agents prose:sweep` resolves the scope into areas, pairs
   each rule with its wiki twin, pulls a twin outside the scope in, and cuts the pages into shards
   by line count, a `practices` shard where any rule or practices page is in it and a `reference`
   shard otherwise
2. **Bulk mode**: `bulk-edit prose` before the first shard and `bulk-edit off` after the last, so
   the write gate, the prose deferral, the per-write check runner and the doc-debt ledger are
   skipped for this checkout while the prose authors write
3. **Dispatch**: one `prose-rewriter` agent per shard, briefed with the shard's items, the run's fix
   list and the ledger path, disjoint shards at once
4. **Proofs and checks**: `sweeps:prove --kind prose` over the area's pages, Prettier, and the
   validators that read prose (`docs:examples:check`, `docs:links:check`, `docs:paths:check`,
   `docs:transitional:check`, `rules:check`, CSpell, and `docs:axes:check` where an `index.md`
   changed), once per area, with `rules:build` once where a rule changed
5. **Questions and commit**: each drift as its own question to the developer, each page past 400
   lines listed for a split, and one `docs` commit per area

The skill runs no `local-verifying`, typecheck, suite or lint: a prose change runs none of those.

## The `prose-rewriter` Agent

`.claude/agents/prose-rewriter.md` defines the agent a shard is sent to. It has `Read` and `Edit`
and no shell, so it runs no check, and it edits only the pages its brief names. Its definition is a
digest of the documentation rules, one section per fix, each naming the leaves it condenses, and the
agent reads no rule file; `tooling/agents/tests/agents/digests.test.mts` holds that every leaf under
`.rule-library/documentation/` is condensed or deliberately left out.

The agent leaves alone the requirement a page argues, every sentence's point, every file it does not
own, a page's `Rule-sync` and parity markers, a transitional region's markers and notice, a document
closed to additions, and every code span, path, number, link target and heading, which the markdown
invariant proof holds after each shard. The one exception is the `durable` fix, which replaces a
figure, an enumeration or a named file in prose that nothing generates or checks with the general
statement: the proof admits a changed number, identifier or code span only on a run that names
`durable`, and still holds every fence, path, link and heading. That fix reaches wiki pages and
library rules alone, never a plan, spec or design document under `docs/engineering-journal/`, and it
keeps a reference page's generated tables. The agent returns its counts per fix, every drift and
transitional line it ledgered, each argument it moved from a rule onto its wiki twin, each page past
400 lines, and the items it left unresolved.

## The Agent's Model and Effort

`prose-rewriter` is pinned to Sonnet at medium effort and admits Opus at medium and at high. A
`practices` shard runs on Opus at high effort where the harness admits it, because that is the one
setting the retired practices sweep calibrated against a hand sweep, and on Sonnet at medium
otherwise, with the tier named in the run's report. A sweep's defects are omissions: a fragment the
agent left, or a term it never defined, shows nothing in the diff the skill reviews, so a setting
that misses fixes passes review and leaves pages the sweep reports as conforming. Only a setting
shown to match a hand sweep can be trusted to sweep every page nobody reads afterwards, and a new
model release is a reason to calibrate again, never a reason to switch.

### How the Setting Was Chosen

A setting is calibrated against a hand sweep of a pilot directory of practices pages: each candidate
tier runs over the pages as they stood before the hand sweep, and its output is compared with the
hand sweep's, so a tier is judged by what it missed rather than by what it changed. Lower tiers miss
outward pointers, undefined terms and fragments that a higher tier catches, and the settings differ
in cost and time far more than in how much each one reads, since every run reads the same pages and
rules. The sweep engine's shards carry the digest rather than reading the rules, so a calibration
measures the digest's agent, and a new model release repeats it on the same pilot.

A repository-wide run calibrates the verifier as well as the shard. A Sonnet shard carrying the
digest leaves a small share of its hunks needing repair, and a few of those are meaning changes,
where a scoping word such as `no`, `every` or `only` is dropped or a cause the page set beside a
claim becomes the claim's cause. An Opus verifier reading every hunk of the area's diff catches
them, so the verifier is part of the setting rather than a check on it: Sonnet at medium is the
shard's tier only while an Opus verifier reads its diff.

## Where the Pieces Live

The procedure is `.claude/skills/rewriting-prose/`, the agent a shard is sent to is
`.claude/agents/prose-rewriter.md`, the entry that cuts the shards is
`tooling/agents/src/skills/rewriting-prose/scripts/prose-sweep/`, and the engine it calls is
`tooling/agents/src/sweeps/`. The [Skills](./index.md) catalogue lists the skill.
