<!-- Rule-sync: 12caffc2aa2c -->

# Agent Frontmatter

This page argues why every definition under `.claude/agents/` pins its model and effort, declares
the tiers a call may choose instead, admits its own pin, and carries only the frontmatter keys
Claude Code documents.

## Why the Pin Is Required

A call to an agent may name a `model` and an `effort`, and where it names neither, the definition's
own pair decides what the agent runs on. A definition that leaves either out hands the choice to the
session that dispatched it, so the agent runs on whatever model and effort that session happens to
hold.

The `agent-tier` hook judges a call from the call's own input and the definition it names. The
dispatching session's tier is in neither, so a definition with no pin runs on a pair the hook cannot
see and therefore cannot refuse. An alias is required rather than `inherit` or a full model ID for
the same reason: `inherit` names no model at all, and a full ID names one that no key of `models`
can admit.

```yaml
# Correct: the pair is stated, so the hook judges the call against a known model and effort.
model: sonnet
effort: medium

# Disallowed: the model is the dispatching session's, which no hook input carries.
model: inherit
effort: medium
```

## Why the Tiers Live in the Definition

The tiers say which pairs a call may ask for in place of the pin: `models` maps each model the agent
may run on to `all`, which admits every effort level, or to a non-empty list of levels, and a model
it leaves out is not admitted. `model` and `effort` stay top-level keys beside it because Claude
Code reads them. Declaring the tiers beside the pin puts the agent's default and its limits in one
visible place, so a reader of the definition sees what the agent costs at most without opening the
hook.

Every value states its range outright. A blank value such as `haiku:` is refused, and a list naming
all five levels is refused and written `all`, so `all` is the one spelling of an unlimited model. No
definition under `.claude/agents/` admits Haiku, `xhigh` or `max` today, which is a choice each
definition makes and no check requires.

The pin is checked against those same tiers. A definition whose pin its own tiers refuse would be an
exception to itself, admitted by nothing but the fact that it is the default, and a reader could no
longer take the tiers as the agent's whole range.

```yaml
# Correct: the pin is one of the pairs the tiers admit.
model: sonnet
effort: medium
models:
  sonnet: [low, medium]

# Disallowed: the pin runs at a level its own tiers refuse to any call.
model: sonnet
effort: high
models:
  sonnet: [low, medium]
```

## Why Only Documented Keys

Claude Code reads the frontmatter keys it documents for a subagent and ignores every other key
without an error. A key that is unknown or misspelt therefore changes nothing and says nothing: the
author believes a limit is in place, and the agent runs as though the line were absent. Holding the
frontmatter to the documented keys, with `models` the one addition, turns that silent no-op into a
reported failure.

```yaml
# Correct: `models` is the one key the repository adds, and the agent-tier hook reads it.
models:
  sonnet: [low, medium]

# Disallowed: `maxEffort` is not a documented key, so Claude Code drops it without a word.
maxEffort: medium
```

## What the Frontmatter Rule Costs

Every definition carries three keys it could otherwise leave to defaults, and a new agent's author
decides its tiers when the agent is written rather than when a call first needs a different pair. A
key Claude Code adds to its documentation is unusable here until the validator's list of documented
keys is updated to include it.

## What Enforces the Frontmatter Rule

Two mechanisms hold the frontmatter, one in CI and one at the call:

- **`yarn agents:check`**, a step of CI, reads every definition under `.claude/agents/` and rejects
  a missing or malformed pin, a missing `models`, a blank value, an empty list, a duplicate or
  unknown level in a list, a list naming all five levels, a pin the tiers refuse, and any key
  outside the documented set, `efforts` among them.
- **The `agent-tier` hook** denies a call to a definition that fails the same check, so an invalid
  definition is never dispatched on a pair the session cannot see.

The enforcement is partial: the check holds the shape of the frontmatter, and whether the tiers
chosen suit the agent's work is the author's and the reviewer's judgment.
