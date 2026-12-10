# Launching the Refuters

A requested refutation gives a correctness finding one independent attempt to kill it. The context
that formed a finding is the worst judge of whether it holds, since it already believes the
mechanism. A refutation runs only on request: no refuter launches unless the requester asks for one,
with `--refute` before the review or a `refute` reply after its findings are presented.

Two contexts launch refuters:

- **The `pr-reviewer` agent**: for its own findings and its lens reviewers'
- **The `pr-reviewing` skill's main context**: for the findings the built-in `/code-review` returns,
  which no `pr-reviewer` saw, and for every finding a `refute` reply after the presentation names

The agent is `.claude/agents/pr-finding-refuter.md`, which holds the rule's two questions, the four
verdicts and the instruction to break the finding rather than check it. Its tools are `Read`, `Bash`
and `WebFetch`, and the hook its file declares refuses every shell command outside a list of reads.

## What a Refuter Is Told

Launch one refuter for each eligible correctness finding, or for each finding a `refute` reply
named, all in one message. The prompt carries the pinned head, so the refuter reads the line the
claim names rather than the working tree's, and otherwise only the claim, verbatim, with the
replacement snippet where the finding carries one:

```text
File: <file>:<line>
Checkout: <the absolute path of the checkout the review runs in>
Head: <head_sha>
The claim: <mechanism, verbatim>
It is said to fail when: <failure scenario, verbatim>
Replacement: <the finding's replacement snippet, verbatim, where it carries one>
```

Never add the reasoning that led to the finding. A refuter handed the argument checks the argument,
and the pass is worth running because the refuter has never seen it.

```text
Disallowed: the reasoning travels with the claim, so the refuter re-reads an argument it was given.
  "File: roster.service.ts:88. I think this fails because the cache is cleared before the read, and
   the read then sees an empty map, so the second caller gets undefined."

Correct: the claim and its failure scenario, verbatim, and nothing about how they were reached.
  "File: services/api/src/roster/roster.service.ts:88
   Head: 9d0e7c3
   The claim: the roster is read after its cache entry is cleared.
   It is said to fail when: two requests for one room arrive within one tick."
```

## Choosing a Refuter's Model and Effort

A refuter never runs above medium effort. The agent file pins `model: sonnet` and `effort: medium`,
and every launch passes `effort: "medium"` as well. The launch passes `model: "opus"` when the
claimed path crosses files, rests on a framework's documented behavior, or turns on timing or
concurrency, and leaves the agent's Sonnet for a claim confined to one file. The
`CLAUDE_CODE_EFFORT_LEVEL` environment variable overrides both the agent file and the launch.

## What a Verdict Becomes

Each verdict becomes the finding's state by the table in `code-review.md`'s refutation section:
confirmed, refuted, latent or contested. A latent finding carries the edit that would break it and
the file that edit lands in, and a contested one carries the blocker the refuter named. The
arithmetic reported for each source is raised, confirmed, latent, refuted, contested and unrefuted.

A verdict decides whether the finding is proposed for leaving out, never how it is rated:

- **A refuted finding**: it is kept, its body states the enforcer the refuter named, and it is
  marked for leaving out, so the session puts it to the developer and it posts unless the developer
  confirms leaving it out.
- **Every other finding**: it is rated as the impact and likelihood grid, the band, the requested
  severity, the floors and the affects cap rate it, and no verdict caps its rung. Every such finding
  carries a rating, because a refuter is launched only for a correctness claim, which is a defect; a
  non-defect carries none.
- **A confirmed or latent verdict that names part of the claim as wrong, or carries a caveat**: the
  context that launched the refuter revises the finding's body to what the refuter established,
  assesses its impact and likelihood (and floors) again against the revised claim, and classifies it
  again.
- **A latent finding**: it is always that case. It is correct, with the caveat that no path reaches
  it today and an unenforced invariant elsewhere holds it, so it is presented as fragility, never as
  a bug, and its likelihood reflects that.

## When a Refuter Cannot Run

Where no agent can be launched, the pass is downgraded rather than skipped: the launching context
takes a separate adversarial pass over each finding under an explicit instruction to break it, and
names that form in the arithmetic, since a reader cannot tell the two apart from the counts. A
finding no pass of any kind attempted is unrefuted, never confirmed.
