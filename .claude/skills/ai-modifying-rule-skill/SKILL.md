---
name: ai-modifying-rule-skill
description:
  Change, rename or delete a rule or a skill, committed or local, and carry the change to every face
  it has (the library file, the wiki page and its Rule-sync pin, the generated mirror, the
  .claude/rules link, the wiki index entry, a skill's catalogue row and reference page), then sweep
  the corpus for references the change made false. Every change, a deletion or a rename included, is
  reconciled with every committed and local rule and skill, and what it repeats, contradicts,
  supersedes or leaves stale is updated or deleted in the same change; a local change only ever
  changes local content, never committed. A local edit made from a worktree leaves the worktree,
  edits the main checkout, returns, and re-syncs the worktree's copies. Use when the developer says
  "change this rule", "update the rule", "rename the rule", "delete the rule", "retire this skill",
  "edit the skill", "remove the local rule", or invokes /ai-modifying-rule-skill. Not for adding
  one, which is ai-adding-rule or ai-adding-skill.
argument-hint: '<rule path or skill name> [delete]'
---

# Modify or Delete a Rule or a Skill

A rule or a skill has several faces, and a change to one face that leaves another behind is a change
half made: a wiki page arguing for a requirement the rule dropped, a mirror Copilot still reads, a
link attaching a file that no longer exists. This skill carries one change to every face, in one
change, and ends by checking it once.

Invoking it is the request `.rule-library/workflow/verification-commands.md` requires for the checks
in step 7, and it covers those runs alone, once, after every edit is made.

## 1. Resolve the Target and Its Faces

A path or a name carrying `.local` is a local target; anything else is committed. Each form has
these faces, where `<path>` is the stem under the library, such as `workflow/secrets`:

| Target          | Faces                                                                                                                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Committed rule  | `.rule-library/<path>.md`, `docs/wiki/practices/<path>.md`, its entry in `docs/wiki/practices/<dir>/index.md`, `.github/instructions/<path>.instructions.md`, and `.claude/rules/<path>.md` where it attaches on read |
| Local rule      | `.rule-library/<path>.local.md`, `.github/instructions/<path>.local.instructions.md`, and `.claude/rules/<path>.local.md` where it attaches on read. No wiki page                                                     |
| Committed skill | `.claude/skills/<name>/`, its row in `docs/wiki/reference/ai/skills/index.md`, its reference page there where it has one, and its link in `.agents/skills/` where it is linked                                        |
| Local skill     | `.claude/skills/<name>.local/`                                                                                                                                                                                        |

The mirror under `.github/instructions/` is generated: it is never edited by hand.

## 2. Settle Where the Edit Happens

The local corpus has one copy, in the main checkout. Find out whether this session is in it:

```bash
git worktree list --porcelain
git rev-parse --show-toplevel
```

The first `worktree` entry is the main checkout. Where the top level differs from it, the session is
in a worktree, and a local target is edited through step 4. A committed target is always edited in
the checkout that holds the branch it belongs on.

## 3. Make the Edit

Change what the request makes false and leave every true statement as it stands.

Every change is reconciled with the corpus before it lands (an edit, a rename, and the deletion of
step 5 alike) by `references/reconciliation.md`: draft the changed file in the scratchpad, search
every committed and local rule and skill for its subject and for its own path and name, read each
hit in full, and present the reconciliation the precedence table produces. An edit is judged for
what it now repeats, contradicts or supersedes, a changed skill `description` for overlapping
triggers, and a rename or a deletion for every item that depends on what moved or went. Make the
edit, and the actions the reconciliation assigns to other items, once the developer approves it. A
local target gives way to every committed item it meets, and no committed rule, skill or page
changes as a result of editing, renaming or deleting local content.

Every change to a rule, a rename and a deletion included, is checked against
`.rule-library/ai/rule-granularity.md` before it lands, and what the check requires is part of the
reconciliation:

- **An added or changed section** is checked against the construct the rule governs. A section on
  another construct goes to the rule governing that construct, or a new one through
  `ai-adding-rule`. A rule the change would leave governing two constructs is split first, into a
  folder of rules each stemmed for its construct in full.
- **A deletion that leaves a rule with one section**, whose construct a sibling rule governs, folds
  that section into the sibling and deletes the rule's faces through step 5.
- **A merge** happens only between rules that govern the same construct and state the same
  requirement.
- **A split argues each part on its parent's page by default**: the part's `Parity` comment names
  the parent's page, the section that argues the part carries its named pin
  (`<!-- Rule-sync: <digest> <stem> -->`) and links each requirement rather than restating it, and a
  part gets a page of its own only where its argument is a subject the parent's page does not hold.
- **A split or a merge carries every face**: the library files, the pages that argue them and their
  pins, the mirrors, the index entries of the pages it adds (a split subject's wiki folder gets an
  `index.md` where its rules have pages of their own, its library folder none), one gate entry per
  gated rule with its `TextGatedRules` listing and spec cases, or a gate proposed where none exists
  yet, the `RuleIdKeys` entries in `tooling/monorepo/src/config/rules.mts`, and every reference step
  6 sweeps for.

- **Committed rule**: edit the library file and the wiki page together. The library states the rule
  and the page argues it, so a change in meaning lands in both; a change to wording alone may leave
  the page as it is. A paragraph only Claude can act on goes in an `<!-- only: claude -->` region of
  the library file. A changed `description:` also changes the page's entry in the directory's
  `index.md`. A change to what the rule is about, its `paths` or its subject, re-decides how it
  loads on a write per `docs/wiki/reference/ai/rules/write-gate/index.md` in the same edit: a gate
  entry in `tooling/monorepo/src/model/rules/selection/gates/detectors.mts` for a construct a
  pattern finds, a `hold` entry with `severity: 'warn'` and a `when` for an act the text does not
  show, or neither. Never both, and a `warn` hold makes the rule hold no write, so turning a `block`
  hold into one is a loosening to put to the developer. Then regenerate the mirror:

  ```bash
  yarn rules:build
  ```

- **Local rule**: edit the library file, then write its mirror and link, which the one build writes
  for both corpora:

  ```bash
  yarn rules:build
  ```

- **Frontmatter**: adding or removing `jsdoc` or `comment` in a committed rule's `select.text` (a
  local rule's `scope`) adds or reconsiders its `binds.contexts` (a local rule's `audience`) on the
  same terms as `ai-adding-rule`. A change to which agents write prose, such as a new agent or a
  renamed one, is carried into the `binds.contexts` or `audience` of every rule that names it, and
  `rules:check` validates each entry against `.claude/agents/`.

- **Skill**: edit `SKILL.md`, and keep its collapsed `description` at or under 1,024 characters. For
  a committed skill, correct the catalogue row and the reference page wherever the edit made them
  false.

A rename moves the library file, the wiki page and the `.claude/rules/` link with `git mv` (plain
`mv` for a local rule), recreates the link as a relative link to the moved library file, and
rewrites the stem in the library file's `<!-- Parity: keep in sync with … -->` comment and in the
index entry. The build writes the mirror under the new path; for a committed rule it also removes
the old mirror, and a local rule's old mirror is removed by hand. A skill's rename moves its
directory and its frontmatter `name` together, and recreates its `.agents/skills/` link, where it
has one, under the new name.

Committed text never references local content: a local rule's or a local skill's name, path or text
never enters a committed file.

## 4. From a Worktree, a Local Edit Leaves the Worktree

Claude Code refuses a worktree session's edit to the main checkout, and a worktree's local rules are
copies, so an edit made to one is lost at the next refresh. The edit is made in the main checkout:

1. Record the worktree's path from `git rev-parse --show-toplevel`.
2. Run `ExitWorktree` with `action: "keep"`. Never `"remove"`, which deletes the worktree and its
   branch.
3. Make the edit of step 3 or the deletion of step 5 in the main checkout, and for a rule run
   `yarn rules:build` there.
4. Run `EnterWorktree` with the recorded `path`.
5. Refresh the worktree's copies of the local rules and their links, from the worktree's root:

   ```bash
   node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --sync-local
   ```

Where `ExitWorktree` reports no worktree session to leave (the session was launched inside the
worktree rather than entering it), the session cannot reach the main checkout. Stop, and hand the
developer the file's path in the main checkout and the text to place there.

## 5. Delete

Deleting removes every face from step 1, through the route step 2 settled:

- **Committed rule**: remove the library file, the wiki page and the link, and the entry in the
  directory's `index.md`, renumbering the entries below it, and its gate entry, `TextGatedRules`
  listing, gate spec cases and `RuleIdKeys` entry where it has them. `yarn rules:build` then removes
  the mirror the library no longer calls for.

  ```bash
  git rm .rule-library/<path>.md docs/wiki/practices/<path>.md
  git rm .claude/rules/<path>.md
  yarn rules:build
  ```

- **Local rule**: remove the library file, the mirror and the link. They are untracked, so `rm`
  rather than `git rm`. Then run `yarn rules:build`.
- **Committed skill**: `git rm -r .claude/skills/<name>`, `git rm .agents/skills/<name>` where it is
  linked there, and remove its row and its reference page from `docs/wiki/reference/ai/skills/`,
  with the page's entry in that index's Sections list.
- **Local skill**: `rm -r .claude/skills/<name>.local` in the main checkout. In a worktree, remove
  the link it leaves dangling: `rm .claude/skills/<name>.local`.

## 6. Sweep the References

A rename, a removal or a changed meaning can make text elsewhere false. Search for the old path, the
old stem and the old skill name, and correct every hit the change made false, in this same change
and within what the target may change:

- **Committed target**: the tracked tree, and the local corpus beside it, since a committed change
  can leave a local item as stale as a local change can.

  ```bash
  git grep -n '<old stem or name>'
  rg --no-ignore -n '<old stem or name>' CLAUDE.local.md .claude/local .rule-library .claude/skills
  ```

- **Local target**: the local corpus alone, with the second command. Committed text never names
  local content, so no tracked file can depend on a local rule or skill; a tracked hit is a
  coincidence of wording, and a local change edits no tracked file to answer it.

From a worktree, run the local search in the main checkout, during step 4. The reconciliation of
step 3 has already found most of these hits; this sweep catches what its subject search missed.

## 7. Check Once

Run each check that applies, once, after the last edit:

| Target          | Check                                                                         |
| --------------- | ----------------------------------------------------------------------------- |
| Committed rule  | `yarn rules:check`, which fails on a committed finding                        |
| Local rule      | `yarn rules:check`, which prints a local finding beneath its verdict          |
| Committed skill | `yarn workspace @tooling/agents skills:packaging:check`, after `git add`      |
| Local skill     | `yarn workspace @tooling/agents skills:packaging:check`, which only warns too |

A validator reads the committed and the local files of its subject in one run: a committed finding
fails it, and a local one is printed under its own heading and fails nothing.

A committed rule whose body changed fails `rules:check` until the page that argues it is re-pinned.
The failure names the digest the library body now has: read the page against the rule, correct
whatever the page now argues falsely, then set the rule's pin to that digest with
`yarn rules:repin <stem>`, which rewrites that one pin and nothing else on the page. The pin is the
page's unnamed marker for the rule at the page's own stem, and the marker naming the stem for a part
argued on its parent's page:

```markdown
<!-- Rule-sync: <the 12-hex digest rules:check names> -->
<!-- Rule-sync: <the 12-hex digest rules:check names> <the part's stem> -->
```

Fix everything the run reported, then re-run only the check those fixes affected. Report a local
finding rather than leaving it unsaid: it holds nothing, and a later run only repeats it.
