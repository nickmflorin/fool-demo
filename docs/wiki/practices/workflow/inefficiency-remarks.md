<!-- Rule-sync: 59ead1d9c0b3 -->

# Inefficiency Remarks

This page sets what a session does when it notices that it, or an agent it dispatched, spent more
than the work needed.

## Content

A session that has just watched an agent burn through a budget knows something the repository does
not: which missing signal, brief line or tool made the work expensive. That knowledge is worth the
most at the moment it is noticed, and it is lost the moment the session ends. A remark such as "next
time, starting from the stack trace would save most of that" states the lesson to the one reader who
cannot act on it later. No later session reads the transcript, so the next agent pays the same cost,
and the developer has to notice the pattern across sessions and ask for the fix by hand.

The rule therefore treats the remark as the start of a fix proposal. It narrows the friction section
of
[Questions to the Developer](./questions-to-the-developer.md#friction-is-put-to-the-developer-at-the-end-of-the-turn),
which already asks for options and a question when a step proves slow, to the remark itself: the
moment a reply describes how the work could have gone better, or what it cost past what it needed,
that reply owes the fix.

### What a Fix Is

A fix lives in the repository's own machinery, because only that reaches the next session: a rule, a
hook, a skill, an agent definition, a brief template, a script, or an error message that carries the
signal the agent was missing. A resolution to do better, or to brief the next agent differently, is
not a fix: nothing writes it anywhere a later session loads.

```text
Disallowed: a resolution, which no later session loads.
  "Next time I'll brief the agent to start from the stack trace."

Correct: a change to the brief template, which every later diagnosis brief carries.
  "The diagnosis brief template in the dispatch rule gains a line: start from the failure's first
   stack frame in the repository's own code."
```

### What the Reply Carries

The reply names the fix by the file or mechanism it changes, says what the next session does
differently and what declining costs, and asks whether to make it, with the same answer set every
where-or-when question offers. Asking rather than fixing keeps the flow unchanged until the
developer decides, as the friction section already requires: a change to a rule or a hook reaches
every contributor.

Other routes stand in for the question. Where the `improve` plugin's focus area describes the cost,
staging the observation with its options is the question, because the plugin raises it at the end of
the turn. Where the fix lands in code the pull request already adds or modifies, it is a defect in
the diff and is made there, per [Defects in the Diff](./defects-in-the-diff.md). Where the developer
already approved the fix, the reply says so, since asking again would repeat a settled question.

```text
Disallowed: the cost is reported and the reply moves on.
  "The agent ran over its budget by 30%, mostly re-reading the same three files."

Correct: the same report names the fix, and the turn ends on the question.
  "The agent ran over its budget by 30%, re-reading three files its brief could have quoted. Fix:
   the brief template asks for the excerpts the agent needs inline. The next agent skips the
   re-reads; without it, every brief of this shape pays them."
  AskUserQuestion: "Where does the brief template fix go?"
```

### Why a Hook Enforces It

The friction section existed before this rule, and the remark still went out bare: a prose rule read
at the start of a session does not reliably fire at the end of a long one. The `hindsight-proposal`
`Stop` hook closes that gap mechanically. It reads the final reply's text, with code blocks and
inline code removed so a quoted example never trips it, and holds the turn when the text carries
hindsight or overrun wording and the turn neither asked the developer nor staged an improvement
candidate with its options. The hold returns the turn to the session with the rule named, so the
proposal is written before the turn ends.

A word list cannot tell every remark from ordinary prose, and a reply owes no question where the fix
is already in the pull request or already approved. In each of those cases the held session answers
in one line that says which applies, so the false hold costs one continuation rather than a question
nobody needs.

```bash
# The hook's switch, read at each Stop: hold (the default), warn, or off.
HINDSIGHT_PROPOSAL_MODE=warn
```
