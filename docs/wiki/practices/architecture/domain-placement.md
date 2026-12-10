<!-- Rule-sync: 1ab068385157 -->

# Domain Placement

This page argues why code is placed and split by the domain and the specificity of what it does
rather than by which caller first needed it, and what that placement costs and rules out.

## Content

A declaration has two facts about it that are easy to confuse. One is what it is about: a coverage
report, a git ref, a rule's frontmatter. The other is who called it first. The second is the one in
view while the code is written, because the caller is the file open at the time, and filing the new
declaration beside it is the move that takes no thought. This page holds that the first fact decides
where the declaration goes. As the developer who set the rule put it, the location of code and how
it is broken apart follows domain boundaries and specificity, not where it is used: a skill that
needs some testing logic uses it, and that does not make the skill the place that defines it.

### What Belongs Here

This page decides which workspace and which module a declaration lives in across the repository, and
when a file is split because it carries two domains.

### What Does Not

Three neighboring subjects have pages of their own:

- **Where a file sits inside a tooling workspace's module, and which tooling workspace owns which
  subject**: [Tooling Modules](../monorepo/structure/packages/tooling/modules.md)
- **Whether a module should exist at all, and how deep its interface is**:
  [Module Depth](../code-quality/code-organization/module-depth.md)
- **What shape logic over the repository takes in the tooling workspaces, where the domain's part is
  a model and a consumer holds its flow alone**: [Tooling Models](./tooling-models.md)

## Placement by Caller Couples Two Domains

A declaration filed beside its first caller takes on that caller's vocabulary. Its name says what
the caller wanted from it, its parameters are whatever the caller had to hand, and its return type
is shaped for the caller's next line. None of that shows as a defect on the day it is written,
because the one caller is served perfectly.

The cost lands on the second consumer. It finds the logic inside a module named for someone else,
written in someone else's terms, and has three choices, all poor: import a file that belongs to
another feature and accept the coupling, copy the logic and accept the drift, or pull the logic out
of the first caller before it can start its own work. The third is the right outcome reached late,
after the logic has grown the first caller's assumptions into its signature.

```typescript
// Correct: the coverage reading speaks of a coverage report, so a second consumer imports it as is.
// @tooling/testing, src/coverage/report.mts
export const uncoveredLinesOf = (report: CoverageReport, path: string): readonly number[] => {
  /* ... */
};

// Disallowed: the same reading sits in the skill script that first needed it.
// @tooling/agents, src/skills/verifying/scripts/rerun/selection.mts
const uncoveredLinesOf = (report: CoverageReport, path: string): readonly number[] => {
  /* ... */
};
```

## The Domain Shapes How the Code Is Written

Placing a declaration in its domain decides more than which folder it sits in: it decides how the
code is written, and that is the larger benefit. A coverage reader written in the testing workspace
is written against a coverage report: it takes the report and a path, and returns lines. Written
inside a verification skill, the same reader tends to take the skill's run state and return what the
skill wants to rerun, because those are the values in reach.

Separating by domain from the start keeps the testing logic from being embedded in and jumbled with
the skill's logic, so another implementation can reuse it out of the box, without rewriting it and
without refactoring the first consumer. The consumer keeps what is genuinely its own: the order its
flow runs in, its options, and the decisions another consumer would make differently.

```typescript
// Correct: the skill's script holds the one decision that is the skill's own.
// @tooling/agents, src/skills/verifying/scripts/rerun/selection.mts
export const rerunsOf = (report: CoverageReport, changed: readonly string[]): RerunPlan => {
  /* ... */
};

// Disallowed: classifying a suite file is testing's concern, and declaring it here buries it in
// the skill's flow.
// @tooling/agents, src/skills/verifying/scripts/rerun/selection.mts
const isSpecFile = (path: string): boolean => {
  /* ... */
};
```

## The Test Is Reuse Unchanged

The rule needs a check a writer can apply without predicting the future, and "could another consumer
in the same domain use this unchanged" is that check. It does not ask whether a second consumer
exists, only whether one could import the declaration as it stands. A declaration that passes is in
its domain and written in its domain's terms. One that fails, because a second consumer would have
to copy it, fork it or strip the first caller's concerns out of it, is in the wrong place or has the
wrong shape, and usually both.

The most general level is a ceiling the subject sets, not a target. A declaration only one consumer
could ever use, such as the decision of which suites one skill reruns, is specific, and it stays
with that consumer. Hoisting it into a shared workspace would give that workspace a concept no other
member of the domain has.

## A Mixed File Is Split Before It Is Extended

A file that already carries two domains is split along the domain line before anything is added to
it. Extending the mix first makes the split more expensive with every change: each addition is
another declaration whose callers have to be repointed, and another chance for the two domains' code
to call into each other in ways that blur the line. Splitting first costs one move and keeps the
change that follows it in one domain.

## What Placement by Domain Costs

Placement by domain asks for a decision before the first line: which domain the code belongs to, and
whether that domain has a home. Where the domain's module or workspace does not exist yet, the cost
is creating it, which is more work than a function beside the caller. The rule accepts that cost on
the judgment that it is paid once, while placement by caller is paid again by every later consumer.

The dependency direction can still forbid the domain's workspace, where the consumer may not import
it. The declaration then stays where the consumer can reach it, and the split along the domain line
still applies inside that workspace.
