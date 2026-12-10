<!-- Rule-sync: ec17ead8e850 -->

# Write Scope

This page sets which ESLint rules a writer satisfies while writing and which it leaves to the fixer,
as the rule-scope catalog classifies them.

<!-- Parity: keep in sync with .claude/rules/write-scope.md and
.github/instructions/write-scope.instructions.md -->

## Content

An agent writing code owes every rule the configuration enables, and it cannot run the linter to
find out which it has broken: [Verification Commands](./workflow/verification-commands.md) reserves
that for the developer. So the question it has to answer at the keyboard is which rules it must
satisfy as the characters are written and which it can ignore because a tool will resolve them. Held
in the agent's head, that question is answered by guesswork, and the guess goes wrong in both
directions: reasoning spent on import order that the fixer would have sorted, and a string left at
140 characters because "the formatter handles it" (which it does not).

The rule-scope catalog in `tooling/eslint/src/agents/rule-scope.mts` answers that question per rule,
mechanically: a rule with a fixer is left to the fixer, a rule without one is satisfied by hand, and
a rule that needs a type program, the TypeScript compiler's view of a whole workspace's types, is
checked only when someone asks for the lint. The rule this page argues is the pointer every session
carries to that answer, and [Rule Scope](../reference/ai/rule-scope.md) is the answer itself: every
enabled rule by group, generated from the catalog and every workspace's configuration, and checked
in CI so it cannot describe a rule set that no longer exists.

### What Belongs Here

This page sets the three groups an enabled ESLint rule falls into, what each group asks of a writer,
and where the per-rule list lives.

### What Does Not

Three neighboring subjects have pages of their own:

- **What each hand-satisfied rule requires**: the practices page that argues that rule
- **Why a rule sits in the group it does**:
  [the eslint workspace page](../reference/workspaces/tooling/eslint/index.md)
- **When the checkers run**: [Check Schedule](../reference/workflows/checks/schedule/index.md)

## The Three Groups

Every ESLint rule the repository enables sits in one of three groups, and the group decides whether
the rule is the writer's to satisfy as it writes. Two terms recur in all three: the check runner is
the hook that formats and lints changed files on the repository's schedule, and `Stop` is the end of
an agent's turn, when the check runner passes over the turn's changed files. The three groups are:

1. **Satisfy While Writing**: every rule with no fixer
2. **Left to the Fixer**: every rule with a fixer that needs no type program
3. **On Request**: every rule that needs a type program

### Satisfy While Writing

Nothing rewrites a rule with no fixer, so the text has to be right as it is written, and a finding
the `Stop` pass hands back is a defect in the writing. The ones that bite most are
`@stylistic/max-len`, `no-console`, `no-restricted-imports` and `no-restricted-syntax`,
`@typescript-eslint/no-non-null-assertion`, `jsdoc/informative-docs` and
`jsdoc/require-description`, and `react/no-multi-comp`. Where a rule page exists for one of these
rules it attaches by path; the rest mean what they mean in any linter.

The two JSDoc rules judge text that only some contexts may write. They bind the context that writes
the block, the main thread or the prose-writer, because the write gate refuses a comment or JSDoc
write to every agent outside the prose audience. A code-writing agent outside it therefore has
nothing to satisfy them with: it leaves the declaration bare and reports its why, the part a reader
could not reconstruct from the code, so the prose-writer can write the block the rules then judge.
[Subagent Dispatch](./workflow/subagent-dispatch.md) carries that hand-off.

### Left to the Fixer

The sorters (`perfectionist/*`, `import-x/order`), `prettier/prettier`, and the `jsdoc/` shape rules
(`sort-tags`, `multiline-blocks`, `tag-lines`) are the bulk of the group. Spend no reasoning on
them: the check runner rewrites them at `Stop` and at a commit (the `eslint` entries of the check
schedule, set to `fix` by default) and lists what it rewrote, and no rule page documents them.
Writing them "correctly" first is waste. A sorter is reported rather than fixed after an edit,
because its fix moves lines the next edit into the same file was written against; it is fixed at
`Stop`.

#### Why the Second Group Has No Rule Pages

A rule page costs context on every session that attaches it, and it earns that cost only where the
text has to be right as it is written. A sort order, an import order, a quote style or a JSDoc tag
sequence is resolved by a fixer at the end of the turn whether or not the writer thought about it,
so a page about it pays for reasoning the fixer makes free. The convention follows from that cost: a
rule file never documents what a fixer resolves, and names the command instead.

The same convention yields a measure of the corpus. The check runner reports every finding it could
not rewrite, and the count of those per session is the measure of whether the first group's pages
are landing: a finding handed back at `Stop` is a page that was missed or a page that does not
exist, and either is a defect in the corpus rather than in the tool.

### On Request

The group holds `@typescript-eslint/no-floating-promises`, `no-unnecessary-condition`, the
`no-unsafe-*` family, and the type-aware rules that have a fixer, such as
`@typescript-eslint/dot-notation`, which the
[On Request table](../reference/ai/rule-scope.md#on-request) lists. No hook runs them; they surface
through `eslint:changed`, `mcp__eslint__lint-files` and CI. They are still the writer's to satisfy
(the group is about the cost of the program, not the kind of rule), and the LSP tool is how a
type-level constraint is settled while writing.

#### Why the Third Group Is Not the First

The type-aware rules are as much the writer's as the first group, and the reason no hook runs them
is cost alone: a type program is built per workspace and again for every workspace a changed set
touches, and the type-aware rules do not earn that at the end of every turn. The agent settles what
it can from one declaration (`hover` and `goToDefinition` answer a union's members or a return type
in one call) and leaves what only the checker can settle, such as whether an inference resolves
across a module boundary, to the request.
[Verification Commands](./workflow/verification-commands.md) carries that procedure.
