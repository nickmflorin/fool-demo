<!-- Generated from .rule-library/ai/agent-frontmatter.md by `yarn rules:build` — edit the library file, never this one. Rule body: 12caffc2aa2c -->

# Agent Frontmatter

Every definition under `.claude/agents/` pins the pair it runs on and declares the tiers a call may
choose instead.

## The Pin
- **`model` is an alias**: `haiku`, `sonnet`, `opus` or `fable`.
- **`model` is never `inherit` and never a full model ID**, which no `models` key can name.
- **`effort` is a level**: `low`, `medium`, `high`, `xhigh` or `max`.
- **Neither is omitted.**

## The Tiers
- **`models` is required, and is a map keyed by alias.**
- **A value is `all` or a list.**
- **A list is non-empty, carries no duplicate, and admits exactly the levels it names.**
- **A blank value is refused**, such as `haiku:`, and so is a list naming all five levels, which is written `all`.
- **The pin is a pair `models` admits.**

## Only Documented Keys
- **The frontmatter carries only the keys Claude Code documents for a subagent, and `models`, the one addition.**

Full rule: .rule-library/ai/agent-frontmatter.md
