---
name: ai-adding-rule
description:
  Add a rule to the rule library, committed for every contributor or local to this machine, placing
  it by the library's path shape, writing its frontmatter and body, and reconciling it with every
  committed and local rule and skill (refusing what repeats, and updating or deleting what it
  contradicts, supersedes or leaves stale, in the same change); a local rule only ever changes local
  content, never committed. A committed rule is scaffolded with its wiki page, index entry, mirror
  and Rule-sync pin; a local rule is a .local.-marked library file with its mirror and link written
  by the same rules:build, and from a worktree it is written in the main checkout. Use when the
  developer says "add a rule", "make this a rule", "write a rule for", "codify this convention",
  "add a local rule", or invokes /ai-adding-rule. Not for changing or deleting a rule, which is
  ai-modifying-rule-skill, and not for a procedure that should load only when asked for, which is a
  skill and ai-adding-skill.
argument-hint: '[committed | local] <what the rule requires>'
---

# Add a Rule

A rule is a convention attached by path: it reaches every session that reads or writes a matching
file, whether or not anyone asks for it. A procedure that should load only when invoked is a skill
instead, and belongs to `ai-adding-skill`.

The rule is reconciled with every rule and skill already in force, committed and local, before a
line of it reaches the library, and whatever it repeats, contradicts, supersedes or leaves stale is
resolved in the same change. A local rule gives way to every committed item it meets: it is
narrowed, rewritten or dropped, and no committed rule, skill or page changes because of it. Invoking
it is the request `.rule-library/workflow/verification-commands.md` requires for the checks in step
8, and it covers those runs alone, once, after every edit is made.

## 1. Settle the Target

Ask when the request does not say:

| Target    | Binds                         | Faces                                                                                     |
| --------- | ----------------------------- | ----------------------------------------------------------------------------------------- |
| Committed | Every contributor             | Library file, wiki page, wiki index entry, generated mirror, `.claude/rules/` link        |
| Local     | This machine's sessions alone | `.local.`-marked library file, its generated mirror and link, all ignored by git. No page |

A local rule ranks below every committed one, per `.claude/rules/workflow/rule-precedence.md`, so it
can narrow a committed rule but never loosen one.

## 2. Place It by the Library's Path Shape

The stem is the rule's path under `.rule-library/`, hyphen-case, in the directory whose subject it
governs:

```bash
ls .rule-library/ .rule-library/<directory>/
```

- **Committed**: `.rule-library/<directory>/<stem>.md`, such as `workflow/secrets`.
- **Local**: the same path with the marker, `.rule-library/<directory>/<stem>.local.md`.

## 3. Decide the Granularity

Apply `.rule-library/ai/rule-granularity.md` before drafting. Name the construct the requirement
governs, the kind of code a write carries or does not, decided from the code it applies to whether
or not a gate exists for it, then read every rule in the directory step 2 chose and decide which of
three the requirement is:

| The requirement                                     | Do                                                                                                       |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Governs the construct an existing rule governs      | Extend that rule through `ai-modifying-rule-skill` instead of adding one, and stop here                  |
| Governs a construct no rule governs                 | Add a new rule for it, stemmed for its construct in full                                                 |
| Belongs beside a rule that already mixes constructs | Split that rule by construct first, into a folder of rules named for their constructs, then add this one |

- **A split is part of this change.** Step 5 reconciles it, and step 6 scaffolds each rule it
  creates and carries every face the granularity rule lists: the library files, the wiki pages and
  their pins, the mirrors, the gate entries, `RuleIdKeys`, the gate specs and every reference.
- **Propose a gate for every rule** the requirement adds or a split produces, wherever a pattern
  over the text can find its construct, and say so where none can. The proposal goes in the
  reconciliation step 5 presents.

## 4. Draft the Rule

Draft it in the session's scratchpad, never in the library, until step 5 clears it. A committed
library file opens with frontmatter in the nested shape, which `rules:check` requires of it:

```markdown
---
description: '<what the rule requires, in one line>'
paths:
  - '<glob the rule attaches on>'
select:
  acts:
    - 'design-document'
enforcement:
  - type: 'review'
    reviewers:
      - 'claude'
    classifications:
      - '<node>'
  - type: 'hold'
    severity: 'block'
---
```

A local library file keeps the flat keys, and the bullets below name each flat key beside the nested
one it stands for:

```markdown
---
description: '<what the rule requires, in one line>'
paths:
  - '<glob the rule attaches on>'
operations:
  - 'write'
review:
  - 'claude'
---
```

- **`paths`**: the globs the rule attaches on. Narrow beats broad: a rule about stylesheets attaches
  on stylesheets, never `**/*`. A glob names a declared token where one fits, such as
  `'**/*.<typescript>'` (`PathTokenExpansions` in `tooling/monorepo/src/config/rules.mts` declares
  them), and `rules:scaffold --glob` writes one as given. A token's name is understood from the
  monorepo's taxonomy or the file type, and the token holds the whole of what it names. A set that
  is only some of a kind, such as four of the ten tooling workspaces, stays an explicit list in the
  rule. A token is never invented to shorten such a list. A rule that attaches on a read keeps
  literal globs, because Claude Code expands nothing.
- **`description`**: required, one line, the requirement rather than the topic.
- **`select.acts`** (local: `operations`): required, the acts that load the rule, drawn from `read`,
  `plan`, `fence` and `design-document`, or `[]` for none. Each act carries its own condition:
  - `design-document` selects the rule for writes to the files its `paths` match, and stands for the
    local `write` and `create`.
  - A rule without `read` gets no `.claude/rules/` link.
  - `fence` holds a markdown page outside the rule trees on the rule where one of its code blocks is
    written in a file type the rule's `paths` name, so name it only where a snippet in a plan or a
    reference page should meet the rule as a real file would.
  - A local rule draws `operations` from `read`, `write`, `create`, `plan` and `fence`, and never
    names `create` beside `write`, which already covers it.
- **A `hold` entry in `enforcement`** (local: `write` or `create` among the `operations`): the rule
  holds a write until it has been read. `severity: 'block'` holds every write it governs, and
  `on: 'create'` narrows the hold to creating a file. A `complete` tool entry or a `model` entry
  never sits beside one.
- **A `review` entry in `enforcement`** (local: `review`): required, the reviews that apply the
  rule, its `reviewers` drawn from `claude` and `copilot`, or `[]` for none, and its
  `classifications` nodes from the classification registry. Two limits bind it:
  - Name `copilot` deliberately: Copilot's review loads every mirror naming it under one token cap.
  - The acts and the reviewers are never both empty, except for a rule a hook hands to the agent at
    a command, which `ReminderRuleIds` in `tooling/monorepo/src/config/rules.mts` names.
- **`binds.contexts`** (local: `audience`): a rule about comments, JSDoc blocks or documentation
  prose, which is any rule whose `select.text` (local: `scope`) names `jsdoc` or `comment`, names
  `main`, `prose-writer`, `references-sweeper`, `rules-condenser`, `comment-judge`, `jsdoc-rewriter`
  and `prose-rewriter`. The write gate keeps such a rule off every code-writing agent, whose comment
  and block writes it refuses instead, and `rules:check` refuses the rule without it, as
  `frontmatter.md` sets out.
- **A `tool` entry in `enforcement`** (local: `enforced-by` and `enforcement`): optional, where a
  checker enforces the rule. Its `by` lists each checker as `'eslint:<rule-id>'`, a script some
  manifest declares, `'constraints'` or `'cspell'`; its `covers` is `'complete'` where they decide
  every case, which leaves the review entry's `reviewers` empty and admits no hold, and `'partial'`
  where the rule leaves a judgment they cannot make.
- **No `paths`**: a committed rule that declares no `paths` governs the session, a rule about how a
  session works rather than what a committed file holds, and names no reviewer. A local rule says so
  with `governs: 'session'`, and one that also declares `paths` names `write` among its `operations`
  only beside an `applies-when` line, which `rules:check` enforces.
- **A `warn` hold** (local: `applies-when`): a `hold` entry with `severity: 'warn'` and a `when`,
  optional, and it changes how the rule loads, so declare it deliberately:
  - A rule that declares one holds no write: the gate lists it with the line on every write it
    governs until it has been read, and a `Stop` hook raises it once if the turn wrote a file it
    governed and never read it.
  - Declare it only on a rule about an act the text does not show, such as adding a dependency or
    moving a component, where no pattern over the file could tell.
  - The `when` is one sentence of at most 160 characters that opens with what the writer is doing
    (`'adding or changing a dependency'`), covering changing, moving and removing as well as
    writing. Write it from the rule's body, never from its `paths` or its description.
  - A rule with a `warn` hold has no gate entry, and the validator fails the pair.

Decide how the rule loads on a write before declaring any of that, from
`docs/wiki/reference/ai/rules/write-gate/index.md`, and read each key it declares against
`docs/wiki/reference/ai/rules/frontmatter.md`:

1. **A construct a pattern over the file's text can find** (a hook call, a class list, a comment):
   add an entry to the `TextDetectors` table in
   `tooling/monorepo/src/model/rules/selection/gates/detectors.mts`, written to over-match, with a
   spec for it, and a `block` hold. The hook then decides, and an agent cannot skip a rule that
   applies.
2. **An act the text does not show**: declare a `warn` hold.
3. **Neither**: declare a `block` hold. The rule holds every write its `paths` select, once per
   session, so keep `paths` narrow.

The body is a title, the requirement stated imperatively in its first paragraph, and a fenced
`Correct` and `Disallowed` example wherever the requirement has a shape a reader could get wrong. A
committed rule's body is worded as `.rule-library/documentation/rule-library-voice.md` requires,
with its argument written on the wiki page instead.

## 5. Reconcile It With the Corpus

Follow `.claude/skills/ai-modifying-rule-skill/references/reconciliation.md`: search every committed
and local rule and skill for the draft's subject, read each hit in full, classify it, and present
the reconciliation the precedence table produces, with the split and the gates step 3 decided.
Continue to step 6 once the developer approves it, and apply its actions on other items alongside
the rule's own faces.

## 6. Write a Committed Rule

Scaffold every face at once, then author the stubs. A split scaffolds each rule it creates the same
way, moves each section into the rule that governs its construct, and deletes the split rule's faces
through step 5 of `ai-modifying-rule-skill`. A part argued on its parent's page, which is the
default for a split, keeps no page of its own: delete the stub page the scaffold wrote, point the
part's `Parity` comment at the parent's page, and add the part's named pin,
`<!-- Rule-sync: <digest> <stem> -->`, under the section of that page that argues it:

```bash
yarn rules:scaffold add <directory>/<stem> --description '<description>' --glob '<glob>' \
  [--glob '<glob>'] [--exclude '<glob>'] --operations write --review claude \
  --classification <node>[,<node>] [--only claude]
```

Two flags carry a decision beyond the globs:

- **`--exclude`**: repeatable, and writes a `select.exclude` list, the globs the rule skips even
  where `paths` matches. Pass `--exclude '<spec-file>'` for a rule with no bearing on tests, so it
  never attaches on a spec file
- **`--classification`**: required, and a comma-joined list of nodes from the classification
  registry, such as `architecture.modules`. Pick the node nearest the rule's subject, and several
  where it spans more than one; the scaffold writes them as the `classifications` of the review
  entry in `enforcement`

- **Library file**: the drafted body below its frontmatter and its `<!-- Parity: … -->` comment. A
  paragraph only Claude can act on goes in an `<!-- only: claude -->` region.
- **Wiki page**: `docs/wiki/practices/<directory>/<stem>.md`, the same requirement argued (why it
  holds, what it costs, what it rules out) under the `<!-- Rule-sync: … -->` marker it opens with.
- **Index entry**: a line in `docs/wiki/practices/<directory>/index.md`, in alphabetical position
  with the entries below it renumbered, in the form the others take:

  ```markdown
  9. [Secrets](./secrets.md) — No credential and no `.env` file ever enters the repository
  ```

- **Rule id**: the rule's key in the generated `RuleId` is its stem's last segment, unless
  `RuleIdKeys` in `tooling/monorepo/src/config/rules.mts` gives it another. Add an entry there where
  the segment reads vaguely or another rule already takes it, then regenerate the identifiers with
  `yarn workspace @tooling/monorepo claude:ids`.

Then regenerate the mirror:

```bash
yarn rules:build
```

## 7. Write a Local Rule

Write `.rule-library/<directory>/<stem>.local.md` with the frontmatter and body from step 4, with no
`<!-- Parity: … -->` comment, and no wiki page. Then write its mirror and link, which the one build
writes for both corpora:

```bash
yarn rules:build
```

From a worktree, the rule is written in the main checkout: follow step 4 of
`.claude/skills/ai-modifying-rule-skill/SKILL.md`, which leaves the worktree, makes the edit and
runs the build there, returns, and re-syncs the worktree's copies.

Nothing committed names the local rule: no index entry, no cross-reference, no mention in a commit
message.

## 8. Check Once

Run the check once, after the last edit:

- **Committed**: `yarn rules:check`. The stub the scaffold pinned has since been rewritten, so the
  check names the digest the library body now has. Read the wiki page against the finished rule,
  then set its marker to that digest:

  ```markdown
  <!-- Rule-sync: <the 12-hex digest rules:check names> -->
  ```

- **Local**: `yarn rules:check`, which checks the local rules beside the committed ones and prints
  what it finds in them beneath its verdict, without failing on it. Report every local finding it
  prints: nothing holds on them, and a later run only repeats them.
