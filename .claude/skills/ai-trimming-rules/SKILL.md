---
name: ai-trimming-rules
description:
  Condense rules in the library to their requirements, moving each argued passage to the rule's wiki
  page and deleting each restatement, so that less text loads when the rule attaches. Targets come
  from yarn rules:cost, batches follow the lever (rescope, delete restatement, move argument,
  library register), each rule goes through a rules-condenser agent, and the dispatching session
  runs the preservation check and the rule validators once over the batch and sends every loss back.
  Use when the developer says "trim the rules", "condense this rule", "condense the rule corpus",
  "move the argument to the wiki", "shrink the always-loaded rules", "what should we condense next",
  or invokes /ai-trimming-rules. It changes a rule's form and never a requirement. It is not the
  audit that finds what to condense, which is ai-auditing-rules, and not a change to what a rule
  requires, which is ai-modifying-rule-skill.
argument-hint: '[<library directory or rule> ... | next] [L0 | L1 | L2 | L3]'
---

# Trimming Rules to Their Requirements

A library rule under `.rule-library/` loads whenever it attaches, and much of its text argues what
the rule's wiki page under `docs/wiki/practices/` already argues. This skill moves that argument to
the page, deletes what the rule restates elsewhere, and leaves every requirement, scope, exception
and example pair in the rule. The library stays the source of the requirement, and a condensed rule
is edited by hand afterwards like any other.

The skill never changes what a rule requires, never edits frontmatter, and never edits a `.github/`
mirror by hand. A rule whose requirement should change goes through `ai-modifying-rule-skill`. The
pull request is reviewed by a person, so the skill commits nothing and opens nothing unless the
developer asks.

## 1. Settle the Targets and the Lever

Targets come from the cost listing, which carries each rule's tokens, bytes, load tier and wiki page
size, largest first:

```bash
yarn rules:cost
yarn rules:cost --top 20
```

The request names a directory, a set of rules, or `next`. `next` takes the largest rules in the
directory the developer named, or in the largest directory where none is named. A finding the
`ai-auditing-rules` skill produced under its condensing or drift lens narrows a target to the
passages it names, and the skill applies only the findings the developer approved.

Name the base branch before reading a diff. It is the pull request's base, or the branch the request
named, never `origin/main` by default, and `yarn rules:preserve` takes it as `--base`.

Check that no other branch or open pull request edits the same files, since a condensed rule
conflicts with any edit to it. Search the open pull requests through
`mcp__github__list_pull_requests` and `git branch -r --no-merged <base>` for the target paths, and
report each hit before going on.

## 2. Batch by Lever

Each lever removes tokens at a different risk to what an agent does, and the batch size follows that
risk:

| Lever                    | What changes                                                   | Batch                                                        |
| ------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------ |
| L0, rescope              | `select`, a hold entry or `paths` narrowed, no content changed | Many rules; a reviewer reads frontmatter only                |
| L1, delete restatement   | Text restating a lint rule at `error`, another rule or itself  | Many rules, one kind of restatement per batch                |
| L2, move the argument    | Argued passages moved to the wiki page                         | Up to five rules sharing a subject, such as one directory    |
| L3, the library register | Requirements restated as list items and table rows             | One rule, until the saving of the register has been measured |

L0 is the exception to this skill's agents: it edits frontmatter, which the condenser never does, so
the dispatching session makes an L0 change itself, with the developer's approval of each rule's new
`select`, hold entry or `paths`, and the batch skips steps 3 and 5. Every other lever goes through
the condenser.

State the batches before dispatching any: each batch's rules, its lever, its size in tokens, and the
rules `yarn rules:cost` lists as write-only or review-only, since a rule that never attaches on a
read saves nothing for a session that only reads.

## 3. Dispatch One Condenser per Rule

Each rule goes to the `rules-condenser` agent, defined in `.claude/agents/rules-condenser.md`. A
batch of up to five rules sends one agent per rule, every agent of the batch in one message. Rules
in one batch hold disjoint files, since the agent owns its rule's library file and wiki page and
nothing else.

A brief names no rules to read. The agent makes its first edit to each file small, and the write
gate lists the rules that edit is held on.

Each brief names, by path:

- **The files the agent owns**: the library rule and its wiki page
- **The lever**, and the finding list where the audit produced one
- **The method**: the five steps below, which the agent file carries
- **The base**, so the agent can read the rule's text before any change

Never pass `model` or `effort` on the call, since the agent's frontmatter declares them and a
per-call value would override it. The brief names the files and the method and carries no conclusion
about which passages are argument. The agent returns text and runs no checker.

The five steps the agent follows for each rule:

1. **Classify** every passage as a requirement, an argument or a restatement
2. **Move** each argued passage to the wiki page, where the page does not already carry it, and in a
   section the move edits, replace a requirement the page restates word for word with a reference to
   the rule
3. **Rewrite** what remains in the library voice of
   `.rule-library/documentation/rule-library-voice.md`, stating each requirement once
4. **Pair** every example verdict with a `Disallowed` of the same concern, and replace an example
   that cites a real application file with one written for the page
5. **Report** the bytes before and after, what moved, and anything uncertain

## 4. Check the Batch Once

Run the checks after every agent has returned and never inside an agent, once over the combined
result. Format the files the agents wrote, then regenerate and re-pin:

```bash
node_modules/.bin/prettier-write <each library file and wiki page the agents wrote>
yarn rules:build
```

Re-pin each wiki page's `Rule-sync` marker and regenerate the mirror through the faces
`.claude/skills/ai-modifying-rule-skill/SKILL.md` names, rather than restating them here. Then run
the preservation check over every rule the batch touched, and the validators:

```bash
yarn rules:preserve --base <base> <rule> <rule> ...
yarn rules:check
yarn docs:links:check
yarn docs:paths:check
yarn docs:examples:check
```

Invoking this skill is the request for these checks, and a batch runs them once.

## 5. Send Each Loss Back

`yarn rules:preserve` reports what a condensed rule lost against the base: a code fence, a verdict
label, a number, a path, a limiting word such as `never` or `unless`, or a heading another file
links to. Every report is either explained or restored, and the skill does not decide which.

Send each rule with a report to a `rules-requirement-verifier` agent, defined in
`.claude/agents/rules-requirement-verifier.md`. Its brief names the rule's base text and its
condensed text by path and carries nothing about the condenser's classification, since an agent told
the author's conclusion tends to confirm it. The verifier lists every requirement the condensed text
lost or changed, quoted from both versions.

Then send each confirmed loss back to the `rules-condenser` that owns the rule, one dispatch for all
the losses of the batch, with the quoted passages. A loss that is an intended deletion, such as a
path cited only as an example, is recorded with its reason and sent nowhere. After the second
dispatch, run the checks of step 4 once more, scoped to the rules that were sent back. A rule that
still reports an unexplained loss after that is restored to its base text and put to the developer.

## 6. Report the Batch

Reply with the batch's rules, each one's library bytes and tokens before and after, the wiki page
bytes before and after, what moved, every preservation report with its explanation or its fix, and
the validators' verdicts. State plainly which checks did not run. Offer the next batch from
`yarn rules:cost` and do not start it.

Record the measured saving where the plan keeps it, since the saving tunes the method and decides
nothing about whether the next batch runs: every rule is condensed as far as it goes without losing
a requirement, however small the saving.
