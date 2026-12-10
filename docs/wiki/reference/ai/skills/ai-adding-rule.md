# The `ai-adding-rule` Skill

`ai-adding-rule` adds a rule to the library, committed or local. It places the rule by the library's
path shape, drafts its frontmatter and body, and reconciles the draft with every rule and skill
already in force before any of it is written. Once a rule exists, it is changed or retired through
[ai-modifying-rule-skill](./ai-modifying-rule-skill.md).

## The Two Targets

A rule is added to one of two targets, which differ in where its library file lands and which other
faces it carries:

| Target    | Where it lands                              | What it carries                                                     |
| --------- | ------------------------------------------- | ------------------------------------------------------------------- |
| Committed | `.rule-library/<directory>/<stem>.md`       | A wiki page pinned by `Rule-sync`, an index entry, a mirror, a link |
| Local     | `.rule-library/<directory>/<stem>.local.md` | A `.local.`-marked mirror and link, all ignored by git, and no page |

The mirror and the `.claude/rules/` link follow the rule's frontmatter in either target: the link
exists only where a committed rule's `select.acts`, or a local rule's `operations`, names `read`. A
committed rule writes its frontmatter in the nested shape (`select`, `binds` and `enforcement`
beside `paths` and `description`), and a local rule keeps the flat keys. A rule gets no mirror where
it neither loads on an operation nor names `copilot` among its reviewers, or where its whole body is
fenced for Claude alone.

A local rule shares the committed path shape, so the mirror, the `.claude/rules/` link and the
write-scope readers reach it through the walks they already make. It ranks below every committed
rule and above existing code, per
[`workflow/rule-precedence`](../../../practices/workflow/rule-precedence.md).

A committed rule goes through `yarn rules:scaffold add`, which writes the library file, the wiki
page, the mirror and, where the rule attaches on read, the link, each as a stub that already passes
`yarn rules:check`; the index entry is written by hand, since the scaffold edits no `index.md`. A
local rule is written by hand, since the scaffold's stem shape admits no `.local.` marker, and
`yarn rules:build`, which writes both corpora, writes its mirror and link.

## The Frontmatter Decisions

The skill has the session decide how a write-only rule loads before it declares any field: a gate
entry in `tooling/monorepo/src/model/rules/selection/gates/detectors.mts` for a construct a pattern
finds in the file, an advisory line for an act the text does not show, or neither, which holds every
write the rule's `paths` select. The advisory line is a committed rule's `hold` entry with
`severity: 'warn'` and a `when`, or a local rule's `applies-when`, and it is one sentence opening
with what the writer is doing ("adding or changing …"), and it makes the rule advisory: it holds no
write, and a `Stop` hook raises it if the turn wrote a file it governs and never read it. The
validator fails one that is empty, longer than 160 characters, more than one sentence, not opening
that way, or on a rule that also has a gate entry. The mirror never carries it, because Copilot has
no write gate to show it to. What each field means and how the gate treats each kind of rule is
[the Rules module](../rules/index.md).

A rule's `paths` names a declared [path token](../rules/frontmatter.md#path-tokens) where one fits,
and `rules:scaffold --glob` writes one as given. Which sets a token may stand for, and why a rule
that attaches on a read keeps literal globs, is the Path Tokens section of
[Frontmatter Fields](../rules/frontmatter.md#path-tokens).

## Granularity

Before drafting, the skill applies
[`ai/rule-granularity`](../../../practices/ai/rule-granularity.md), and step 3 of the skill carries
the procedure.

## Reconciliation

The draft is reconciled with every committed and local rule and skill before any of it is written. A
draft that repeats what is in force is refused or folded into it, a local draft that a committed
rule contradicts yields to it, two committed rules that contradict are put to the developer to pick
between, and a committed draft deletes or updates the local rules it ports or contradicts, in the
same change. A local draft never changes committed content: wherever it meets a committed item, the
draft is what changes. [ai-modifying-rule-skill](./ai-modifying-rule-skill.md#reconciliation)
describes the procedure, which all three skills that manage the corpus share.

## Adding a Local Rule From a Worktree

A local rule is written in the main checkout, which holds the one copy. The skill follows the route
[ai-modifying-rule-skill](./ai-modifying-rule-skill.md#the-worktree-route) describes, and before
collecting candidates it refreshes the worktree's copies of the local rules so the comparison reads
the current set.

## Where the Pieces Live

The procedure is `.claude/skills/ai-adding-rule/`. `rules:scaffold add`, which writes a committed
rule's faces, is `tooling/agents/src/rules/scripts/scaffold/exec.mts`; `rules:check`, which checks
committed and local rules together, is `tooling/agents/src/rules/validation/check/exec.mts`, running
the parity checks in `tooling/agents/src/rules/parity/validate.mts`; and `rules:build`, which writes
both corpora's mirrors, is `tooling/agents/src/rules/scripts/build-instructions/exec.mts`.
