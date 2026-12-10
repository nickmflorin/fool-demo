---
description:
  'Look up before searching, delegate open-ended exploration to a Haiku subagent, and search
  directly only when the target is known'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/discovery.md -->

# Discovery

Look up before searching. Delegate open-ended exploration. Search directly only when the target is
known.

Discovery is information retrieval, not reasoning. A subagent handles it at a fraction of the cost.
More importantly, its intermediate results never enter this conversation, where they would persist
and be re-sent on every subsequent turn.

## The Decision

| Situation                                             | Do this                         |
| ----------------------------------------------------- | ------------------------------- |
| You know the file                                     | Read it directly                |
| One targeted `rg` or `git grep` with a known pattern  | Run it directly                 |
| Two or more searches before you find it               | Launch a Haiku Explore subagent |
| Open-ended: "how does X work", "where does Y get set" | Launch a Haiku Explore subagent |
| One short file you are about to edit                  | Read it directly                |
| Two or more files read for context before writing     | Launch a Haiku Explore subagent |
| Reading rules or docs to learn a convention           | Launch a Haiku Explore subagent |
| The rules a write's denial lists for a full read      | Read them directly, all at once |

- **Read a file directly when you know the file.**
- **Run one targeted `rg` or `git grep` with a known pattern directly.**
- **Launch a Haiku Explore subagent when two or more searches come before you find the target.**
- **Launch a Haiku Explore subagent for an open-ended question such as "how does X work" or "where
  does Y get set".**
- **Read one short file you are about to edit directly.**
- **Launch a Haiku Explore subagent when two or more files are read for context before writing.**
- **Launch a Haiku Explore subagent to read rules or docs to learn a convention.**
- **Read the rules a write's denial lists for a full read directly, all at once.**

The threshold is two. One search or one short read costs less than the subagent that would replace
it; the third search is where a direct approach has already lost.

The last row is the one exception to delegating a documentation read:

- **Only a `Read` issued in the context that writes, or a requirements card the gate delivered to
  that context, releases a hold.** A subagent sent to read the rules releases nothing for the
  context that sent it: its reads release only its own writes.
- **The gate's denial on the first write is the exact list, and it carries each held rule's
  requirements card, so the context that writes makes its first write and makes it again in line
  with the cards.**
- **A rule the denial lists for a full read, and a rule whose card is not enough, is read directly,
  every one in one message, so the reads run in parallel.**
- `yarn rules:governing <files>` lists every rule that can govern the files, and
  `yarn rules:governing --held <files>` what a whole-file write to them is held on.

<!-- only: claude -->

The write-scope hook is what holds the write: it denies a write until every write-only rule
governing the file has been read or carded (a rule with a gate in the hook's table only where the
statements or blocks the write changes carry the gate's construct). It records a read only from a
`Read` of the rule or its card file with no offset and no limit, for the agent that issued it, and a
card only once that agent's transcript shows the denial carrying it was received.

The subagent runs on Haiku whatever model the session runs on. A call that omits `model` takes the
agent definition's model, and this repository defines no Explore agent, so it takes the session's.
Pass `model="haiku"` on every call.

- **Pass `model="haiku"` on every Explore call.**

The `prefer-haiku-explore` hook enforces this in agent sessions. An Explore call whose `model` is
not `haiku` is denied, and the denial names the argument to add; other subagent types pass
untouched. `PREFER_HAIKU_EXPLORE_MODE=warn` downgrades the denial to injected context, and `off`
silences the hook. Every hook's switch, with its default and values, is
`docs/wiki/reference/ai/settings/hooks/overrides.md`.

<!-- /only -->

```text
Agent(subagent_type="Explore", model="haiku",
      prompt="Find where the kitchen web app resolves the active locale for a route, and which
              loader or middleware sets it. Return the file paths and the relevant code verbatim.")
```

A documentation read is delegated with three things in the prompt, and a prompt missing any of them
returns an approximation:

- **Name the exact file paths**: a subagent told to "read the testing rules" searches for them, and
  can return a different set than the one that binds.
- **Name the subject to extract**: "the placement rules for a new spec", not "what I need to know",
  so the return is the relevant part rather than the whole file.
- **Ask for the text verbatim**: a paraphrased rule is a rule the main model will deviate from
  without noticing.

```text
Disallowed: no paths, no subject, and a summary is what comes back.
  Agent(subagent_type="Explore", model="haiku",
        prompt="Read the testing rules and tell me what I need to know.")

Correct: the paths are named, the subject is narrow, and the return is the text itself.
  Agent(subagent_type="Explore", model="haiku",
        prompt="Read .claude/rules/code-quality/testing/spec-placement.md and
                .claude/rules/code-quality/testing/spec-structure.md. Return every rule on where
                a new spec file goes and how it is structured verbatim, with its code examples.")
```

## A Relayed Analysis Carries Every Finding

- **A session that relays a subagent's analysis or findings to the developer carries every
  substantive finding the agent reported.**
- **Where the reply leaves any out, it says how many and of what kind**, so a summary is never
  presented as the whole.
- **This governs a relay outside a review.** What a review presents stays
  `.rule-library/workflow/code-review.md`'s.

```text
Disallowed: the agent reported findings in three files, and the relay drops one file's without
saying so, so the developer asks again for the missing part.
  "The analysis found two problems in parse.mts and one in render.mts."

Correct: every finding is carried, or the reply names what it left out.
  "The analysis found two problems in parse.mts, one in render.mts and two in cache.mts: ...
   Left out: three style remarks in cache.mts, none affecting behavior."
```

## What Never Delegates

Four kinds of work never delegate:

- **Never delegate reading a file you are about to edit**, because an edit needs its exact current
  contents
- **Never delegate writing code.**
- **Never delegate architectural judgement.**
- **Never delegate reviewing for correctness.**

## Searching

Which tool searches what, and how to reach an ignored file, is
`docs/wiki/practices/workflow/tool-selection.md`.

Before searching for which package owns something, read `docs/wiki/reference/codebase-index.md`,
which holds one row per package, generated from the manifests, naming what each one is and how it is
built. It is authoritative for placement questions, and consulting it costs one read where a search
costs several.

- **Read `docs/wiki/reference/codebase-index.md` before searching for which package owns
  something.**

## Anti-Patterns

| Pattern                                          | Problem                                                    | Instead                                       |
| ------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------- |
| Three or more searches run in this conversation  | Every intermediate result persists and is re-sent          | Delegate to one Explore subagent              |
| Searching for something a rule already states    | Pays tokens for an answer already in context               | Re-read what is attached                      |
| A subagent for one short read                    | Its overhead exceeds the read                              | Read it directly                              |
| An Explore subagent spawned with `model` omitted | Retrieval runs at the session's rate                       | Pass `model="haiku"` every time               |
| Reading three rule files before implementing     | Loads thousands of tokens that never leave the context     | Delegate, and ask for verbatim                |
| A delegated doc read that names no file paths    | The subagent can read a different set than the binding one | List the exact paths                          |
| Accepting a paraphrased rule from a subagent     | The main model then works from an approximation            | Prompt for verbatim extraction                |
| A held write's rules read through a subagent     | It releases no hold, and the return costs the same context | Read them directly, every path in one message |
| A held write's rules read one per message        | Each read is a round trip, so a 50-rule hold is 50 turns   | Issue every Read in one message               |
| A relayed analysis that drops findings unsaid    | The developer takes a summary for the whole                | Carry every finding, or say what was left out |

- **Delegate to one Explore subagent where three or more searches would otherwise run in this
  conversation.**
- **Re-read what is attached rather than searching for something a rule already states.**
- **Read one short file directly rather than sending a subagent for it.**
- **Delegate reading three rule files before implementing, and ask for verbatim.**
- **Carry every finding of a relayed analysis, or say how many were left out and of what kind.**
