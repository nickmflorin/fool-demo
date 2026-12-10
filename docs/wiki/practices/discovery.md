<!-- Rule-sync: ea5419f5632f -->

# Discovery

This page sets how a session finds things without loading more context than the answer is worth.

## Content

Discovery is information retrieval rather than reasoning, and the two have different economics. A
subagent runs `rg` and `Read` exactly as well as the main model does, at a fraction of the cost, but
the saving that matters is not the per-call rate. It is that a subagent's intermediate results never
enter the session's own conversation.

Keeping a subagent's intermediate results out of the conversation is the whole rule. A search the
session runs itself costs its tokens once and then again on every subsequent turn, because the
conversation is re-sent each time. Documents read directly persist at full length for the rest of
the session; the same documents read by a subagent come back as extracted findings, an order of
magnitude smaller. The direct read is not slightly more expensive; it compounds.

### What Belongs Here

This page sets when a session searches directly, when it delegates to a subagent, what a session
relaying a subagent's analysis to the developer carries, and what never delegates.

### What Does Not

Two neighboring subjects are covered elsewhere:

- **Which tool a session reaches for once it has decided to search**:
  [Tool Selection](./workflow/tool-selection.md)
- **What a review presents of the findings it formed**: [Code Review](./workflow/code-review.md)

## The Decision

A Haiku Explore subagent is an `Agent` call with `subagent_type="Explore"` and `model="haiku"`.
Whether a lookup runs in the session or goes to one turns on what is already known and how many
searches it would take:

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

The threshold is two, and it is a threshold rather than a preference because both errors are real. A
subagent spawned for one short read costs more than the read. Three searches run inline have already
cost more than the subagent would have, and the third is usually the one that finds nothing.

### The Subagent Runs on Haiku

A subagent saves the context its results would fill and the per-call rate of the model doing the
retrieval. The rate is the smaller of the two savings. It is still a saving, and it is the one a
session forfeits by accident. Retrieval (running `rg`, opening a file, returning what it says) gains
nothing from a stronger model, so the subagent runs on Haiku whatever model the session itself runs
on. A session started on a larger model has no reason to carry that model into its searches.

Leaving `model` out of an `Agent` call does not pick Haiku. An `Agent` call that omits `model` takes
the model from the agent definition, and where no definition exists it inherits the session's. This
repository defines no Explore agent, so an unpinned Explore call on a large-model session is a
large-model subagent doing retrieval: the context saving is kept and the rate saving is thrown away.
The rule therefore names Haiku in every delegation row of the decision table rather than only in its
example call, and `model="haiku"` is passed on every call.

Text in a table raises how often a session passes `model="haiku"`; it does not make it certain. The
`prefer-haiku-explore` hook makes it certain. It runs before every `Agent` call, denies an Explore
launch whose `model` is anything but `haiku`, and names the one argument to add, so the cost of the
denial is a reissued call rather than a lost turn. It gates only the Explore type: a general-purpose
or planning subagent may need the session's model, and a hook cannot read intent off a prompt. Its
modes match the repository's other guard hooks: `PREFER_HAIKU_EXPLORE_MODE=warn` lets the call
through with the same text injected as context, and `off` silences the hook. Every hook's switch,
with its default and values, is [Hook Overrides](../reference/ai/settings/hooks/overrides.md).

```text
Agent(subagent_type="Explore", model="haiku",
      prompt="Find where the kitchen web app resolves the active locale for a route, and which
              loader or middleware sets it. Return the file paths and the relevant code verbatim.")
```

### A Documentation Read Names Its Inputs

Delegating a documentation read moves the reading out of the conversation, and what comes back is
only as good as the prompt that sent it. Three things go in the prompt, and a prompt missing any of
them returns an approximation:

- **The exact file paths**: a subagent told to "read the testing rules" has to find them first, and
  the set it finds is not guaranteed to be the set that binds. Naming the paths removes the search
  and the guess together.
- **The subject to extract**: "the placement rules for a new spec" rather than "what I need to
  know", so the return is the relevant part of the file and not the whole of it (the point of
  delegating was to keep the whole of it out of context).
- **Verbatim**: a subagent that summarizes a rule hands the main model an approximation, and the
  main model then writes code against the approximation without any signal that it has drifted,
  which is worse than not having read the rule, because it feels informed.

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

### A Held Write Reads Its Rules Directly

The decision table's row for the rules a write's denial lists for a full read reverses the
delegation preference. A write-only rule is one whose frontmatter's `select.acts` names
`design-document` and not `read`, so it has no link under `.claude/rules/` and never attaches when a
file is read. A write is held when the write-scope hook, which runs before every edit, denies it
until every write-only rule governing the file has been read in the session, and the hold exists so
the rule's requirements are in the context that writes. A rule with a gate in the hook's table
governs the write only where the file, as the write leaves it, carries the construct the rule is
about, so a write to a file without that construct is never held on it. Two things put the
requirements in that context, and so release the hold:

- **A `Read` of the rule, or of its card file**, issued in that context
- **The rule's requirements card**, which the hook's denial carries and the context receives with it

A subagent sent to read the rules runs in the background, so its `Agent` call returns before it has
read anything, and what it reads later lands in its own context. The hook records those reads for
the subagent alone, so they release its own writes and none of the context that sent it.

Even if a subagent's reads released the hold, neither of delegation's savings would apply. A
delegated read saves context because the subagent's reading stays out of the conversation and only
an extract comes back; a rule a write is held on has to come back whole, verbatim, because an
approximation of it is the drift the hold exists to prevent. What comes back therefore costs the
same context a direct read would have, and it arrives later, because the subagent regenerates the
text it read, token by token and in series, where `Read` calls issued in one message run in parallel
and land as the files' own bytes.

The hold names its rules when it denies a write, and it names every rule that write is held on at
once, with each rule's requirements card under its WRITE GATE heading. The context that writes
therefore makes its first write and makes the same write again in line with the cards, which lands.
Only the rules the denial lists for a full read (a thin card, or one past the denial's budget) and
any rule whose card is not enough are read in full, all in one message. The denial costs one refused
write and is the only exact list. `yarn rules:governing <files>` prints every rule whose paths match
the files and applies none of the gates, and `yarn rules:governing --held <files>` applies them to a
whole-file write to an existing file. Both are upper bounds for an edit, because the hook judges an
edit on the top-level statements it changes, so reading either list before the first write pays for
rules that write may never draw.

The hook records a read only from a `Read` of the rule or its card file with no offset and no limit,
for the agent that issued it. The delegated route stays the one where the rules are wanted for
orientation rather than to clear a hold, because there the subject handed to the subagent narrows
the return.

## A Relayed Analysis Carries Every Finding

Delegation keeps a subagent's reading out of the conversation, and the report it returns is the
whole of what the session knows about the work. When the session relays an analysis or a set of
findings from that report to the developer, the relay is the only copy the developer sees. A summary
that drops part of it reads exactly like a complete one. In the failure this section answers, a
session relayed an agent's analysis as a summary that dropped one file's findings, and the developer
had to ask again for the part that was missing.

A session that relays a subagent's analysis or findings therefore carries every substantive finding
the agent reported. Where it leaves any out, the reply says how many and of what kind, so the
developer can tell a summary from the whole and ask for the rest without guessing that it exists.
This governs a relay outside a review: what a review presents of the findings it formed is
[Code Review](./workflow/code-review.md)'s, which already holds a review to the same standard.

```text
Disallowed: the agent reported findings in three files, and the relay drops one file's without
saying so, so the developer asks again for the missing part.
  "The analysis found two problems in parse.mts and one in render.mts."

Correct: every finding is carried, or the reply names what it left out.
  "The analysis found two problems in parse.mts, one in render.mts and two in cache.mts: ...
   Left out: three style remarks in cache.mts, none affecting behavior."
```

## What Never Delegates

Four kinds of work stay in the session rather than going to a subagent:

- Reading a file the session is about to edit, because an edit needs the file's exact current
  contents rather than a description of them
- Writing code
- Architectural judgement
- Reviewing for correctness

The dividing line is whether a faithful summary would serve. For retrieval it would; for reasoning
the summary _is_ the work, and delegating it means accepting someone else's conclusion.

## Searching in This Build

Which tool searches what in this build, and how to reach a file `.gitignore` hides, is
[Tool Selection](./workflow/tool-selection.md). It loads in every session beside this page's rule,
so what it says about this build's search tools is stated in that one place.

### Look Up Before You Search

Which package owns something is a question with a known file to read, the decision table's first
row. [Codebase Index](../reference/codebase-index.md) carries one row per package: its path, its
name, the manifest kind that identifies it, and what it is. It is generated from the manifests and
CI fails when it drifts, so it can be trusted without verification.

The index makes "which package owns X" a read rather than a search, which is the whole economy this
page argues for. A search costs several tool calls whose intermediate results persist in context;
the index costs one read of a table built for exactly this question.

## Anti-Patterns

Ten patterns recur in discovery, each with the cost it carries and what replaces it:

| Pattern                                          | Problem                                                    | Instead                                       |
| ------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------- |
| Three or more searches run in this conversation  | Every intermediate result persists and is re-sent          | Delegate to one Explore subagent              |
| Searching for something a rule already states    | Pays tokens for an answer already in context               | Re-read what is attached                      |
| A subagent for one short read                    | Its overhead exceeds the read                              | Read it directly                              |
| An Explore subagent spawned with `model` omitted | Retrieval runs at the session's rate                       | Pass `model="haiku"` every time               |
| Reading three rule files before implementing     | Loads thousands of tokens that never leave the context     | Delegate, and ask for verbatim                |
| A delegated doc read that names no file paths    | The subagent can read a different set than the binding one | List the exact paths                          |
| Accepting a paraphrased rule from a subagent     | The main model works from an approximation                 | Prompt for verbatim extraction                |
| A held write's rules read through a subagent     | It releases no hold, and the return costs the same context | Read them directly, every path in one message |
| A held write's rules read one per message        | Each read is a round trip, so a 50-rule hold is 50 turns   | Issue every Read in one message               |
| A relayed analysis that drops findings unsaid    | The developer takes a summary for the whole                | Carry every finding, or say what was left out |
