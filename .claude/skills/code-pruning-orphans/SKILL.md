---
name: code-pruning-orphans
description:
  Find orphaned code across chosen workspaces, paths or folders, meaning a declaration or file that
  nothing alive uses, because the only code that references it is the spec written to test it or
  nothing references it at all, and delete it together with that spec. The default is a dry run that
  reports each orphan and then asks whether to remove them; `--remove` deletes without the stop. Use
  when the developer says "find dead code", "remove dead code", "find code only its tests use",
  "prune orphans", "what is unused in the api", or invokes /code-pruning-orphans. It never touches
  code a non-test file uses, however needlessly exported, and it runs no checker.
argument-hint: '[--remove] [<workspace|path|folder> ...]'
---

# Prune Orphans

This skill finds code whose deletion, with the specs that exist only to test it, changes nothing for
the product, and deletes it on the developer's word. It never deletes code a non-test file uses,
never narrows an export that is merely wider than it needs to be, and runs no typecheck, lint or
suite.

## 1. Resolve the Scope

The arguments are an optional `--remove` flag and any number of workspace names, paths or folders.
Without `--remove` the run is a dry run, and nothing is written.

When no workspace, path or folder is given, ask this, verbatim, and wait:

```text
Do you want this to be applied to all workspaces? Or a select few? Reply 'all' for all workspaces
in the monorepo or provide a list of paths/workspaces you want to target
```

An answer of `all` targets every workspace that holds TypeScript or JavaScript sources, read from
`docs/wiki/reference/codebase-index.md`. A list is taken as given, and a workspace name resolves to
its folder through the same index. A workspace in another language is reported as not scanned,
because the criterion below is applied to imports and exports as TypeScript spells them.

## 2. What Counts as an Orphan

A declaration (a function, a constant, a class, a type, an enum, or a whole file) is an orphan when
every reference to it that is not its own declaration comes from a spec that exists to test it, or
when it has no reference at all. Both are verified against the whole repository, not only the
workspace being scanned.

A declaration is live, and is never listed, when any of these holds:

- **A non-test file uses it**, however needlessly exported. Narrowing an export is a different
  change, and the developer has ruled it out of this skill.
- **Other non-test code in its own declaring file uses it.** Being exported for a spec does not make
  it an orphan.
- **A re-export in a barrel names it**, because the barrel is the declaring folder's interface.

A test-only declaration is also left alone, and reported as borderline, when its test guards other
live behavior:

- **A contract, coverage or schema test** that reads it as an oracle or a list, such as a resolver
  list a schema spec builds from.
- **A compile-time check**, such as a `satisfies Record<...>` table that fails the build when a
  member is added, or a type assertion helper.
- **A module augmentation**, which changes another module's types without being imported.
- **A branded type and the guard, assertion and normalizer that establish it**, which
  `docs/wiki/practices/code-quality/typescript/type-guards.md` keeps with zero production callers.
- **A spec helper or fixture** shared by specs that test other things.

The framework's own wiring is never an orphan whatever the references say: Nest providers,
controllers, guards and decorators wired through module metadata, class references or string tokens;
entities and migrations loaded by glob; React Router route modules and the exports the router reads
(`loader`, `action`, `meta`, `links`, `handle`, `ErrorBoundary` and the rest); entry files; and any
file a configuration or a dynamic `import()` loads by path.

A barrel that no file imports is kept when the layout rule for its folder group says the group
carries an index, so it is reported as borderline and never deleted.

## 3. Discover

Dispatch one Explore agent per workspace in the scope, in one message, each with `model="haiku"`.
Name these in every brief, because a brief without them returns an approximation:

- the checkout's absolute path, and the instruction to search with `git grep` there and edit nothing
- the definition in section 2, the exclusions, and the instruction to list exports with
  `git grep -nE "^export "`, also listing the `export {` and `export \*` lines and resolving the
  names they re-export, and then run `git grep -nw <Symbol>` for every one rather than a sample
- that every hit is classified as the declaration, a use in its own file, a use in another non-test
  file, or a test, and that a symbol with any own-file or other non-test use is dropped
- the return: `path:line`, the symbol, the kind, the spec files that are its only users, and a note
  that nothing else uses it, with the borderline items in a separate list and the reason each was
  left out

Discovery never skips the repository-wide search for a symbol, because a workspace's exports can be
imported from another.

## 4. Verify Every Candidate

A survey is a lead, never a result: an unverified survey of this kind listed exports used in their
own file and a file that did not exist. The dispatching session therefore checks each candidate
itself before reporting it.

```bash
git grep -nw <Symbol> -- ':/'
```

Read every hit. The candidate stands only when each hit is the declaration, a line of its own spec,
or a barrel line that exists only to re-export it. Open the declaring file where the symbol has any
hit in it besides the declaration, and open each spec to see what else it tests. Drop a candidate
the check does not support, and move one that fails a section 2 exclusion to the borderline list.

## 5. Report the Dry Run

Print a summary grouped by workspace, one row for each orphan:

| Field   | Content                                                                       |
| ------- | ----------------------------------------------------------------------------- |
| Where   | The `path:line` of the declaration, or the path of the file                   |
| Kind    | Function, constant, class, type, enum, or file                                |
| Symbol  | The declared name                                                             |
| Used by | The spec files that are its only users, or that nothing references it at all  |
| Removal | What deleting it takes with it: the spec cases, the whole spec file, the type |

Follow it with the borderline list, each item with the reason it was left out. The rows are the
deliverable, so the summary carries no commentary beyond them and a count of orphans per workspace.

Without `--remove`, ask the developer what to do with them and take the answer as the instruction:
remove every orphan, remove a named subset, or stop. With `--remove`, section 6 follows directly,
and the summary is printed with the report of what was deleted.

## 6. Remove

Work on the branch the work belongs to. Where the session is on `main`, cut a worktree on a branch
of its own and enter it, per `docs/wiki/practices/workflow/checkout-selection.md`. The base is the
developer's active integration branch while step 1 of `.claude/skills/integration-branch/SKILL.md`
finds one, and `main` otherwise. Nothing is committed to `main`.

```bash
git fetch origin <base>
git worktree add .claude/worktrees/<name> -b <branch> --no-track origin/<base>
```

For each orphan, in the dispatching session unless the batch passes the dispatch file limit in
`docs/wiki/practices/workflow/subagent-dispatch.md`:

1. Delete the declaration, together with the doc block above it.
2. Delete the spec cases that test it. Delete a spec file only when it tests nothing else, and
   rewrite a case that mixes the orphan with live code so that it keeps the live part.
3. Delete the imports the deletion leaves unused, in the declaring file and in the spec.
4. Delete what the deletion newly orphans, such as a type only the deleted function returned,
   confirming each with the same `git grep` as section 4. Search the deleted code's string literals
   as well, with `git grep -nF`: a dependency-injection token the deleted code was the only injector
   of, a content key it was the only reader of and a test id. A key or token with no remaining
   reader is newly orphaned, and so is a declaration whose only remaining user is a write-only
   sibling, such as a setter whose getter was deleted.
5. Delete a mock of a deleted module in any other spec.

The write gate denies the first write to a file with the requirement cards of the rules that hold
it. Make the same write again once the cards are in view, and read in full, in one message, any rule
the denial lists for a full read. A repeat releases the write only because the denial delivered the
cards, so a rule the denial names for a full read is read before the write is retried.

Then search every documentation surface for each removed name:

```bash
git grep -nw <Symbol> -- docs/wiki .rule-library .claude/skills '*/docs/*.md' '*CLAUDE.md' '*README.md'
```

A page that names one is corrected in the same change, apart from a correction that needs a
decision, which is put to the developer as a question. The dated plans and specs under
`docs/engineering-journal/` are never edited.

## 7. Commit and Push

Read the branch again before committing. Commit each workspace's deletions on their own, staging the
paths the change wrote and no others, with a
`chore(<workspace>): remove code nothing but its own spec uses` subject. Push the branch once, when
every workspace is done.

Run no checker. The report names every orphan removed and every borderline item left in place with
its reason.
