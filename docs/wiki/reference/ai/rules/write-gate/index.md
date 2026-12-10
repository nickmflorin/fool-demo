# The Write Gate

A rule that loads on a write and not on a read has no link in the index, so the harness never hands
it to an agent. The write gate is the other half of that trade: the hooks that decide, for each
write, which of those rules the agent must meet and whether the write waits for it.

How a write-only rule loads, as held, gated or advisory, is [Write Gate Loading Modes](loading.md),
and which agents the gate holds and which prose it defers is [Write Gate Audience](audience.md). A
file written through a shell command, which the gate never judges, is covered by
[The Shell Write Report](shell-writes.md).

<!-- illustrative-paths: .store/.data.local -->

## The Parts of the Gate

Three registrations are modes of one script,
`tooling/agents/src/rules/hooks/write-scope-reminder/hook.mts`, and a fourth hook,
`tooling/agents/src/rules/reads/hooks/session-sentinels/hook.mts`, clears what the others keep when
the session's context is compacted. Each registration runs `tooling/agents/src/hooks/exec.mts` with
the hook's identifier and its mode. The four share one state directory, which
[Where the State Lives](#where-the-state-lives) describes:

| Event and tool                                        | Identifier and mode           | What it does                                                                                                            |
| ----------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `PreToolUse` on `Edit`, `Write`, `MultiEdit`          | `write-scope-reminder`        | The gate: holds, names or lists the rules                                                                               |
| `PostToolUse` on `Read`, `Edit`, `Write`, `MultiEdit` | `write-scope-reminder record` | The recorder: notes the rule or the file a read took in, the file a write landed in and the prose it owes               |
| `Stop`                                                | `write-scope-reminder stop`   | The stop mode: raises advisory rules never read, and reports files a shell command wrote                                |
| `SessionStart`                                        | `session-sentinels`           | Clears the sentinels that must be shown again after a compaction or a clear, and prunes week-old state at a fresh start |

The gate decides what a write meets, the recorder notes which rules the agent has read, and the stop
mode raises the advisory rules the turn never read. The stop mode also makes
[the shell write report](shell-writes.md) for the main context, and the `doc-debt-report` hook makes
it for a subagent. Every hook's switch is [Hook Overrides](../../settings/hooks/overrides.md), and
each registration is in [Hooks](../../settings/hooks/index.md).

A bulk edit, which `BULK_EDIT_MODE` or a marker arms for a checkout, narrows the gate.
`BulkEditSkips` in `tooling/monorepo/src/config/bulk-edit.mts` decides which registrations run, and
the gate reads the armed mode:

| Bulk edit mode | What still runs                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| `code`         | The gate, which answers only with a `PROSE DEFERRED` denial and lets every other write through, and the recorder |
| `prose`        | None of the three modes                                                                                          |

## How a Write Is Judged

The gate runs before the tool does, on the file as the write would leave it. It first lets through a
specifier change and a layout change. For any other write it selects the rules the path calls for
and sorts each selected rule into held, gated or advisory, as though the write carried no text from
elsewhere. It tests for carried text only where that result would have an effect on the write, as
the diagram shows:

```text
Edit, Write or MultiEdit of a file
        │
        ▼
Is it a specifier change or a layout change?
        │ yes ──────────────────────────────▶ the write goes through
        │ no
        ▼
Select the rules: a hold entry (on: create, for a new file only) and no read act, paths match,
select.exclude does not; on a markdown page, also each fence rule that one of its code blocks selects
        │
        ├─ the rule's hold is a warning hold ───────────────────────▶ ADVISORY: listed, never held
        ├─ the rule has a gate entry that matches ──────────────────▶ HELD
        ├─ the rule has a gate entry that does not ───────────────▶ counted once, never held
        └─ the rule has neither ────────────────────────────────────▶ HELD
        │
        ▼
Would the result hold the write, defer its prose, advise on it, or name a rule
the session has not been named yet?
        │ no ───────────────────────────────▶ the write goes through, carried text untested
        │ yes
        ▼
Is the write's text carried?
        │ yes, in an existing file ─────────▶ the write goes through
        │ yes, in a new file ───────────────▶ sort again, keeping only the rules that hold on
        │ no                                  create alone, and go on with that result
        ▼
Is every HELD rule read in this context, or its card delivered to it?
        │ yes ──────────────────────────────▶ the write goes through, with any notices beside it
        │ no
        ▼
Deny, with the held rules' cards ──▶ the agent reads in full what the denial lists for a
                                     full read ──▶ it repeats the write
```

Three kinds of write are not judged against the rules a file's text could break:

- **A specifier change**: an `Edit` or a `MultiEdit` that changes only the module specifiers of
  imports and re-exports, each to another path of the same kind: a relative specifier to a relative
  one, and a package specifier to a path inside the same package
- **A layout change**: an edit that changes only layout, which depends on the file:
  - In a script language or JSON, layout is whitespace, line wrapping, trailing commas, the quote
    style of string literals and the split of a string literal into pieces joined by `+`. The pieces
    are compared as one literal only where joining them cannot change the value, so an operator
    other than `+` before them, a `.`, `[`, `(` or `*` after them and a template literal keep the
    edit out of this kind. A script must also keep its parsed code tokens, apart from string
    literals, commas, a `+` joining two literals and JSX whitespace holding a line break.
  - In a comment, layout is the rewrap of its prose with each tag line kept apart, while the text
    from an `@example` tag onward stays as written. A script in which a regular expression literal
    reads as a comment never counts.
  - In markdown, layout is the wrapping of prose, list marker and table cell padding, a delimiter
    row's dash count, blank-line counts between blocks and the indentation of a fenced block at the
    same nesting depth. A line break never counts where it follows a heading, a divider or a hard
    break, or touches a line that opens a quote, a link reference definition or HTML. A line
    indented as code is compared as written, and a replacement whose first fence line has no info
    string never counts.
- **Carried text**: a write whose added text is already in the checkout, as a move, a split or a
  repoint writes it, or an edit that resolves conflict hunks using only the two sides' own lines.
  Such a write is held on no rule about what a file contains, as
  [The Test for Carried Text](#the-test-for-carried-text) sets out

A fourth kind of write is judged against fewer rules rather than none. An `Edit` or a `MultiEdit` of
a script file that changes no code construct keeps only the rules whose `select.text` names a kind
of text it does change, and drops the rest. The edit is read through the TypeScript scanner,
comparing tokens rather than characters. A rule joins a set by declaring the text, and the one set
that also names rules is the set for a directive's reason, through `DirectiveReasonRules` in
`tooling/monorepo/src/config/rules.mts`:

| The edit changes                    | It keeps                                                       |
| ----------------------------------- | -------------------------------------------------------------- |
| A JSDoc block, or where one sits    | The rules declaring `jsdoc`                                    |
| Any other comment, or where it sits | The rules declaring `comment`                                  |
| Only the reason of a directive      | Rules declaring `comment`, and those in `DirectiveReasonRules` |
| A string literal that is text       | The rules declaring `string`                                   |
| Only the order of import statements | No rule                                                        |

- **Code unchanged**: every code token but a text string literal is the same on both sides, or the
  code is whole import statements in another order, none of them a side-effect import such as
  `import './app.mts';`, whose place decides when its module runs; a renamed identifier is a code
  change, and a chain of text string literals joined by `+` counts as one literal, so a rewording
  that splits it into more or fewer pieces leaves the code unchanged
- **A string literal is text only as a value**: after `=`, `=>`, `return`, `+`, `&&`, `||` or `??`,
  as a call's argument, or as the value of a property of an object literal, and before `;`, `,`,
  `)`, `}` or `+`, or in a JSX file before `>` or the next attribute, outside every type alias and
  interface. Every other literal changes code: a module specifier, a `case` label, a directive such
  as `'use client'`, a type in an annotation, an object key, an element access, a decorator's
  argument and a tagged template
- **A line break that ends a statement** changes code: one added or removed after `return`, `throw`,
  `break`, `continue` or `yield`, or before `++` or `--`
- **A directive is code, apart from its reason**: a change to a comment that instructs a tool, such
  as an ESLint disable, a `@ts-expect-error` or a `@vitest-environment`, is a code change, unless it
  is a reworded reason, as [A Reworded Directive Reason](#a-reworded-directive-reason) describes
- **An unambiguous scan**: an unterminated token, a template with a substitution or a slash that may
  open a regular expression leaves the edit held on every rule, since the scanner cannot read a
  fragment's tokens with certainty there, unless the file places the `old_string` once, inside one
  comment the replacement leaves one comment of the same kind, which reads the edit as changing that
  comment whatever its own tokens are

The fragment an edit carries rarely shows whether a literal after a `:` is a type or a value, so
where the `old_string` occurs once in the file, the scanner starts from the brackets still open at
that spot. A `:` marks a property only directly inside an object literal, which is a brace that
opens after `=`, `(`, `[`, `return`, `?` or an operator such as `+`, or after the `:` of another
property. A `,` is not one of those openers, because it also separates a generic's type arguments
and a brace after it may open an object type:

| The literal sits                                                                                                   | It is |
| ------------------------------------------------------------------------------------------------------------------ | ----- |
| As the value of a property in an object literal, as in `{ label: 'Save' }`                                         | Text  |
| In a parameter or variable annotation, a type literal, a generic argument, a `case` label or a function-body label | Code  |

Where the file is unknown or the `old_string` repeats, the fragment is judged alone, and the value
of an object property is held as code. A generic argument such as `Record<string, { a: 'x' }>` is
code whether or not the file is known, and an object literal after a `,`, as in `f(a, { k: 'v' })`,
is held as code for the same reason.

Two limits follow from an edit that carries no file:

- **A chain at the edge of the fragment**: a run of pieces joined by `+` that starts or ends the
  fragment is folded, so `'a ' + 'b'` edited to `'a b'` is released as a layout change in a file
  that reads `1 - 'a ' + 'b'`, where the value changes
- **A `)` before `+`**: `f(x) + 'a' + 'b'` cannot be told from `if (x) +'a' + 'b'`, so the second is
  folded as well

A created file is still held on the rules about where it goes. A design document is the exception in
the other direction: unless an edit is narrowed, as below, it is held on every rule its path
selects, gated or advisory, since a plan sketches code its own text does not yet carry. The rules
its text selects by the paths, workspaces and code blocks it names belong to the design-document
hook, which judges a write adding none of those on the plan tier alone, so a prose edit to a page
that already names many files is not held on the rules those files pull in. An edit that changes
prose alone, whose original and replacement sit outside every fenced block, file tree and table and
carry none, is not held on the plan tier either, and the hook names no rule for it.

An `Edit` or a `MultiEdit` of a design document that exists is narrowed in three cases. The first
two require that no original or replacement carries a fence line or sits inside a fenced block, and
that no replacement adds, outside the file-tree entries it adds, a path in inline code, a file name
with a code or config extension, a path under a folder group or `src/`, a scoped package name, a
`workspace:` or `catalog:` reference or a manifest dependency line its original lacks. An edit that
adds no tree entry changes prose or a table, and the design-document hook holds it only on the rules
of its selection whose gate the changed text exercises. An edit that adds tree entries, while
keeping every entry its original carries and every file the document's trees held, and adding no
manifest, package or dependency on those lines, is held on those gated rules and on the placement
rules among those the added files select, resolved against their tree. The placement rules are the
ones `PlacementRules` in `tooling/monorepo/src/config/rules.mts` names: the rules deciding where a
file goes and what it is called.

The third case is an edit whose every change falls inside a file listing, a fenced block with no
programming or data language tag whose every line opens with a path, or a file tree outside a fence,
and lists no new manifest: it is held on the gated rules its changed text exercises and, where it
adds, renames or moves an entry, on the placement rules the same selection reaches for the paths it
adds, whatever entries it drops. Every other rule of the selection, a rule with no gate included,
binds code the edit does not describe, so it is named once per session in the count under
`WRITE SCOPE`, and the `DESIGN DOCUMENT` denial, where one remains, says how many rules of the
selection it does not hold. The write gate holds each kind as it holds any markdown page, on the
gated rules its changed blocks exercise and the rules with no gate.

#### The Units a Design-Document Write Changes

Every write the design-document hook judges, a create, a whole-page `Write` and an `ExitPlanMode`
plan included, is held only on the rules the units it changes can break. A unit is a kind of text
the `DesignUnit` set in `tooling/monorepo/src/config/rules.mts` declares: prose, a code block, a
file tree (outside a fence, or in a fence with no language or a plain-text tag) and a table row,
which is a line that starts with a pipe. A plain-text fence with no file tree counts as prose, and a
fence with no language and no file tree counts as a code block. A changed line is one a line diff of
the page before and after the write adds or removes, so an unchanged section of a rewritten page
carries no unit. The selection holds each rule on these terms:

| Rule pulled in by            | Holds the write where                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| The plan tier                | A unit the write changes is among the rule's `select.design-units`, it declares none, or it is a placement rule a named file or workspace selects |
| A file or workspace it names | The rule is a placement rule, or the write changes a code block                                                                                   |
| A code-fence language        | The write changes a code block                                                                                                                    |

A rule about one programming language is also released where a code block alone would hold it and no
block of the document is in that language: every block is tagged with a language of a known family,
and every glob of the rule names an extension of another family. The families are the ones
`ProgrammingFamily` in `tooling/monorepo/src/config/rules.mts` declares. An untagged block, an
unknown tag, and a rule whose globs reach a file of no family release nothing, and a placement rule
or a plan-tier rule that a changed prose, tree or table unit binds stays held.

An edit the three cases above narrow is held only where both narrowing rules hold it. Every other
rule of the selection is named once under `WRITE SCOPE`, which lists the units the write changes.
Each held rule's line in the denial ends with what pulled it in. A plan-tier line names the units
the rule binds, as `(binds prose, tree)` or `(binds every unit)`, a placement line says
`(placement)`, and a rule that a named file or workspace selected adds `from` with that path or
folder.

The write gate's own hold on the page is unchanged, so a changed prose paragraph is still held on
every documentation rule its path selects. The diagram shows how one write's units decide its hold:

```text
design-document write ──► units it changes ──► plan tier:      design-units ∩ units
  (Edit, Write, plan)     (prose, code-block,  named paths:    placement, or any rule on code-block
                           tree, table)        code fences:    held on code-block only
                                               other language: released from a code-block hold
                                               the rest ─────► WRITE SCOPE (named once)
```

A write that creates a plan, a spec or an architecture decision record is also told where the
templates sit, and so is the plan-mode context where it lists rules.

### The Test for Carried Text

The test for whether a write's text is carried has an order and two special cases:

- **The order**: the gate searches the checkout only after the first sort, and only where that
  result would hold the write, defer its prose, advise on it, or name a rule the session has not
  been named yet.
- **A conflict resolution**: it counts as carried without the search. Each edit in it replaces no
  more than its one match, leaves the text outside the hunks unchanged, and builds each hunk only
  from lines of its two sides, each side's kept lines in their order, so keeping one side, both or
  an interleave counts. The base section is not a side, a hunk with a side too long to compare line
  by line counts only where it keeps one whole side, and the doc-debt recorder applies the same
  test.
- **Import and re-export lines**: text of those lines alone is not carried by the search, since a
  new barrel or a new import is a decision the rules govern. The gated rules about imports and
  exports hold it, as [Exclusive Gates](loading.md#exclusive-gates) describes.

### A Reworded Directive Reason

An edit of a script that changes only the text after the `--` separator of a directive comment, and
nothing else in the file, is a kind of change of its own. The following edit is one:

```diff
-// eslint-disable-next-line no-console -- The script prints its report.
+// eslint-disable-next-line no-console -- A person reads the report in the terminal.
```

The directives that take such a reason are these:

- **ESLint**: `eslint-disable-next-line`, `eslint-disable` and `eslint-enable`
- **TypeScript**: `@ts-expect-error`, `@ts-ignore` and `@ts-nocheck`, each written as a `//` comment
- **Coverage**: the `istanbul ignore`, `c8 ignore` and `v8 ignore` pragmas

A reason that holds an `@` does not count, and any other change to a directive is held as a code
change. For a reworded reason, the gate keeps the rules declaring `comment` and the rules that
`DirectiveReasonRules` names, which govern escape hatches, and drops the code rules. A kept rule is
still subject to its own test:

- **A rule that `DirectiveReasonRules` names**: it has a gate, so it holds the write only where
  [its pattern](loading.md#gated) finds its construct. The ESLint rule's pattern finds an ESLint
  directive, and neither a TypeScript suppression nor a coverage pragma.
- **A rule scoped to prose alone**: it is counted and does not hold the write, because the edit
  changes no comment other than a directive.

The `prose-writer` is refused such an edit, as [Prose Only](audience.md#prose-only) describes.

### A Write to Machine-Written State

A write whose path is inside `.store/.data.local/` or `.cache/` of the checkout that contains the
file is never held, named or advised by the gate, and the doc-debt recorder records nothing for it.
The rules the gate selects by path govern authored files, and no person authors what either
directory holds. The change-scope hook skips both directories for the same reason, for its path rows
and its deletion row. The local-corpus-writes hook names only `.store/.data.local/`, because it acts
on files that carry the `.local` marker and a file under `.cache/` never does.

## A Write From Start to Finish

The sequence below follows one `Edit` of a file that two held rules, R1 and R2, and one advisory
rule, A1, govern. The agent reads the held rules, the write goes through, and A1 stays unread, so
the end of the turn raises it:

```text
  agent                 gate                  recorder              stop
  │                     │                     │                     │
  │── Edit a.tsx ──────▶│                     │                     │
  │◀─ deny: held on R1 and R2; A1 listed      │                     │
  │── Read R1 ───────────────────────────────▶│ writes R1.read      │
  │── Read R2 ───────────────────────────────▶│ writes R2.read      │
  │── Edit a.tsx again ▶│                     │                     │
  │◀─ allowed; A1 not listed again            │                     │
  │── the turn ends ───────────────────────────────────────────────▶│
  │◀─ block once: A1 governed a.tsx and was never read ─────────────│
```

The gate holds only where a read can be recorded: where the state directory cannot be written, or
where the settings the session loaded do not register the recorder, it holds nothing, names every
governing rule instead, and says which precondition failed.

## Choosing How a Rule Loads

The way a rule loads follows from what decides whether it applies:

| The rule is about                                                                         | Declare                                                                 | Because                                                                                            |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Files it is always right to read it for, or files its `paths` already pick out narrowly   | A blocking `hold` entry                                                 | One read per session, and no judgment to get wrong                                                 |
| A construct a pattern over the file's text can find                                       | An entry in `gates/` and a blocking `hold` entry                        | The hook decides from the text, so the agent cannot skip a rule that applies                       |
| An act the text does not show, such as adding a dependency, placing or moving a component | A warning hold whose `when` opens with the act ("adding …", "moving …") | Only the writer knows what the write is for; the stop mode is the backstop for a skipped read      |
| A convention the agent should already have in mind whenever it opens a matching file      | `read` in `select.acts`                                                 | The harness attaches it on the read, so no write is held on it, at the cost of its text every read |

A rule never has both a warning hold and a gate entry. The advisory way never holds a write, so the
gate would not run, and `yarn rules:check` fails the pair. A warning hold's `when` is one sentence
of at most 160 characters that opens with a word ending in `-ing`, because the gate prints it as
`Applies when: <sentence>`. It covers changing, moving and removing as well as writing, since a rule
that applies to adding a docstring applies to editing one.

## Rules Checked After the Write

Every rule belongs to one of three enforcement classes, and the class decides where the rule is
enforced. A rule a tool enforces in full (a `tool` entry covering `complete`) is enforced by that
tool. A rule a writer must know before writing, which is every rule whose `tool` entry covers
`partial` or that has none, carries a `hold` entry and is held by the gate. A rule a model can judge
from the diff (a `model` entry) is never held, and the `rule-diff` check enforces it after the
write:

```text
 write ──▶ rules its file selects ──▶ enforcement entries?
                                       │
        ┌──────────────────────────────┼───────────────────────────────┐
        ▼                              ▼                               ▼
   tool, complete                    model                      hold
   a tool enforces it          a model checks the diff         the gate holds the write
   no hold                     no hold                         until the rule is read
        │                              │                               │
        ▼                              ▼                               ▼
   Stop fixer,                 rule-diff after the edit,        the write lands
   commit hook                 held at SubagentStop and Stop,
                               refused at commit
```

The pass judges each changed file in a prompt of its own, holding the file's diff and the
requirements cards of the rules with a `model` entry that govern it, which
`RuleLibrary.checkedAfterWriteFor` selects. Where `deprecated-apis` governs the file, the prompt
also lists the name of every declaration the tracked tree tags `@deprecated`, which
`repository.deprecatedDeclarations` collects, so a new use of one is a breach with no lint rule
behind it. The pass asks Haiku through `claude -p --safe-mode`, so no hook runs in the child, and
keeps only a breach on the judged file, of a listed rule, whose quote matches a requirement line of
that rule's card, reporting it with the card's own line and noting how many it dropped. A machine
whose Claude Code cannot run gets a note and no finding, so the pass never refuses a commit for want
of a model. The child process carries `RULE_DIFF_PASS=1`, and both the pass and the background start
skip where it is set.

A rule with a `model` entry is still a governing rule of the write, so `yarn rules:governing` lists
it and `yarn rules:governing --held` leaves it out.

### Verdicts of the Pass After the Write

The verdicts live on the `RuleDiffVerdicts` model, one per file content under `.cache/rule-diff/`,
so a file is judged once however many triggers see it. A background judgment runs in a detached
worker process, whose claim on a file is live only while the process is alive and within the
worker's lifetime plus a slack. The worker ends that lifetime by releasing its claims before it
stops itself.

Each trigger treats a file with no stored verdict according to whether a judgment of it is in
flight:

| Trigger                   | No judgment in flight                                                                    | A judgment in flight                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| After an edit             | Starts a detached worker, up to the hourly cap                                           | Cancelled when newer content is judged, unless another live claim shares its worker's process id |
| `SubagentStop` and `Stop` | Handed to detached workers in batches                                                    | Waited on for the trigger's bounded wait, then left running                                      |
| Commit                    | Judged inside the hook, with no deadline but the call's own timeout, `RuleDiffTimeoutMs` | Waited on for at most the worker's lifetime plus the claim's slack                               |

`SubagentStop` and `Stop` settle the files concurrently, and a handed-off file gets the same bounded
wait. A judgment that outlives the wait stores its verdict for the next `Stop` or the commit.
[The Hand-Off to a Background Worker](../../../workflows/checks/schedule/index.md#the-hand-off-to-a-background-worker)
says which files the hand-off takes, when the hook judges a file itself instead, and how a run
reports each handed-off file.

A developer dismisses a wrong finding with `yarn rules:diff:dismiss`, which records it in a
dismissals log kept apart from the verdict cache, where it holds until the file is committed. Each
run appends a line to `.store/.data.local/rule-diff/runs.jsonl` with its duration, tokens, cost and
wait, and each file's key, path and how it settled.

## Where the State Lives

The gate keeps its state as small files in a directory per machine,
`WRITE_SCOPE_REMINDER_STATE_DIR`, which defaults to a directory under the operating system's
temporary directory. Each name starts with the session id, and a `/` in a stem is written `__`:

```text
<session>-<stem>                  a rule the gate has named once this session
<session>-<stem>.read             a rule read in the main context
<session>-<stem>.<agent>.read     a rule read by that subagent
<session>-<stem>.carded           a rule whose card a context received, holding the card's body
                                  digest
<session>-<stem>.carded-pending   a rule whose card a denial carried, one line for each such
                                  denial, holding the denying call's id and the digest, for the
                                  gate to prove delivery from
<session>-.<agent>.bundle-released
                                  that subagent's preloaded bundle, already credited as carded
<session>-<stem>.advised          the files an advisory rule was listed against
<session>-<stem>.<agent>.advised-in-agent
                                  the files an advisory rule was listed against, in that subagent,
                                  which the stop mode never reads
<session>-.<agent>.paths-read     the files that subagent has read, apart from rules and cards
<session>-.<agent>.paths-carried-ahead
                                  the files read by that subagent whose cards ahead need no
                                  further offer
<session>-.paths-written          the files the main context's writes landed in
<session>-.<agent>.paths-written  the files that subagent's writes landed in
<session>-shell-write-<hash>      one file and rule the shell write report named in the main context
<session>-shell-write.<agent>-<hash>
                                  one file and rule the shell write report named in that subagent
<session>-doc-debt-notified       the ledger lines the doc-debt-notice hook has announced
```

The doc-debt ledger is one more file in the directory, `<session>-doc-debt`, shared by every agent
of the session. Each line holds five tab-separated fields: the agent id (`main` for the main
context), the file's path relative to its checkout, the declaration's name, its kind (`function`,
`class`, `interface`, `type`, `enum`, `const`, `let`, `var` or `default`, or `inline` for the
whole-file `(file)` line a `PROSE DEFERRED` denial records) and `true` or `false` for whether a
JSDoc block sits on it. A sixth field, the top level of the checkout the file sits in, follows
wherever git resolves one. The ledger is append-only: no write reads, rewrites or deletes the file,
so concurrent agents neither lose nor duplicate a line.

Two more kinds of line share the ledger, each led by a marker field. A tombstone, `-cleared`,
carries the agent id (or `all`) and, where the clear names one file, that file's path, and
`yarn rules:doc-debt --session <id> --clear <agentId> [--file <path>]` appends one. A reported mark,
`-reported`, carries the agent id, the file and the declaration of a line the `doc-debt-report` hook
has handed back, so a line is handed back once. A reader replays the file in order: each tombstone
removes the earlier lines and reported marks of the agents and the file it names, so a line recorded
again after a clear is reported again, and then the first line for each agent, file and declaration
is kept.

A read is recorded per session and per agent, and it, the path logs and the `.carded`,
`.bundle-released`, `.advised` and `.advised-in-agent` records survive a compaction unless
`WRITE_SCOPE_COMPACTION_MODE=reset`. The stop mode deletes each `.advised` record it reads, so a
turn is raised once, and a fresh session start prunes sentinels older than a week. A compaction
removes the `shell-write` records, so a file already named can be named again. It keeps the ledger
in every mode, because the ledger records work owed rather than a rule read.
