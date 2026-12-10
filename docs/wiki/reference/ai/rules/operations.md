# Operations

A rule's operations are the activities that load it, and each operation is served by a different
part of the system. The harness serves one of them itself, and the repository's hooks and scripts
serve the others, so a rule's operations decide which of those parts ever hands it to an agent. A
committed rule declares `read`, `plan` and `fence` in `select.acts`, and `write` and `create` as a
`hold` entry in `enforcement`, per [Frontmatter Fields](./frontmatter.md); a local rule may list all
five in a flat `operations` key. The diagram follows an activity to the part that serves it, and its
right-hand column names what selects the rule:

```text
Claude reads a file ─────────────▶ the harness, through a link in .claude/rules/  read
Claude edits or writes a file ───▶ write-scope-reminder (PreToolUse)              hold entry, fence
Claude writes a design document ─▶ design-document-rules (PreToolUse)             plan, fence
A pull request is reviewed ──────▶ yarn rules:bundle, for the pr-reviewing skill  review entry: claude
```

## The Five Operations

A rule names zero or more of five operations. A rule that loads on no operation, as a review lens
does, declares no act and no `hold` entry. Five operations exist:

1. **`read`**: the harness attaches the rule when a matching file is read
2. **`write`**: the write gate selects the rule when a matching file is written, declared as a
   `hold` entry
3. **`create`**: the same gate, only for a write that creates the file, declared as a `hold` entry
   with `on: 'create'`
4. **`plan`**: a session writing a design document loads the rule
5. **`fence`**: a code block in a markdown page selects the rule

### Read

A rule naming `read` has a symlink in `.claude/rules/`, and Claude Code attaches it when a matching
file is read. It is the one operation the harness serves without any hook, and it costs the rule's
text on every such read. A rule without `read` has no link, so the harness never loads it.

### Write

The write gate, a `PreToolUse` hook on `Edit`, `Write` and `MultiEdit`, selects the rule for a
matching file and holds, gates or lists it. [The Write Gate](./write-gate/index.md) describes the
three ways. A rule with a `hold` entry and no `read` act is the kind the gate exists for.

### Create

The same gate selects a rule whose hold names `on: 'create'` only where the file does not exist when
the hook runs, so a `Write` over an existing file is not a create. It is a narrowing of `write`,
never declared beside it: a placement or naming rule has nothing to say about a later edit, and
`create` keeps it silent there.

### Plan

A session starting a design document loads a rule naming `plan`, in the core group on every document
or in a surface group where the document names that surface. The operation concerns no file, so it
is the one that selects a rule with no `paths`. A rule that also binds the code carries a `hold`
entry beside it.

### Fence

A code block in a markdown page outside the rule trees, the design documents and the records kept
beside them selects a rule naming `fence`, where the block's language names a file type the rule's
`paths` match. A design document's code blocks select their `fence` rules through
`design-document-rules` instead. A block tagged `ts`, `typescript` or `TypeScript` is read as a
`.ts` file. A rule that never names `fence` binds real files alone, whatever examples a document
carries, and a rule naming `fence` declares `paths`.

## Why a Review Is Not an Operation

A review loads a rule through the `review` entry in `enforcement` and not through an operation,
because a review reads the written code and not a session's activity. The review bundle reads the
rules whose entry names `claude`, selecting each by its globs or, with no `paths`, in every bundle,
and the Copilot mirror is visible to Copilot's review only where the entry names `copilot`. A rule
can therefore load on no operation and still be applied by a review, and a rule with neither is read
by nothing, which the checks refuse.
