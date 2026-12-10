# Frontmatter Fields

A rule's frontmatter is the YAML between the two `---` lines that open its library file. Claude Code
documents one key for a rule, `paths` (checked against its documentation on 2026-10-18;
[External Sources](../../external-sources.md) names the authority). Every other key is this
repository's own convention, read by its hooks, its review bundler, its mirror generator and its
checks. A committed rule writes those keys in three nested groups, and a local rule may write them
either nested or as flat top-level keys.

## The Committed Shape

A committed rule declares the keys below at the top level of its frontmatter. Three of them are
groups, each answering one question about the rule: `select` decides what selects it, `binds` whom
it binds, and `enforcement` how it is enforced. The second column says whether Claude Code itself
reads the key, which decides who can act on it: a built-in key works in any project, and a
repository key does nothing until this repository's tooling reads it.

| Key           | Built into Claude Code | Holds                                                             | What reads it, and the effect                                                                                         |
| ------------- | ---------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `paths`       | Yes                    | Globs of the files the rule governs                               | Claude Code attaches the rule when a matching file is read; the write gate, the bundler and the generator read it too |
| `description` | No                     | One sentence of what the rule requires                            | Printed beside the rule's path in the design-document hook's listing, and copied into the mirror                      |
| `select`      | No                     | The acts and the text that select the rule, described below       | The hooks, the bundler and the generator, each for the keys it serves                                                 |
| `binds`       | No                     | The contexts the rule binds, described below                      | The write gate and the design-document hook                                                                           |
| `enforcement` | No                     | A list of entries, one per way the rule is enforced               | The write gate, the review bundler and `rules:check`, each for the entry types it serves                              |
| `sources`     | No                     | The files a review lens draws on, on a lens under the lens folder | The review lenses, and nothing else                                                                                   |

`paths` stays at the top level because Claude Code reads it there and ignores a key it does not know
without an error, so a nested `paths` would load a read-attached rule with no path scope. An absent
`paths` means the rule applies to every file. Claude Code loads a rule with no `paths`
unconditionally, and in this repository a rule that attaches on a read and declares no `paths` is
the always-on tier, whose text every session pays for. A rule with no `paths` is also a session
rule, one about how a session works rather than what a committed file holds, and no other key marks
it so.

`RuleFrontMatter` in `tooling/monorepo/src/model/rules/front-matter/front-matter.mts` reads the
groups and hands every reader the same facts a local rule's flat keys give it, so no hook, script or
check reads the two forms differently.

### The `select` Group

`select` holds what decides, beyond `paths`, whether a rule is selected. Every key in it is
optional:

| Key            | Holds                                                                                                | What reads it, and the effect                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `acts`         | Any of `read`, `plan`, `fence` and `design-document`; empty for a rule that no act loads             | Decides which of the routes in [Operations](./operations.md) reaches the rule. `design-document` selects the rule by path when a design document is written    |
| `exclude`      | Globs the rule skips even where `paths` match                                                        | The gate and the bundler subtract them; Claude Code cannot, and the mirror leaves them out because `applyTo` takes positive globs only                         |
| `anticipates`  | Globs that match no tracked file yet                                                                 | The checks accept a glob for a folder that does not exist yet; the mirror folds it into `applyTo`                                                              |
| `text`         | `jsdoc`, `comment` or `string`, for a rule governing JSDoc blocks, other comments or string literals | Selects the rules an `Edit` of a script changing no code construct stays held on or lists, so that code selects them by this key and never by their stems      |
| `content`      | Regular expressions over a changed file's text, on a review lens                                     | Selects the lens for a review where the diff's text matches one                                                                                                |
| `design-units` | Any of `prose`, `code-block`, `tree`, `table`, on a rule naming `plan`; absent means every unit      | The design-document hook holds a write on the rule only where the write changes one of these units, and `rules:check` refuses the key on a rule without `plan` |

A write the rule holds is not an act: a `hold` entry in `enforcement` declares it, as the section on
that list describes.

### The `select.triggers` List

`select.triggers` names the acts a rule loads at beyond a file read: a Bash command, a tool, an MCP
tool, a skill in use or an agent being dispatched. Each entry is a mapping with exactly one key, and
the key says what the value names:

| Entry   | Value names                                   | Example                                   |
| ------- | --------------------------------------------- | ----------------------------------------- |
| `bash`  | A regular expression over a Bash command      | `bash: '^git (commit\|push)\b'`           |
| `tool`  | A tool name                                   | `tool: 'Edit'`                            |
| `mcp`   | An MCP tool name                              | `mcp: 'mcp__github__create_pull_request'` |
| `skill` | The `skill` input of the `Skill` tool         | `skill: 'pr-reviewing'`                   |
| `agent` | The `subagent_type` input of the `Agent` tool | `agent: 'planned-code-writer'`            |

The header check refuses an empty list, a repeated entry, an entry that is not one of these shapes,
a `bash` value that is not a valid regular expression and an `mcp` value that does not read
`mcp__<server>__<tool>`. It trims every value but a `bash` pattern, and it checks a `tool` value
only for being non-empty. `rules:check` also refuses a `skill` that names no skill folder and an
`agent` that is neither a built-in agent type nor an agent definition. A value containing a colon,
such as a plugin's skill or agent, is accepted without a lookup because a plugin lives outside the
repository, and a local skill is named without its `.local` suffix. A local rule may write the list
as a flat `triggers` key, as it may every key of the group.

<!-- forward-ref: #3685: the hooks that load a rule at a declared act -->

No hook reads the key, so declaring a trigger changes nothing a session sees.

### The `binds` Group

`binds` holds one key, `contexts`: agent-type names and the literal `main`, naming the contexts the
rule binds. The write gate neither holds nor advises the rule on a context outside the list, except
where a markdown page's own path selects it. An absent `contexts` binds every context.
`LibraryRule.bindsContextOn` states that exception for every reader: a markdown page is never a part
that `select.text` names, so `contexts` narrows what binds a script's comments and JSDoc blocks and
never what binds a page.

### The `enforcement` List

`enforcement` is a list of entries, each with a `type` naming one way the rule is enforced. A rule
declares each type at most once:

| Type     | Keys                                                                                     | What it records                                                                                                                                                |
| -------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tool`   | `by`, the ESLint rules or scripts that check the rule; `covers`, `complete` or `partial` | What already checks the rule and how much of it those checkers decide, so a review does not repeat a check that blocks the same case                           |
| `model`  | None                                                                                     | That a model pass over the diff applies the rule after the write, so the gate never holds the write on it                                                      |
| `review` | `reviewers`, `classifications`, `severity`, `grounded-in` and `on`                       | Puts the rule in the bundle Claude's review reads where `reviewers` names `claude`, and leaves its mirror visible to Copilot's review where it names `copilot` |
| `hold`   | `severity`, `block` by default or `warn`; `when`; `on`                                   | That the write gate holds a write to a file the rule's paths select until the rule has been read or carded. See [The Write Gate](./write-gate/index.md)        |

A `hold` entry takes its keys in one of two forms:

- **A blocking hold** (`severity: 'block'`) holds every write the rule governs, and carries no
  `when`.
- **A warning hold** (`severity: 'warn'`) makes the rule advisory: it holds no write, and the gate
  lists it with its `when` line, one sentence opening with what the writer is doing, until it has
  been read. A rule that attaches on a read may carry a warning hold, and the readers skip it.

`on: 'create'` narrows either form to a write that creates the file. Every committed rule carries a
`review` entry, whose `reviewers` list may be empty, and a rule with no `hold` entry holds no write.

## The Review Entry

The `review` entry in `enforcement` holds every declaration about how a rule is reviewed. Every
committed rule and every committed lens declares it, and a committed rule may not declare
`classifications`, `reviewers`, `severity` or `grounded-in` at the top level. A lens keeps its
patterns in `select.content` and its `sources` at the top level, beside the entry.

| Field             | Holds                                                    | Declared on                        | What `rules:check` refuses                                                         |
| ----------------- | -------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------- |
| `reviewers`       | Who reviews the rule: `claude`, `copilot` or neither     | Every rule and lens                | An absent, unreadable, repeated or unknown reviewer, or an unknown key             |
| `classifications` | One or more dotted review-type tags from the registry    | Every rule and lens, required      | A missing tag list, an unknown tag, a repeated tag, or a tag beside its descendant |
| `severity`        | A scalar rung, or a list of bands                        | A lens, required; a rule, optional | A lens with none, or a malformed declaration                                       |
| `grounded-in`     | The rules a lens enumerates                              | A lens only                        | A rule that declares it                                                            |
| `on`              | The kinds of changed file the review applies the rule to | Any rule or lens, optional         | An empty list, a kind other than `production` or `tests`, or a kind named twice    |

`on` narrows which changed files a rule reaches. A rule or a lens reaches a changed file where its
paths match, its exclusions do not, and the file's kind is among the kinds its review entry names
under `on`. A file is a test file where `files.tests.match` under the `review` key of
`pr-workflow.config.mts` matches it, and a code file otherwise. The key's value for a code file is
`production`. Without `on`, the rule is reviewed on both kinds of file:

- **`production`**: the rule is reviewed on code files alone.
- **`tests`**: the rule is reviewed on test files alone.
- **Both, or no `on`**: the rule is reviewed on both kinds, the main readers applying it to code
  files and the test reviewer applying it to the test files its check reads.

A local rule's flat `review:` mapping takes the same key. The key is written quoted, `'on':`, the
form the frontmatter's YAML writer emits. The entry below has only the test reviewer load its rule:

```yaml
enforcement:
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing']
```

The tags in `classifications` are the members of the registry in
`tooling/monorepo/src/config/classifications.mts`, written as dotted paths such as
`documentation.prose`. A tag selects every descendant of its node, so a rule never names a tag
beside one of its own descendants.

### What the Check Refuses

`yarn rules:check` reads every committed rule and lens and refuses these:

- **An unknown key**: a top-level key the frontmatter does not define. A top-level
  `classifications`, `grounded-in`, `reviewers` or `severity` is refused with a note that the key
  lives under `review`.
- **A missing review entry**: a committed rule or lens whose `enforcement` holds no `review` entry.
- **`grounded-in` on a non-lens**: a rule that is not a lens declares it.
- **A tag fault**: no tag, a tag the registry does not hold, a tag written twice, or a tag written
  beside one of its own descendants.
- **A severity fault**: one of the declarations the next section lists.
- **Malformed frontmatter**: a frontmatter block that does not parse, so no declaration can be read.

### Severity Declarations

A `severity` is either a scalar rung or a list of bands, and never both. The rungs are `nit`, `fix`
and `blocking`, in rising order. A band holds a `min` and a `max` rung and, on a lens, a `when` that
names what the band applies to. The check refuses:

- **A scalar or a bound that is not a rung**
- **A band whose `min` sits above its `max`**
- **On a lens, no severity at all**, and a band missing its `min`, its `max` or its `when`
- **On a rule, a band with neither a `min` nor a `max`**, since a rule's band holds one of the two
  or both

On a rule, `severity` is an optional override. On a lens it is required.

### Local Rules

A local rule may keep a flat `review` list, and the check does not refuse that shape. A local rule
that declares the nested form is reported, never refused, for each tag the committed registry does
not hold, because a local rule may only use the registry's tags.

### Advisory Reports

Two reports never fail the check:

1. **A split advisory**: a rule whose tags span three or more top-level branches of the registry,
   counting every branch but `process`, is listed as a candidate for splitting into one construct
   per rule.
2. **An unused node**: a registry node that no committed rule or lens uses, directly or through a
   descendant, is listed.

## What `rules:check` Refuses in the Groups

`yarn rules:check` validates every committed rule's groups against `RuleHeaderSchema` in
`tooling/monorepo/src/model/rules/header/schemas.mts`, and refuses these:

- **A flat key on a committed rule**: a top-level key such as `operations`, `audience` or
  `applies-when`, refused with a message naming the nested key that replaces it. A local rule, one
  whose file name carries `.local.`, keeps the flat keys, and the reader accepts both forms for it
  alone. `FlatRuleKeyReplacements` in `tooling/monorepo/src/config/rules.mts` declares which nested
  key replaces each flat one.
- **A repeated entry type**: two entries of the same `type` in `enforcement`.
- **A complete tool beside another way**: a `tool` entry covering `complete` beside a `hold` or a
  `model` entry, or beside a `review` entry that names a reviewer, since checkers that decide every
  case leave nothing else to apply.
- **A tool with no checker**: a `tool` entry whose `by` is empty.
- **A model pass beside a hold**: a `model` entry beside a `hold` entry, since a rule a model pass
  applies after the write never holds it.
- **A hold's `when` out of place**: a blocking hold that carries a `when`, or a warning hold that
  carries none.
- **A pathless selection**: `design-document` in `select.acts`, or a `hold` entry, on a rule with no
  `paths`, since no file selects it.
- **Prose text outside the prose audience**: a `select.text` naming `jsdoc` or `comment` beside a
  `binds.contexts` that leaves out a member of the prose audience.

## How Each Consumer Reads the Shape

Every consumer reads a rule's frontmatter through `RuleFrontMatter`, which turns the nested groups
and a local rule's flat keys into one validated value. The diagram shows which keys each consumer
takes from that value, with each arrow pointing at the consumer that reads them:

```text
 paths ──────────────────────────────────────────────────────▶ Claude Code
 paths, select, binds, enforcement (hold, tool, model) ──────▶ write gate
 paths, select.acts, select.design-units, binds ─────────────▶ design-document hook
 paths, select.content, enforcement (review) ────────────────▶ review bundler
 paths, select.exclude, select.anticipates, review reviewers ─▶ mirror generator
 every key ──────────────────────────────────────────────────▶ rules:check
```

The `rules:check` validator refuses the combinations the section above lists, so a combination that
no consumer could act on never reaches one.

## An Example

A rule that holds writes to the api's source files, applies to Claude's reviews, and leaves its
specs out declares this frontmatter:

```markdown
---
description: 'Every endpoint validates its input before it reads it'
paths:
  - 'src/api/**/*.ts'
select:
  acts:
    - 'design-document'
  exclude:
    - '**/*.test.*'
enforcement:
  - type: 'review'
    reviewers:
      - 'claude'
    classifications:
      - 'security.input'
    severity: 'fix'
  - type: 'hold'
    severity: 'block'
---
```

A local rule may declare the same configuration as flat keys, which a committed rule may not:

```markdown
---
description: 'Every endpoint validates its input before it reads it'
paths:
  - 'src/api/**/*.ts'
excludePaths:
  - '**/*.test.*'
operations:
  - 'write'
review:
  reviewers:
    - 'claude'
  classifications:
    - 'security.input'
  severity: 'fix'
---
```

## Path Tokens

A glob in `paths`, `select.exclude` or `select.anticipates` may name a set by token, written
`<name>` inside the glob, so that `'src/*.<typescript>'` stands for `'src/*.ts'`, `'src/*.tsx'`,
`'src/*.mts'` and `'src/*.cts'`. The sets are declared in `PathTokenExpansions` in
`tooling/monorepo/src/config/rules.mts`. A token may stand for an extension, as `typescript` does, a
directory, as `tooling-workspace` does, or a whole glob, as `spec-file` does, which is then the
entire entry:

```yaml
select:
  exclude:
    - '<spec-file>'
```

A token's name is understood from the monorepo's taxonomy or the file type, and the token holds the
whole of what it names. A set that is only some of a kind, such as four of the tooling workspaces,
stays an explicit list in the rule. A token is never invented to shorten such a list.

`yarn rules:check` refuses a list that spells out what a token declares, so a set is stated in one
place. `yarn workspaces:globs:check` fails when `react-workspace`, `tooling-workspace`,
`frontend-workspace`, `react-router-app`, `service-workspace` or `ui-workspace` drifts from the
manifests.

`frontend-workspace` stands for every workspace whose manifest declares the `frontend` sub-type,
listed by path. `react-router-app` narrows it to the frontends that install `@react-router/dev`, the
ones carrying an `app/` route tree. `service-workspace` stands for every workspace declaring the
`service` sub-type. `ui-workspace` stands for every workspace declaring the `ui` sub-type, written
as the `ui` folder group so that a new ui package is covered without an edit. `react-workspace` is
wider than the frontend tokens, because it also lists a member that is not a workspace and the `ui`
folder group.

Claude Code reads the `paths` of a rule that attaches on a read from the library file exactly as
written and expands nothing. Only a rule that never attaches on a read therefore names a token in
`paths`, and one that does spells its globs out. `ReadAttachedPathSets` in the same config file
names the tokened form such a rule's `paths` must equal, and `yarn rules:check` holds the rule to
it.
