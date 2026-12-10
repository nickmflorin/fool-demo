---
name: ai-adding-agent
description:
  Add a subagent definition under .claude/agents/ by settling that no existing definition fits,
  naming it, choosing its tools, pinning its model and effort, declaring in models the pairs it may
  run at so its pin is admitted, writing its instructions, and validating it with agents:check. Use
  when the developer says "add an agent", "create a subagent", "make this an agent", "define an
  agent for", or invokes /ai-adding-agent. Not for dispatching an existing agent, which is the
  subagent-dispatch rule, and not for a procedure the main session runs, which is a skill and
  ai-adding-skill.
argument-hint: '[<agent name>]'
---

# Add an Agent

An agent definition is a file under `.claude/agents/` whose frontmatter Claude Code reads to launch
a subagent and whose body is the agent's standing instructions. This skill adds one that
`yarn agents:check` accepts. It never dispatches the agent it adds, and it never edits another
definition.

## 1. Settle That No Definition Fits

Read the definitions already there, and the `worker` agent's description in particular:

```bash
ls .claude/agents/
```

- **An existing definition fits**: dispatch it, and add nothing.
- **Only `worker` fits**: a task no narrower definition fits is `worker`'s. Add a definition only
  where the task recurs and something about it has to be fixed in the file: a narrower tool list, a
  hook, a tier it may not leave, or instructions every launch would otherwise repeat.

## 2. Name It

The name is hyphen-case and says what the agent does, such as `test-writer` or `pr-finding-refuter`.
It is the file's stem and its frontmatter `name`, and it is unique among the files above.

## 3. Choose Its Tools

`tools` lists the tools the agent needs and nothing else. An agent that only reads takes `Read`, and
`Bash` only where it runs commands. Leaving `tools` out gives the agent every tool, which only
`worker` should have.

## 4. Pin Its Tier and Declare the Tiers It May Run At

The frontmatter pins the pair the agent runs on when a call names none, and declares every pair a
call may name instead. `.rule-library/ai/agent-frontmatter.md` is the requirement:

```yaml
model: sonnet
effort: medium
models:
  sonnet: [low, medium]
  opus: [low, medium]
```

- **`model` and `effort`**: the cheapest pair that does the job. A writer or a fixer runs on Sonnet
  at medium unless its plan names another.
- **`models`**: start from the block above, and widen a model's list only where the agent's work
  needs it. A model left out is not admitted, and `all` admits every level. A blank value such as
  `haiku:` fails the check, and a list naming all five levels is written `all`.
- **The pin is one of the declared pairs.** A pin its own tiers refuse fails the check.

## 5. Write Its Instructions

The body opens with what the agent is for, then what it may and may not touch, what it never runs,
and what its report carries. It names the files a launch will hand it by kind, never by path.

## 6. Validate It

```bash
yarn agents:check
```

The check names each problem with the key it is on. Fix the frontmatter until it passes.

A session sees a definition only from the checkout it started in, so the agent is launchable once a
session starts in a checkout that holds the file. Say so in the report where the session that added
it moved into a worktree after it started.
