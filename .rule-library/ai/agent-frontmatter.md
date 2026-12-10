---
description:
  'An agent definition pins its model and effort, declares in `models` the pairs it may run at,
  admits its own pin, and carries no frontmatter key Claude Code does not document'
paths:
  - '.claude/agents/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['agents:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ai.agents']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ai/agent-frontmatter.md -->

# Agent Frontmatter

Every definition under `.claude/agents/` pins the pair it runs on and declares the tiers a call may
choose instead.

## The Pin

- **`model` is an alias**: `haiku`, `sonnet`, `opus` or `fable`.
- **`model` is never `inherit` and never a full model ID**, which no `models` key can name.
- **`effort` is a level**: `low`, `medium`, `high`, `xhigh` or `max`.
- **Neither is omitted.** A definition without one runs on the session's, which the `agent-tier`
  hook cannot see.

## The Tiers

- **`models` is required, and is a map keyed by alias.** A model left out is not admitted.
- **A value is `all` or a list.** `all` admits every effort level.
- **A list is non-empty, carries no duplicate, and admits exactly the levels it names.**
- **A blank value is refused**, such as `haiku:`, and so is a list naming all five levels, which is
  written `all`.
- **The pin is a pair `models` admits.** A definition is never its own exception.

```yaml
# Correct: the pin is admitted, and each list names the levels a call may choose on that model.
model: sonnet
effort: medium
models:
  sonnet: [low, medium]
  opus: [low, medium]

# Disallowed: the model is inherited, `models` refuses the pin's effort, `efforts` is an unknown
# key, `haiku` is blank, and the `opus` list names all five levels instead of `all`.
model: inherit
effort: high
efforts: [low, medium]
models:
  haiku:
  sonnet: [low, medium]
  opus: [low, medium, high, xhigh, max]
```

## Only Documented Keys

- **The frontmatter carries only the keys Claude Code documents for a subagent, and `models`, the
  one addition.**

Claude Code ignores any other key without an error, so an unknown or misspelt one changes nothing
and says nothing.

```yaml
# Correct: the levels are narrowed through `models`, which the agent-tier hook reads.
models:
  sonnet: [low, medium]

# Disallowed: `maxEffort` is not a documented key, so Claude Code ignores it and the agent's tiers
# never narrow.
maxEffort: medium
```

`yarn agents:check` rejects each disallowed form above, and the `agent-tier` hook denies a call to a
definition that fails the check.
