# The `ai-trimming-rules` Skill

`ai-trimming-rules` condenses library rules to their requirements. A rule under `.rule-library/`
loads whenever it attaches, and much of its text argues what the rule's page under
`docs/wiki/practices/` already argues. The skill moves that argument to the page, deletes what the
rule restates elsewhere, and keeps every requirement, scope, exception and example pair in the rule.

The skill changes a rule's form and never what it requires. The library stays the source of the
requirement: a rule is condensed once, in a reviewed change, and edited by hand afterwards like any
other. A change to what a rule requires is [ai-modifying-rule-skill](./ai-modifying-rule-skill.md),
and finding what to condense is [ai-auditing-rules](./ai-auditing-rules.md).

## When It Runs

The skill runs when a developer asks to trim, condense or shrink rules, or to move a rule's argument
to its wiki page. It runs the preservation check and the rule validators once per batch, and that
request is the authority for them. It commits and opens nothing unless the developer asks, since a
person reviews the pull request.

## The Round

A round takes a batch of rules through six steps:

1. **Targets**: the rules to condense, taken from `yarn rules:cost`, with the base branch named and
   open branches and pull requests checked for edits to the same files
2. **Batches**: the rules grouped by lever, each batch stated before any is dispatched
3. **Dispatch**: one `rules-condenser` agent per rule, every agent of a batch in one message
4. **Checks**: Prettier, `yarn rules:build`, the wiki re-pin, `yarn rules:preserve` and the
   validators, run once over the combined result
5. **Losses**: each rule with a preservation report goes to a `rules-requirement-verifier` agent,
   and each confirmed loss goes back to its condenser in one dispatch for the batch
6. **Report**: bytes and tokens before and after, what moved, every report explained or fixed, and
   which checks did not run

### Targets

`yarn rules:cost` lists every committed rule with its tokens, bytes, load tier, the operations and
reviews it declares, and its wiki page size, largest first. `--top <n>` limits the listing and
`--json` returns it as data, so the skill adds no second inventory. A finding from the condensing or
drift lens of [ai-auditing-rules](./ai-auditing-rules.md) narrows a target to the passages it names,
and the skill applies only the findings the developer approved.

### Batches Follow the Lever

Each lever removes tokens at a different risk to what an agent does, so the batch size follows the
risk of the lever:

| Lever                    | What changes                                                   | Batch                                                   |
| ------------------------ | -------------------------------------------------------------- | ------------------------------------------------------- |
| L0, rescope              | `select`, a hold entry or `paths` narrowed, no content changed | Many rules; a reviewer reads frontmatter only           |
| L1, delete restatement   | Text restating a lint rule at `error`, another rule or itself  | Many rules, one kind of restatement per batch           |
| L2, move the argument    | Argued passages moved to the wiki page                         | Up to five rules sharing a subject                      |
| L3, the library register | Requirements restated as list items and table rows             | One rule, until the register's saving has been measured |

L0 edits frontmatter, which the condenser never does, so the dispatching session makes an L0 change
itself with the developer's approval of each rule's new scope.

### Checks and Losses

The preservation check compares each condensed rule with its base and reports a lost code fence,
verdict label, number, path, limiting word or cited heading. The verifier agent reads the two
versions without the condenser's classification and lists every requirement the condensed text lost
or changed. Each report is explained or restored. A rule that still reports an unexplained loss
after the second dispatch returns to its base text and goes to the developer.

## The Agents

Two agents serve the skill, both defined under `.claude/agents/`.

### `rules-condenser`

`.claude/agents/rules-condenser.md` defines the agent a rule is sent to. It has `Read`, `Edit` and
`Write`, and it writes only the library rule and the wiki page it is handed. It never edits
frontmatter, the `Rule-sync` marker, an `index.md` or a generated mirror. It classifies each passage
as a requirement, an argument or a restatement, writes the wiki page's additions before cutting the
argument from the rule, and runs no checker.

### `rules-requirement-verifier`

`.claude/agents/rules-requirement-verifier.md` defines the agent that checks a condensed rule. It
has `Read` and `Bash`, and the one command it runs is `git show` to read a base version. It extracts
the requirements of the base text before opening the condensed text, and its brief names the two
files and carries no conclusion, since an agent told the author's classification tends to confirm
it.

### The Agents' Model and Effort Are Provisional

Both agents declare `model: sonnet` and `effort: high` in their frontmatter, so every batch runs at
one setting whatever model the dispatching session runs on, and the skill passes no override. The
setting is provisional because no run has been compared against the hand-condensed pilot rules in
`code-quality/react/` yet. A comparison runs each agent over those rules at each candidate setting,
scores the output against the hand result, and keeps the cheapest setting that matches it.

## Where the Pieces Live

The procedure is `.claude/skills/ai-trimming-rules/SKILL.md`, the agent a rule is sent to is
`.claude/agents/rules-condenser.md`, and the agent that checks a condensed rule is
`.claude/agents/rules-requirement-verifier.md`. The [Skills](./index.md) catalogue lists the skill.
