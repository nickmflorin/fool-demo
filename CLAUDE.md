# Larder Monorepo

Yarn workspaces monorepo for Larder, a pantry tracker: the `@larder/units` and `@larder/pantry`
packages, the `api` HTTP service, the `larder` command-line tool, the `@larder/node-lib` library the
tool and the tooling share, and the ten `@tooling/*` workspaces that run the rule library, the
hooks, the agents' and skills' scripts and the checks. Every workspace is TypeScript that Node runs
from source, with no build step.

## Packages

`docs/wiki/reference/codebase-index.md` lists every package with its name, how it is built and what
it does. That table is generated from the manifests by `yarn docs:index`, and
`yarn docs:index:check` fails CI when it drifts, which is why it is not duplicated here. Every
package is a yarn workspace, listed in the root `package.json` `workspaces` array.

A workspace's sub-type (recorded in the `workspace` field of its `package.json`) decides its folder
group: `apps/`, `services/`, `clis/`, `packages/`, `ui/` or `tooling/`. What a project, a workspace,
an app, a package and each sub-type are is `docs/wiki/reference/monorepo/structure/taxonomy.md`, and
the folder groups are `docs/wiki/reference/monorepo/structure/layout.md`.

The root `dev`, `build`, `typecheck`, `test` and `eslint` scripts fan out to every workspace with
`yarn workspaces foreach -A`, and their `--exclude larder-monorepo` flag leaves out only the root
workspace itself; the `eslint` fan-outs lint the root's own files first, through `eslint:root`.

Per-package detail (what each one owns, how it is structured, and how it works) lives in
`docs/wiki/reference/workspaces/`, one directory per package under its folder group's directory
(`clis/larder`), whose `index.md` carries the package's primary information and whose pages beside
it each hold one subject. Workspace Documentation
(`.rule-library/documentation/workspace-documentation.md`) has a package's root `README.md` carry
its name, one sentence and a link there, and nothing the page holds.

## Always-On Invariants

**Single Version Policy.** An external dependency shared by 2+ workspaces is declared once in the
`catalog:` section of `.yarnrc.yml` and referenced as `catalog:`; internal packages use
`workspace:*`. `yarn constraints` enforces this in CI; `yarn constraints --fix` rewrites violations.

**Commit as you go, push when the work is done.** Commit each piece locally as it lands; push the
branch once the set is complete, rather than after every commit. A rebase that rewrites
already-pushed history is the exception, and it is pushed by itself, before new commits land on top
of it:

```bash
git add -- <paths>                  # the paths this change wrote, and no others
git commit -m "..." -- <paths>      # as many times as the work takes
git push -u origin <branch-name>    # once, when the set is complete

git rebase origin/<base>
git push --force-with-lease=<branch-name>:<expected-sha> --force-if-includes -u origin <branch-name>   # the rewrite, alone
```

A piece is one coherent change. Work already written in the working tree is committed as one commit
per coherent change, never cut into slices of files that are staged and committed one straight after
another: each commit runs the pre-commit checks over its own staged files, so every extra commit
pays the fixed cost of those checks again and a finding on one slice stops the ones behind it.

Nothing is committed or pushed to `main`: work with no branch yet starts on one of its own, per
`docs/wiki/practices/workflow/checkout-selection.md`.

Always `git push -u origin <branch-name>`. Use the pinned lease
`--force-with-lease=<branch-name>:<expected-sha> --force-if-includes`, never plain `--force`, and
only when history was genuinely rewritten. A bare `--force-with-lease` is refused, because every
state read refreshes the remote-tracking ref it would compare against.

**A check runs once, when the work is done.** Which checks that covers, when each runs, its one
exception and the schedule that sits outside it are
`docs/wiki/practices/workflow/verification-commands.md`.

**Shared libraries reach every consumer.** A change to a shared library reaches every workspace that
depends on it, so find the call sites before editing. Which workspaces are shared libraries, and how
many importers call for a plan first, are `docs/wiki/practices/workflow/change-scope.md`.

**A doc block follows its vantage, never the files beside it.** A JSDoc block opens from the
position the reader meets the declaration in: `Renders…` or `A component that …` on a component, a
predicate on a function, a method, a class or a utility type, `Defines…` on a constant, a static
field or any other type, `Describes…` on a shape mirroring a stored row or a wire format, a noun
phrase on every other member. It carries a what and, only from outside the repository, a why; it
never carries the how. A block that restates its declaration is deleted rather than reworded, and a
file full of narrative blocks is legacy rather than a template, because surrounding code is the
lowest tier of precedence. The rules are `docs/wiki/practices/code-quality/style/commenting/jsdoc/`,
the write gate holds a block until its leaf has been read, and the `rewriting-jsdoc` skill is the
procedure for a branch's worth.

```typescript
// Correct: the opener is the reader's vantage, and the second paragraph is a why no code states.
/**
 * Renders the search field.
 *
 * On a coarse pointer the input keeps 16px type: iOS zooms the page when a focused input's text is
 * smaller than that.
 */

// Disallowed: a caption, then the body in prose.
/**
 * The search field. It sets the input's height and text size to match the segmented controls.
 */
```

**Committed rules outrank local ones.** The full order, from a direct user directive down to
existing code, and what a local rule contradicting a committed one calls for, are
`docs/wiki/practices/workflow/rule-precedence.md`.

**Stay in your own checkout.** This repo is checked out several times at once (worktrees under
`.claude/worktrees/`, sibling clones). Never read, edit, or point configuration at another checkout,
apart from the main checkout's local files. The rule, and the paths it passes, is
`docs/wiki/practices/workflow/worktree-isolation.md`.

## Rules and Documentation

Prescriptive rules have one source, `.rule-library/`, argued at length in `docs/wiki/practices/` and
mirrored for Copilot into `.github/instructions/`, which is generated. `.claude/rules/` is an index
of symlinks into the library: a rule has one where its frontmatter's `select.acts` (a local rule's
`operations:`) names `read`, and none where it does not. Every committed rule declares `select:` and
a `review` entry under `enforcement:`, and every local rule the flat `operations:` and `review:`,
with no default for any. The trees share one path shape, offset by one segment:

```text
docs/wiki/practices/<path>.md   ⟷   .rule-library/<path>.md   ⟷   .github/instructions/<path>.instructions.md
                                    .claude/rules/<path>.md  →  ../../.rule-library/<path>.md   (attaches on read)
```

A rule split from a larger one is argued on its parent's page, which carries a named pin for it, and
a page with no rule names the tool that enforces its convention, so a rule's page is the one its
`Parity` comment names. Edit the library file and the wiki page in the same change, then run
`yarn rules:build` to regenerate the mirror. Never edit `.github/instructions/` by hand. A paragraph
only Claude can act on is fenced in an `<!-- only: claude -->` region, which is stripped from the
mirror; the text outside every region is held byte for byte.

| Where                       | Holds                                                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `docs/wiki/practices/`      | Prescriptive conventions, argued. Every page argues a rule or names its tool                                            |
| `docs/wiki/reference/`      | Descriptive: per-package pages, AI tooling, monorepo, scripts, testing and workflow mechanics                           |
| `docs/engineering-journal/` | Dated artifacts (ADRs, plans, specs, spikes). Superseded, never updated (a plan's progress and its amendments excepted) |

Where a document goes, which other zones the convention defines, and why no zone is added beside
them, is `docs/wiki/practices/documentation/document-placement.md`.

A path a page invents on purpose outside a code fence is declared in an
`<!-- illustrative-paths: … -->` comment on that page, and a workspace name it invents, such as
`@larder/scheduling`, in an `<!-- illustrative-names: … -->` comment.

### Nested `CLAUDE.md` Files

A package's `CLAUDE.md` does not override this one. Nested files **merge**: every file from the
working directory up to the repository root is concatenated into context, and a package's file joins
them the first time something in its subtree is read. Nothing is masked, so two files that disagree
are two live claims with no mechanism to break the tie.

What a nested file carries is therefore additive and narrow: the package-local mechanics that change
what you do inside that package, and the invariants a change there can violate silently. It never
restates a root invariant and never duplicates the package's page under
`docs/wiki/reference/workspaces/`: a second copy of either drifts, and once it has drifted both
copies are equally authoritative.

Where a package genuinely diverges from a root rule, it names the rule and says why it does not
reach. An invented package that keeps its own lockfile says so in its first lines:

```text
NOT a yarn workspace: it has its own `yarn.lock` and its own lifecycle. Run yarn commands from
this directory, never through `yarn workspace`.

The root Single Version Policy does not reach this package, because `yarn constraints` only walks
real workspaces. Its dependency versions are pinned by hand in this directory's manifest.
```

Divergence named that way is resolvable by anyone reading it. An unmarked local claim is not.
