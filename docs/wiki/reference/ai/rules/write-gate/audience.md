# Write Gate Audience

This page describes which agents the write gate holds, and the prose it defers to the writer that
may write it. How a write is judged is [The Write Gate](./index.md), and how a rule loads is
[Write Gate Loading Modes](loading.md).

## Audience

A rule may declare an audience in `binds.contexts`, the list of contexts that write under it (a
local rule may declare it as a flat `audience` key). A context is the main thread, named `main`, or
a subagent, named by the `name` of its agent definition. The gate reads the context from the
payload: only a hook fired inside a subagent carries an `agent_id`, so a call with none is the main
thread, named `main`, whatever `--agent` the session runs under, and a call with one takes the
context's name from `agent_type`. A rule that declares no audience governs every context.

A rule whose audience leaves the context out is dropped before the gate sorts the rest into held,
named and advised, so it is neither held nor listed for that context. On a markdown page, the rules
the page's own path selects are the exception: they hold every context, so an agent outside the
prose audience that writes a page is still held on the prose rules. The rules a page's code blocks
select keep the filter.

`LibraryRule.bindsContextOn` decides the exception for every reader of the audience, because a
markdown page is never a part that a rule's text selector names: a context list narrows a script's
comments and JSDoc blocks and never a page. The comment and JSDoc rules declare the prose audience,
`ProseAudience` in `tooling/monorepo/src/config/rules.mts`: the main thread and the agents that
write prose. The prose for every other agent is written afterwards, by the dispatching session or by
the `prose-writer` the `ai-sweeping-doc-debt` skill dispatches, from the report that agent hands
back.

### Prose Deferred

The audience of `code-quality/style/commenting/comments` is the prose audience. A context outside it
that writes a comment or a JSDoc block is denied under a `PROSE DEFERRED` heading, before any rule
is held. The denial tells the agent to make the same write without the prose and to put the why of
each changed declaration in its report: what a reader could not reconstruct from the code.

The denial fires on a script, for any write (an `Edit`, a `MultiEdit`, or a `Write` that creates or
replaces it) that adds or changes a comment that is not a directive, or a JSDoc block. Every write
is judged by a diff of the whole file's non-directive comments before and after it, as multisets of
text with the indent and any leading `*` stripped, so a moved, re-indented or untouched comment is
no change. These writes pass:

- A directive comment (`eslint-disable` and `eslint-enable`, `@ts-expect-error`, `@ts-ignore`,
  `istanbul ignore`, `cspell`, `@vitest-environment`, `prettier-ignore` and a `///` reference),
  which is an instruction to a tool and not prose
- An edit that only removes a comment or a block
- A mild edit to a comment or a block that already exists, defined below
- A write whose added text is carried from code the checkout already holds, a specifier-only edit
  and a format-only edit
- A file that is not a script, such as a markdown page

The denial never fires where the comment rule is missing from the library or declares no audience.

#### A Mild Edit

A mild edit changes no more of a comment or a block than a typo fix, a reflow or a rename would, so
it is neither denied under `PROSE DEFERRED` nor held on the prose rules, in every context. The gate
pairs each comment the write removes with the one it adds in the same place, between the same
unchanged comments and at the same position in every list of the syntax tree on the way to it (a
file's or block's statements, class, interface and enum members, object literal properties, array
elements, call arguments, switch clauses and JSX children), a trailing comment counting apart from a
leading one, and the edit is mild when every such gap holds equal counts, each pair is of one kind
(line, block or JSDoc), neither side holds a directive comment, and every pair passes a word diff
that ignores comment markers, the `*` prefixes and punctuation at a word's edges, and keeps a sign
before a number and a symbol-only token such as `<` as words. A pair passes where:

1. The words are the same in the same order, so only whitespace and line breaks moved.
2. Each changed word is an identifier the file's code no longer uses, replaced by one it now uses,
   as `@param {Env}` becomes `@param {CommandLineEnv}` in the write that renames the type.
3. At most three other words changed in the whole write, and no two of them are joined, under these
   readings:
   - Two changed words are joined when nothing, or only connectives, sit between them. A run of two
     changed words is a rewritten clause, so `returns null` becoming `throws` is not mild.
   - A changed reversing word, number or tag name is never mild, whatever the budget, and neither is
     the same words reordered, as `from the cache to the store` becoming
     `to the cache from the store`, nor an added sentence or clause, which a comment shows by
     carrying more tokens that end in `.`, `!`, `?`, `;` or `:` than it did, so a full stop that
     only moves to a new last word is not one.
   - A token is read after its closing brackets and quotes are stripped, and an abbreviation such as
     `e.g.`, `i.e.` or `etc.` ends no sentence.
4. The pair only removes words and adds none, so a block cut to its first sentence or a paragraph
   deleted from a block passes, and the removal costs nothing toward the three-word budget of item
   3, under these readings:
   - A removal of a reversing word, a number or a `@tag` keeps the full gate, because each changes a
     claim rather than shortening one.
   - A pair that removes words and also adds some is priced by item 3 as before, and a removal
     lowers the count of tokens that end a sentence, which item 3 already allows.
   - A comment or block removed whole is no pair, and passes as _An edit that only removes a comment
     or a block_ above.

The connectives are the articles, demonstratives, neutral prepositions, the forms of `be`, `have`
and `do`, pronouns and filler words that carry no claim of their own, `ConnectiveWords` in
`source/rewording.mts` listing each one. Adding or removing one counts toward none of the limits,
and a swap for a different connective costs a changed word, except between two articles or between
two forms of `be`, which `FreeSwapGroups` in `rewording.mts` lists.

Modals (`can`, `could`, `will`, `would`, `should`, `may`, `might`, `must`) and temporal or
directional words (`before`, `after`, `during`, `over`, `under`, `from`, `into`, `onto`) are not
connectives: changing, adding or removing one costs a changed word, and a single swap such as `must`
for `may` is mild on its own. Like a connective, one does not separate two changed words, so
`the parser will return` becoming `the lexer will emit` is a rewritten clause. `not`, `no`, `never`,
`only`, `always`, `but`, `if` and `without` are never connectives, because each one can reverse or
narrow a claim. The list leans toward free words, because a harmless edit refused costs more than a
rewrite missed.

A mild edit that adds no top-level declaration also drops every rule whose `select.text` names only
`jsdoc`, `comment` or both, so a write that renames code and corrects a block with it stays held on
the code rules and on no prose rule, while one that also adds a declaration stays held on the prose
rules too. A `Write` that replaces a whole file is never mild, because the recorder cannot rebuild
the text before it. The recorder skips a write that changes nothing but prose and only mildly, so
such a write leaves no ledger line. A write that also changes code, or a string literal, records the
declarations it touched as before.

#### The Doc-Debt Recorder

The recorder, the `record` mode on `PostToolUse`, writes a doc-debt ledger for such a context after
each `Edit`, `Write` or `MultiEdit` of a script. It lists the top-level declarations the write
touched that already carry a JSDoc block, whose block the write may have made stale, and the
exported ones the write introduced without a block.

A `doc-debt-report` hook on `SubagentStop` keeps the finishing agent running once with its
unreported ledger lines and has it copy them under a `Doc debt` heading in its final report, since
Claude Code delivers a `SubagentStop` hook's output to the subagent rather than to its dispatcher. A
`doc-debt-notice` hook on `PostToolUse` for the `Agent` tool tells the dispatching session, when a
subagent returns and the ledger holds a line it has not announced, how many ledger lines the session
holds and the command that reads them, so the sweep does not depend on the agent's report. It
remembers the lines it announced until a compaction, after which it announces them again. A
background agent's `Agent` call returns at launch, before the agent writes, so a
`doc-debt-commit-gate` hook on `PreToolUse` for `Bash` refuses a `git commit` that carries a file
with a ledger line from its own checkout, and a subagent's denial tells it to leave the commit to
the session that dispatched it. The `ai-sweeping-doc-debt` skill then reads the ledger with
`yarn rules:doc-debt --session <id>`, hands batches to the `prose-writer`, and clears what it
answered.

### Prose Only

The `prose-writer` agent is inside the prose audience, so `PROSE DEFERRED` never fires for it, and
it writes in-code prose and nothing else. A write from that context is denied under a `PROSE ONLY`
heading, before any rule is held and before the specifier-change, layout-change and carried-text
exits, when it:

- Creates a file
- Writes to a file that is not a script, a markdown page included
- Changes code or a string literal, replaces a file whole, or carries text the scanner cannot
  classify
- Changes a directive comment, its reason included
- Is an empty replacement, or a whitespace-only, punctuation-only, specifier-only or carried edit

An `Edit` or a `MultiEdit` whose changes are JSDoc blocks or other comments that are not directives,
and nothing else, passes on to the ordinary hold. A `Write` that replaces a file carries no
before-and-after text to classify, so it is denied too. The denial tells the agent to make the write
again touching only the block or the comment, and to report the code change it wanted as a finding,
since a code change, a new file or a page belongs to the dispatching session or a code agent.
