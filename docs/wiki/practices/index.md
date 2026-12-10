# Practices

This division is the prescriptive half of the wiki: it holds the conventions the repository expects
code to follow, each with the reasoning behind it.

## Sections

1. [Discovery](./discovery.md): How to locate code and documentation without loading more context
   than the answer is worth
2. [Write Scope](./write-scope.md): Which ESLint rules to satisfy while writing and which to leave
   to the fixer, as the rule-scope catalog classifies them
3. [ai/](./ai/index.md): How the AI harness's own corpus (the rules, skills, agents and hooks that
   steer a session) is shaped
4. [architecture/](./architecture/index.md): Where a responsibility lives and what shape carries it,
   covering placement by domain and behavior on the tooling models
5. [code-quality/](./code-quality/index.md): How code reads, covering readability, the `style/`
   rules on comments and the rest of the surface, how code is arranged into files and modules, and
   the guardrails it answers to
6. [documentation/](./documentation/index.md): How documentation itself is written (page shape and
   cross-referencing)
7. [monorepo/](./monorepo/index.md): Where configuration may live, what a workspace declares, and
   how dependency versions are governed
8. [testing/](./testing/index.md): What a test suite may reach, and where the line between a unit
   test and an integration test falls
9. [ui/](./ui/index.md): How the shared components are composed (which form to reach for, and what a
   surface built from them may not do)
10. [workflow/](./workflow/index.md): How a session conducts itself (agent behavior, checkout
    isolation and tool selection)
11. [workspaces/](./workspaces/index.md): Conventions that bind one named workspace rather than
    every package, such as how the code inside a particular app or library is laid out

Each child module carries its own index naming its rules.

## Structure

Child modules at this level are `[domain]/`, one per area of practice the rules govern. An area is
the thing a rule is _about_: the AI harness's own corpus, where a responsibility lives, the code,
the documentation, the monorepo's configuration, the reach of a test suite, the shared interface,
the session's own conduct, one named workspace. A new **kind** of rule inside an existing domain is
a page within that domain, not a new domain beside the others. A rule that would need a domain of
its own needs an argument for why no existing domain covers it.

`monorepo/` and `workspaces/` divide on scope rather than subject, the way
[reference/](../reference/index.md) already divides them: a rule every package answers to is
`monorepo/`, and a rule that binds one workspace by name is a page under
[workspaces/](./workspaces/index.md), in a directory named for that workspace.

The axis shifts at this level. The parent, [wiki/](../index.md), is organized by voice; below
`practices/` the voice is fixed at prescriptive and the domain is what distinguishes one child from
the next.

## Content

Where [Reference](../reference/index.md) describes how things _are_, this division states how things
should be _written_, and argues the case, so a reader can tell a considered convention from an
accident.

### What Belongs Here

A page belongs under `practices/` when it tells a reader what to do: a rule, a convention, a policy
with a rationale. If the page could be reduced to an imperative an agent follows, it is a practice.

### What Does Not

A neighboring kind of page has a home of its own:

| Not this                                       | It goes here instead                |
| ---------------------------------------------- | ----------------------------------- |
| An explanation of how a system currently works | [reference/](../reference/index.md) |

A subject with both a prescriptive and a descriptive face becomes two pages, one in each division,
never one page with a pointer.

## Mirrored to the Agent Rule Trees

Every page under `practices/` has one imperative counterpart, the **library file**, and that file
has two faces the harnesses read: an index entry Claude Code attaches on, and a generated mirror
Copilot attaches on. All of them sit at the same path offset by one segment: the `practices/`
segment is what the rule trees drop, because everything in a rule tree is by definition a practice.
A page invented for the example shows the four paths:

```text
docs/wiki/practices/workflow/session-handoffs.md                  Argued prose, for humans
.rule-library/workflow/session-handoffs.md                 The source: body and frontmatter
.claude/rules/workflow/session-handoffs.md                        A symlink, attached on read
.github/instructions/workflow/session-handoffs.instructions.md    The same body, generated
```

Every counterpart resolves by path arithmetic alone (add or strip the leading `practices/` segment,
swap the filename suffix), so no registry or mapping table is needed, and a page added a year from
now requires no change anywhere else.

The library holds the body and the frontmatter that decides when it attaches. Three keys sit at the
top level and three group the rest:

- **`description`**: one line the harness shows
- **`paths`**: the globs the rule governs, where a rule that declares none governs the session
  rather than a file
- **`sources`**: where a rule declares them, the external pages its reviewer reads
- **`select`**: what loads the rule, where `acts` names the activities, `anticipates` the globs it
  attaches to that may match no tracked file on purpose, `exclude` the globs subtracted from
  `paths`, and `text`, `content` and `design-units` narrow it further
- **`binds`**: whom the rule binds, as `contexts`, the agents whose writes it holds
- **`enforcement`**: a list of entries, one per way the rule is enforced: a `hold` on the write, a
  `tool` that checks it, a `model` pass over the diff, and the `review` that applies it

The mirror is generated from it by `yarn rules:build` and never edited by hand. `applyTo` (a
comma-joined string) is translated from `paths` alone, and `excludeAgent` from the acts, the hold
and the review entry's reviewers together. A local rule, whose filename carries the `.local.`
marker, keeps the flat keys the nested ones replaced, such as `operations`, `review`, `audience` and
`applies-when`, and `yarn rules:check` refuses a flat key on a committed rule, naming the nested key
that replaces it. The wiki page is held to the looser contract of saying the same thing, since
argued prose cannot be byte-compared against a distillation, and pins the library body by digest so
a rule that moves without its page is reported.

`paths` is a list of positive globs, because no reader of it subtracts a `!` entry. Claude Code
documents no negation, VS Code reads a leading `!` in `applyTo` as a literal character, and the
repository's own matcher takes a `!` entry to match every path its pattern does not. That matcher is
shared by the write gate, the hook that holds a write until the rules governing the file are read,
and by the review bundle, the set of rules Claude's review loads for a diff.

Those two readers subtract `select.exclude`, a block list of globs, so a rule that has no bearing on
a test file stops holding a write to one and drops out of a review of one. Claude Code's read
attachment and Copilot's `applyTo` cannot subtract, so they go on applying the rule to every path
`paths` matches, and `yarn rules:check` fails a `select.exclude` glob that matches no tracked file:

```yaml
# Correct: the write gate and the review bundle subtract the test files from the rule's paths.
paths:
  - '**/*.tsx'
select:
  exclude:
    - '<spec-file>'

# Disallowed: the negation subtracts nothing, and the write gate holds every file in the repository.
paths:
  - '**/*.tsx'
  - '!**/*.test.*'
```

A glob in `paths`, `select.exclude` or `select.anticipates` may name a declared token, written
`<name>`, so a set of extensions, directories or whole globs is stated once instead of once per
member. `PathTokenExpansions` in `tooling/monorepo/src/config/rules.mts` declares the sets, such as
`typescript` (`ts`, `tsx`, `mts`, `cts`), `js-ts` (those and `js`, `jsx`, `mjs`, `cjs`),
`stylesheet` (`css`, `scss`, `sass`), `folder-group`, read from `FolderGroups`, and `spec-file`,
which stands for a whole glob. `'<folder-group>/**/*.<stylesheet>'` stands for the eighteen globs
the six folder groups and three stylesheet extensions make. Every reader of a rule's globs expands
them through the `globs` and `excludedGlobs` of `RuleFrontMatter`, so the mirror's `applyTo`, the
write gate, `yarn rules:governing`, the review bundle and the context budget see the literal globs,
and nothing is written back into the rule file. `yarn rules:check` fails a list that spells out what
a token declares, and `yarn workspaces:globs:check` fails when a token naming workspaces, such as
`react-workspace`, `react-router-app` or `service-workspace`, drifts from the manifests. A rule
whose `select.acts` include `read` spells its `paths` out, because Claude Code reads them from the
library file as written and expands nothing, and `yarn rules:check` fails a token there, as it fails
a token no set declares. `ReadAttachedPathSets`, in the same file, names the tokened form such a
rule's `paths` must equal, and `yarn rules:check` holds the rule to it. It also fails a `paths` glob
that matches no tracked file on a rule another of whose globs matches one: a glob naming a token
passes while any one of its expansions does. A rule none of whose globs matches a tracked file is
not failed, because the library keeps the rules for kinds of workspace the repository does not hold
yet, such as a React app, a NestJS service and a UI package.

A glob that matches no tracked file on purpose is written under `select.anticipates` instead: a
guard against creating a file the repository forbids, or a folder group or folder that has no member
yet. Every reader of a rule's globs takes a `select.anticipates` glob exactly as a `paths` glob,
through `RuleFrontMatter.globs`, so the mirror's `applyTo`, the write gate and the review bundle
attach the rule to it, and the unmatched-glob check skips it. A rule never lists a glob under both
keys, and `yarn rules:check` fails a `select.anticipates` glob that does match a tracked file,
because it then belongs in `paths`, where the check keeps it honest:

```yaml
# Correct: no .eslintrc file exists, and the glob keeps the rule attached when one is created.
paths:
  - '**/eslint.config.*'
select:
  anticipates:
    - '**/.eslintrc*'

# Disallowed: the glob matches no tracked file, so the unmatched-glob check fails the rule.
paths:
  - '**/eslint.config.*'
  - '**/.eslintrc*'
```

```yaml
# Correct: one glob states the rule's reach, and a new script extension is one edit to PathTokenExpansions.
paths:
  - '**/*.<js-ts>'

# Disallowed: the extensions are restated by hand, and the one that is missed reports nothing.
paths:
  - '**/*.ts'
  - '**/*.tsx'
  - '**/*.js'
```

For the readers that cannot subtract, an exclusion is written by naming what is included, a
directory or a file at a time, so a file inside a directory the list names cannot be left out of
them:

```yaml
# Correct: the rule trees are left out by naming every directory that is not one of them.
paths:
  - 'docs/**/*.md'
  - 'packages/**/*.md'

# Disallowed: the negation subtracts nothing, and the write gate holds every file in the repository.
paths:
  - '**/*.md'
  - '!.claude/rules/**/*.md'
```

A list written that way names the directories that exist when it is written, so a directory added
later falls outside the rule until its `paths` gain it.

### The Index, the Operations That Load a Rule, and the Reviews That Apply It

The harness scans `.claude/rules/` and nothing else, so whether a rule is loaded when a matching
file is read is decided by whether a symlink is there. That is the whole mechanism: a rule's body
never moves between trees, and its classification is a matter of what points at it.

Every committed rule declares `select` and a `review` entry in its `enforcement` list, and neither
has a default: `select.acts`, with the `hold` entry where the rule has one, decides the operations
that load the rule, and the review entry's `reviewers` name the reviews that apply it. What a rule
does is read off its file rather than inferred from a key it leaves out, and `yarn rules:check`
fails a rule missing either. Either may be empty, written `select: {}` or `reviewers: []`, but not
both, since a rule that loads on nothing and that no review applies is read by nothing. The one
exception is a rule a hook hands to the agent at a command no file marks, such as a commit or a
rebase: `ReminderRuleIds` in `tooling/monorepo/src/config/rules.mts` lists those rules, and
`rules:check` admits both empty for a rule it names:

```yaml
# Correct: the acts and the review entry are declared, so the rule's behavior is on the page.
paths:
  - '**/*.ts'
select:
  acts:
    - 'read'
    - 'design-document'
enforcement:
  - type: 'review'
    reviewers:
      - 'claude'
    classifications:
      - 'correctness.typing'
  - type: 'hold'
    severity: 'block'

# Disallowed: neither is declared, so the reader has to know what an absent key once meant.
paths:
  - '**/*.ts'
```

The operations are four activities, each declared as its item says:

- **`read`**: `read` in `select.acts`. The rule attaches when a matching file is read, through its
  index symlink, and the choice against a write-only rule turns on these:
  - A rule that holds writes without `read` has no symlink, costs a session nothing on a read, and
    is handed over by the `write-scope-reminder` hook the moment a matching file is about to be
    written.
  - The hook holds the write until every such rule has been read in the session (a rule with a gate
    in the hook's table only where the statements or blocks the write changes carry the gate's
    construct), so the agent reads the leaves a write needs rather than the whole subtree on every
    read. A read survives a compaction, so the hold is not repeated after one unless a machine sets
    `WRITE_SCOPE_COMPACTION_MODE=reset`.
  - A subtree whose rules load on read attaches every one of them the first time a matching file is
    read, whether or not the session goes on to write, and that cost is what a write-only rule
    saves.
  - A rule stays on read where it explains a shape a reader meets, such as the exhaustiveness and
    error-handling rules.
- **`write`**: `design-document` in `select.acts`, with a `hold` entry where the rule holds the
  write. The rule governs writing a matching file. Beside `read`, it is already in context by the
  time the write arrives; alone, the hook hands it over.
- **`create`**: a `hold` entry with `on: 'create'`. The rule governs creating a file and has nothing
  to say about a later edit of one:
  - It is the **narrowing** of `write` rather than a sibling, and a rule that holds every write
    already attaches on a create.
  - The hook decides which it is by looking: it runs before the tool does, so the file is on disk
    only when the write is changing one that is already there.
  - What earns it is a rule whose whole subject is placement or naming (where a new spec goes, which
    zone a new document belongs in), which a rule holding every write would hand over on every edit
    of what it once placed, forever.
- **`plan`**: `plan` in `select.acts`. The rule loads when a session starts a design document,
  whatever files the document names, which makes it the one operation that selects a rule with no
  path:
  - It is for a rule that binds a design decision wherever the decision lands, such as which
    workspace may depend on which, and it is named beside `design-document` for a rule that also
    binds the code, since `plan` alone stops the rule holding a write.
  - No `.claude/rules/` link is made for a rule naming `plan` without `read`.
  - The rules naming it are the plan tier, which `RuleLibrary.planTier` in
    `tooling/monorepo/src/model/rules/rule-library.mts` splits into a core group and three surface
    groups, and whose total `yarn rules:check` holds to the `plan-tier` limit in
    `context-budget.config.yaml`.
  - Copilot has no design-document event, so `plan` counts as no operation in the mirror.

The review entry's `reviewers` draw from two reviewers:

- **`claude`**: Claude's review bundle carries the rule, by its globs where it declares `paths` and
  in every bundle where it declares none. A rule that omits `claude` is session mechanics (when to
  delegate a search, what the agent may run) rather than a lens on the code, and the `pr-reviewing`
  skill never loads it. A mechanics rule that also says what a committed file may contain (a script,
  a CI step, a settings entry) names `claude`, because that half is a lens a review needs.
- **`copilot`**: Copilot's code review reads the rule's mirror. That review loads every visible
  mirror whose `applyTo` matches the diff into one prompt under a fixed token cap, and fails the run
  when they overflow it, so a rule names `copilot` deliberately, weighed against the bytes it adds
  to every review its globs match.

The mirror's `excludeAgent` follows from the operations and the reviewers together. A rule naming
`copilot` that loads on a file (`read`, `write` or `create`) carries no key, so Copilot's cloud
agent and its code review both read it; one naming `copilot` that loads on no file is hidden from
the cloud agent; one omitting `copilot` is hidden from the code review; and one loading on no file
that only Claude's review applies has no mirror.

A file under `review-focus/` is a **review lens**: it loads on no operation, so nothing attaches it
on read or on write, the bundler loads it through `--focus` for each reviewer its review entry
names, and it has no wiki page, because a lens says what to look at rather than what to do. The day
it can say what to do it becomes a rule with a page. A rule outside that directory may load on no
operation too, and keeps its page. `.rule-library/review-focus/README.md` carries the lens format.

### The Judgment Behind a Review List

A rule may record why its review entry's `reviewers` are what they are, and `yarn rules:check` then
holds the list to that record. The record is a `tool` entry or a `model` entry in `enforcement`, and
a rule with neither records no judgment for the list to be held to:

- **A `tool` entry**: `by` names the checkers that enforce the rule, as a block list of
  single-quoted items. Each item is an ESLint rule written `eslint:<rule-id>`, a script the root
  manifest or a workspace's manifest declares, or one of the checkers that are neither:
  `constraints`, `cspell`, and the ESLint option `reportUnusedDisableDirectives`. `covers` is
  `'complete'` where those checkers decide every case the rule covers, and `'partial'` where the
  rule leaves a judgment none of them can make, as a spelling rule does: CSpell blocks an unknown
  word, but whether a new dictionary entry is a real word is a review's call.
- **A `model` entry**: a model pass over the diff applies the rule after the write, so the rule
  holds no write and carries no `hold` entry.

A rule with no `paths` governs the session rather than what a committed file holds, such as which
tool reads a file, and no key labels it so.

```yaml
# Correct: the lint decides every case the rule covers, so no review applies it.
enforcement:
  - type: 'tool'
    by:
      - 'eslint:no-alert'
    covers: 'complete'
  - type: 'review'
    reviewers: []
    classifications:
      - 'simplicity.consistency'

# Disallowed: the lint decides every case, so a review applying the rule can catch nothing the lint
# does not already block.
enforcement:
  - type: 'tool'
    by:
      - 'eslint:no-alert'
    covers: 'complete'
  - type: 'review'
    reviewers:
      - 'claude'
    classifications:
      - 'simplicity.consistency'
```

`rules:check` fails four shapes, so two runs over the same files always give the same verdict:

1. **A completely enforced rule that names a reviewer**: a review cannot catch what a check already
   blocks, so a `tool` entry covering `'complete'` leaves the review entry's `reviewers` empty.
2. **A session rule that names a reviewer**: no review can apply a rule about a session to a file. A
   session rule that also governs committed files names them in `paths`, and keeps the reviewers
   that read them.
3. **A `tool` entry naming nothing real**: an ESLint rule no workspace's configuration enables, or a
   script no manifest declares. A rule switched off or removed fails the rule that named it, so its
   reviewers are judged again in the change that weakened it.
4. **A session rule that holds writes**: a `hold` entry on a rule with no `paths` has no file to
   hold a write on, and no write can break a rule about how a session works, so such a rule drops
   the hold or names the files in `paths`.

The third check reads whether a rule is enabled, never its severity, so lowering a rule from `error`
to `warn` passes it. Whether a rule's checkers decide all of it or part of it is the author's
judgment, made once when the keys are written: the check holds the list to that judgment and never
makes it.

### Agent-Only Regions

One rule body can still carry a paragraph only Claude Code can act on (a hook it runs, a tool
Copilot lacks) beside text both agents should read. That paragraph is fenced as an **agent-only
region**, and the fence is the one place the two bodies are allowed to differ:

```markdown
<!-- only: claude -->

A hook enforces this in agent sessions, and denies a tool call that breaks it.

<!-- /only -->
```

The fenced lines are stripped when the mirror is generated and dropped before the two bodies are
compared, so the text outside every region is still held byte for byte. A region fences a paragraph
one agent cannot act on; it never fences a second copy of a rule, and there is no `only: copilot`
region because the mirror is generated rather than authored. A new agent is one entry in the
checker's agent table, and the marker, the comparison and the scaffold read from it.

A rule addressed to Claude alone is fenced whole. That leaves it no shared text, and a mirror would
attach and say nothing, so for that rule's stem, its path with the tree prefix and the filename
suffix removed, the checker demands the mirror's absence:
`yarn rules:scaffold add <stem> --only claude` writes the library file, its index link and the wiki
page and generates nothing. The wiki page is never exempt, and never carries a region of its own. It
is written for every reader.

### Cross-References and Parity Markers

Because the rule pair shares one body across two depths, every cross-reference in a rule-tree body
is written as a repo-root path rather than a relative link; the wiki page, which exists at exactly
one path, links relatively as pages ordinarily do (see
[Cross-References in Mirrored Pages](./documentation/mirrored-cross-references.md)).

Each library file carries a parity marker naming its wiki page, and each mirror a marker naming the
library file it was generated from, so that anyone opening one can see the others exist without
knowing the convention. A library file whose page is invented for the example carries:

```markdown
<!-- Parity: keep in sync with docs/wiki/practices/workflow/session-handoffs.md -->
```

### Keeping a Rule's Faces in Step

Editing a rule means editing the library file and the wiki page in the same change, then running
`yarn rules:build`. A rule's faces (its wiki page, library file, index link and mirror) form its
sync group, and four mechanisms serve the contract, all deriving sync groups from the same
arithmetic:

1. **`yarn rules:check`**: fails CI on any divergence, absence, unsound index entry or unknown
   operation
2. **`yarn rules:build:check`**: fails CI on a mirror the library has moved away from
3. **The parity-sync reminder hook**: the checked-in
   `tooling/agents/src/rules/hooks/parity-sync-reminder/hook.mts` names a sync group's other members
   and what each owes the moment one is edited
4. **`yarn rules:scaffold add <stem>`**: creates every face of a rule in one step, so a set cannot
   be born divergent, and `audit` completes its surface

The mirror is generated rather than kept by hand, and generating it is what lets the operations and
the reviewers reach Copilot at all: a hand-kept mirror could carry `applyTo` and nothing else, where
the generator translates both into `excludeAgent`.

### What Parity Skips

`index.md` and `README.md` nodes are the one exception to parity: they are navigation, they mirror
nowhere, and the arithmetic skips them by filename.

The skills tier (`.claude/skills/`) is deliberately outside parity scope: a skill loads on
invocation rather than by glob, mirrors nowhere, and is versioned as a unit: nothing under it
participates in the arithmetic.

## Parity Runs Both Ways

A page under `practices/` implies a library rule, **and a rule implies a page under `practices/`.**
The trees hold the same set of subjects; `yarn rules:check` fails when any tree is missing one. The
review lenses under `review-focus/` are the one deliberate exception: a lens says what to look at
rather than what to do, so it has no page.

Anything prescriptive enough to argue for in the wiki is prescriptive enough to state as an
imperative, so every `practices/` page mirrors. The reverse holds too, by decision: this wiki is the
complete record of what the repository prescribes, so a rule an agent is held to is a rule a
developer can find and read the case for here, and that includes a rule fenced whole for one agent,
which has its page and lacks only the twin. A rule whose argument is thin still gets its page. The
page states the mechanism and the trade-off at whatever length they genuinely need, rather than
being padded to match its rule's word count. What the page must never be is a divergent account:
where the rule and the page cover a subject, they say the same thing, and the parity markers plus
`yarn rules:check` are what keep the set aligned.
