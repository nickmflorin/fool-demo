---
name: ai-adding-skill
description: >-
  Add a skill to this repository, committed for every contributor or local to this machine: settle
  the target and the name, draft SKILL.md with a trigger-bearing description, reconcile it with
  every committed and local rule and skill (refusing what repeats, narrowing what overlaps, and
  updating or deleting what it contradicts or supersedes, in the same change, a local skill never
  changing committed content), add metadata.json only for a vendored skill, place it (a local skill
  from a worktree is written in the main checkout and the worktree re-synced), and validate a
  committed one with the packaging check. Use when the developer says "add a skill", "make this a
  skill", "turn this workflow into a skill", "create a local skill", "scaffold a skill", or invokes
  /ai-adding-skill. Not for changing or deleting an existing skill, which is
  ai-modifying-rule-skill, and not for a convention every edit should follow, which is a rule and
  ai-adding-rule.
argument-hint: '[committed | local] <name>'
---

# Add a Skill

A skill is a procedure that loads only when it is invoked, by its `/name` or by a session matching
its description. A convention every matching edit should follow is a rule instead, attached by path,
and belongs to `ai-adding-rule`. What the skills tier is, and what is in it, is
`docs/wiki/reference/ai/skills/index.md`.

## 1. Settle the Target

Ask when the request does not say. The target decides where the skill lives and who it binds:

| Target    | Directory                      | Binds                         |
| --------- | ------------------------------ | ----------------------------- |
| Committed | `.claude/skills/<name>/`       | Every contributor's sessions  |
| Local     | `.claude/skills/<name>.local/` | This machine's sessions alone |

The `*.local` pattern in `.gitignore` ignores a local skill's directory, so it never reaches a
commit, and a worktree reaches it through the link its seed creates.

## 2. Settle the Name

The name is hyphen-case, lowercase letters, digits and single hyphens. A committed skill's name
takes the `<namespace>-<verb>ing-<object>` pattern `.rule-library/workflow/skill-names.md` sets,
such as `ai-adding-rule`; a local skill's name is its owner's choice. Before taking one:

```bash
ls .claude/skills/
```

- **Unique**: no other skill, committed or local, carries it.
- **Not a harness command**: the harness reserves names such as `/feedback` for its own commands,
  and a skill under one is absent from the listing entirely. `pr-addressing`, which answers review
  feedback, could not have been named `feedback` for exactly this reason.
- **A local skill's frontmatter `name` drops the marker**: `.claude/skills/<name>.local/` declares
  `name: <name>`, so it is invoked as `/<name>`. The frontmatter `name` sets the command, and the
  directory name invokes it as well.

## 3. Draft `SKILL.md`

Draft it in the session's scratchpad, never under `.claude/skills/`, until step 4 clears it. The
frontmatter carries three keys, the shape every committed skill uses:

```markdown
---
name: <name>
description:
  <What it does, in one or two clauses.> Use when the developer says "<phrase>", "<phrase>", or
  invokes /<name>. <What it never does, where that is the likely misreading.>
argument-hint: '[<argument>]'
---
```

- **`name`** matches the directory, less the `.local` marker for a local skill.
- **`description`** is what a session sees before invoking, so it carries the "use when" triggers in
  the phrases a request actually uses. Collapsed to one line, it stays at or under 1,024 characters.
- **`argument-hint`** is optional, and only for a skill that takes arguments.

The body opens with a title and a paragraph saying what the skill does and what it never does, then
numbered `## 1.` sections in the order they run. Every command sits in a fenced block with its
language tagged. Detail a step needs but the procedure does not goes in a `references/` file beside
`SKILL.md`, and code goes in `scripts/` as a thin entry point over a module in `@tooling/agents`,
per `.rule-library/monorepo/dependencies/tooling-layers.md`.

Two constraints hold on the text of a committed skill:

- **No ungated publishing command.** A submitted review, an approval, a merge or a close never
  appears as a bare instruction; each sits beside the prohibition or the gate that governs it.
- **No reference to local content.** A committed skill names no local file's contents and no
  per-machine skill. Naming the mechanism (the `.local.` marker, `CLAUDE.local.md`,
  `.claude/local/`) is fine.

## 4. Reconcile It With the Corpus

Follow `.claude/skills/ai-modifying-rule-skill/references/reconciliation.md`: search every committed
and local skill for the workflow the draft does and the phrases its description triggers on, and
every committed and local rule for what its procedure does; read each hit in full, classify it, and
present the reconciliation the precedence table produces. Continue once the developer approves it,
and apply its actions on other items alongside the skill itself. A local skill gives way to every
committed item it meets (its description is narrowed, its procedure rewritten, or it is dropped),
and no committed skill, rule or page changes because of it.

## 5. Add `metadata.json` Only for a Vendored Skill

A skill written here carries no `metadata.json`. A skill copied from an upstream repository carries
one recording where it came from, so a re-sync is a diff against a known baseline:

```json
{
  "upstream": {
    "repository": "https://github.com/<owner>/<repo>",
    "path": "skills/<name>",
    "pinnedCommit": "<40-hex commit>",
    "verified": "YYYY-MM-DD"
  },
  "license": "<license>",
  "abstract": "<one sentence>",
  "modifications": ["<each change made to the upstream text, and why>"]
}
```

The packaging check fails a `metadata.json` whose `upstream` lacks any of the four fields.

## 6. Place It

- **Committed**: write the files in this checkout.
- **Local, in the main checkout**: write them in place.
- **Local, from a worktree**: the main checkout holds the one copy, and the worktree links to it.
  Follow step 4 of `.claude/skills/ai-modifying-rule-skill/SKILL.md`: leave the worktree, write the
  skill in the main checkout, return, and re-sync. Then confirm the worktree sees it:

  ```bash
  ls -la .claude/skills/<name>.local
  ```

  Where it does not, say so: the skill is in place in the main checkout, and this worktree lacks its
  link.

## 7. Validate the Skill, and Record a Committed One

The packaging check reads the skills git tracks beside the local ones, so it does not see a new
committed directory until it is staged. Stage a committed skill, then run the check once:

```bash
git add .claude/skills/<name>
yarn workspace @tooling/agents skills:packaging:check
```

A local skill needs no staging: the same check reads it as a local file, and prints what it finds
there beneath its verdict without failing. Report every local finding it prints.

A committed skill gets its row in the Committed Skills table of
`docs/wiki/reference/ai/skills/index.md` from `yarn docs:skills-index`, which reads its frontmatter.
A skill whose behavior a row cannot convey also gets a reference page beside it, which the generated
row links, and an entry in the index's Sections list. A local skill is recorded nowhere committed.
