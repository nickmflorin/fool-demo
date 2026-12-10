---
description:
  'Which ESLint rules to satisfy while writing and which to leave to the fixer, as the rule-scope
  catalog classifies them'
paths:
  - '**/*.ts'
  - '**/*.tsx'
  - '**/*.mts'
  - '**/*.cts'
  - '**/*.js'
  - '**/*.jsx'
  - '**/*.mjs'
  - '**/*.cjs'
select:
  acts: ['read', 'design-document']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/write-scope.md -->

# Write Scope

Every ESLint rule the repository enables sits in one of three groups, and the group decides whether
the rule is yours to satisfy as you write. The catalog is
`tooling/eslint/src/agents/rule-scope.mts`; the list it produces, every rule by group, is
`docs/wiki/reference/ai/rule-scope.md`. Open the list when a rule's group is in doubt.

1. **Satisfy while writing every rule with no fixer.** Nothing rewrites these, so the text has to be
   right as it is written, and a finding the Stop pass hands back is a defect in the writing. The
   ones that bite most: `@stylistic/max-len`, `no-console`, `no-restricted-imports` and
   `no-restricted-syntax`, `@typescript-eslint/no-non-null-assertion`, `jsdoc/informative-docs` and
   `jsdoc/require-description`, `react/no-multi-comp`. Where a rule page exists for one of these it
   attaches by path; the rest mean what they mean in any linter. The two JSDoc rules bind the
   context that writes the block, the main thread or the prose-writer: a code-writing agent outside
   the prose audience leaves the declaration bare and reports its why, per
   `docs/wiki/practices/workflow/subagent-dispatch.md`.
2. **Leave to the fixer every rule with a fixer that needs no type program.** The sorters
   (`perfectionist/*`, `import-x/order`), `prettier/prettier`, and the `jsdoc/` shape rules
   (`sort-tags`, `multiline-blocks`, `tag-lines`) are the bulk of it. Spend no reasoning on these:
   the check runner rewrites them at `Stop` and at a commit (the `eslint` cells, `fix` by default)
   and lists what it rewrote, and no rule page documents them. A sorter is reported rather than
   fixed after an edit, because its fix moves lines the next edit into the same file was written
   against; it is fixed at `Stop`.
3. **On request, satisfy every rule that needs a type program.**
   `@typescript-eslint/no-floating-promises`, `no-unnecessary-condition`, the `no-unsafe-*` family,
   and the type-aware rules that have a fixer, such as `@typescript-eslint/dot-notation`, which the
   On Request table of `docs/wiki/reference/ai/rule-scope.md` lists. No hook runs them; they surface
   through `eslint:changed`, `mcp__eslint__lint-files` and CI. They are still yours to satisfy (the
   group is about the cost of the program, not the kind of rule), and the LSP tool is how a
   type-level constraint is settled while writing, per
   `docs/wiki/practices/workflow/verification-commands.md`.

The schedule that decides when each checker runs, and what a finding does to the turn, is
`docs/wiki/reference/workflows/checks/schedule/index.md`.
