<!-- Rule-sync: af3bae27ffb6 -->

# Work Attribution

<!-- illustrative-paths: docs/business/finance/software-capitalization.md -->

Every unit of work is attributable to a deliverable and to the people accountable for it. Six habits
carry that. None of them is new; what is new is knowing what depends on them.

## Content

The habits are cheap individually and worth almost nothing individually. Their value is cumulative:
together they make it possible to answer, months later and without asking anyone, what a given piece
of work was for. That question gets asked more often than it looks: during a postmortem, when
scoping a rewrite, when an auditor arrives.

### What Belongs Here

This page sets how work is attached to a deliverable and to its authors: the issue a pull request
links, the milestone an issue belongs to and how it closes, the honest use of conventional commit
types, who a commit credits as its author, and which files a commit carries.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a pull request body is written**: [PR Descriptions](./pr-descriptions.md)
- **The accounting policy the habits on this page feed**:
  `docs/business/finance/software-capitalization.md`

## Every Pull Request Links an Issue

A pull request opens against an issue, and an issue belongs to a milestone. Work that reaches `main`
attached to neither is not lost, exactly (it is in the history), but recovering what it was for
means reading commit messages and guessing, done by someone who was not in the room. A pull request
that only advances an issue links it with `Part of` instead of a closing keyword, as
`.github/pull_request_template.md` gives it, so the issue stays open for the work that remains.

```text
Correct: the body links the issue, so the pull request joins a deliverable.
  mcp__github__create_pull_request   title: 'feat(dunning): plan-driven grace period'
                                     body: <a description of the change, then: Closes #424>

Disallowed: the body links no issue, so the work reaches main attached to no deliverable.
  mcp__github__create_pull_request   title: 'feat(dunning): plan-driven grace period'
                                     body: <a description of the change, and nothing else>
```

The cost of the habit is one line in a PR body. The cost of skipping it is paid by a different
person at a worse time, which is the shape of every convention worth having.

An issue is filed from a template under `.github/ISSUE_TEMPLATE/`, a task, a bug or a deferred item.
Each one reminds the filer to set the milestone, since a pull request closing an issue without one
fails the issue-link check, and to name the kind of work the closing pull request carries, so the
attribution starts at the issue rather than being reconstructed when the pull request opens.

The moment to pay it is the one this rule is least likely to be read at, because no file read brings
the rule into context when a pull request opens. The `rule-reminder` hook closes that gap: it denies
a session's first pull request create, whether through the MCP tools, `gh pr create`, `hub` or a
REST or GraphQL create, and its first pull request edit carrying a body, with the rule's text as the
reason, and the repeat passes. Once per session puts the rule in front of the author without making
every call pay for it. `PR_RULES_MODE` takes `deny` (the default), `warn` to inject the text and let
the call through, or `off` to turn off that hold and nothing else, as
`docs/wiki/reference/ai/settings/hooks/overrides.md` lists.

## Commit Types Are a Classification, Not a Style Choice

The conventional commit type is the only structured statement of what a change did. Tooling and
people who never open the diff read it:

| Type                   | Means                                                  |
| ---------------------- | ------------------------------------------------------ |
| `feat`                 | Functionality that did not exist before                |
| `fix`                  | A defect in functionality that already shipped         |
| `perf`                 | Existing behavior made faster or cheaper, and no other |
| `refactor`             | Restructuring that adds no functionality               |
| `style`                | Formatting alone, with nothing the code does changed   |
| `revert`               | An earlier commit undone                               |
| `build`, `chore`, `ci` | Dependencies, tooling, configuration, pipelines        |
| `docs`, `test`         | Documentation and tests                                |

The failure worth naming is inflation: reaching for `feat` because the work was substantial, when
what it did was restructure. That is a misclassification rather than an overstatement, and it is the
one people commit without noticing, because `feat` reads as a compliment.

Pick the type from what the change did, never from how significant it felt.

`CommitTypes` in `tooling/monorepo/src/config/commits.mts` declares the set once, and the set holds
the types this repository writes rather than every type a preset offers. The commitlint config
refuses any other at the commit-msg hook and in CI, which lints the pull request title as well as
each commit, because a squash merge makes the title the header that lands on `main`. A spec in
`@tooling/github` fails when this table and the declaration disagree, so the table is a reading of
the set rather than a second copy of it.

## Milestones Are Deliverables That Close

A milestone names a coherent piece of functionality that starts, gets built and goes live. That
shape is what makes it a useful unit at all.

A milestone that never closes describes nothing: it accumulates work indefinitely and reports no
completion, so it stops being a deliverable and becomes a label. Scope one so that finishing is
possible, and close it when it is finished.

## Cancelled Work Is Closed as Not-Planned

Abandoning work means closing its milestone and issues as **not planned**. Leaving them open is the
common alternative and it is worse than it looks: an open milestone nobody intends to finish is
indistinguishable, from the outside, from one still in progress. The explicit close is what converts
an abandonment into a fact anyone can read.

## No Tool Is Credited as an Author

A commit carries no `Co-Authored-By` trailer naming an AI tool, and a pull request body carries no
generated-with footer. Assistants add both by default, so the question is not whether to write them
but whether to let them stand.

They do not stand because `Co-Authored-By` is not a thank-you note. Under git and GitHub convention
it states authorship: GitHub surfaces it on the commit and credits it on the contributor graph, the
same way it credits a person who wrote half the change. A tool that helped write a change
facilitated it. The person who commits the change is the one who reviewed it, who answers for it in
a postmortem, and who is accountable when it is wrong, and a trailer naming a tool as co-author
blurs exactly that.

```text
Disallowed: the trailer credits a tool with authorship of the change.
  feat(dunning): plan-driven grace period

  Co-Authored-By: Claude <noreply@anthropic.com>

Correct: the commit states the change, and the committer is its author of record.
  feat(dunning): plan-driven grace period
```

Left to personal configuration, the trailer lands or does not depending on who ran the tool, and the
history ends up saying different things about identical work. So `.claude/settings.json` sets
`attribution.commit` and `attribution.pr` to empty strings, which stops Claude Code asking for
either line in every session in this repository without anyone having to configure it.

The setting removes the instruction and not the habit. A model writes the trailer on its own, and a
squash merge carries it to `main` unless something refuses it, so the trailer is refused where it
would land instead: commitlint's `no-ai-co-author` rule at the commit-msg hook and in CI, and the
`commit-attribution` hook before an agent's `git commit` runs, which still holds when the git hooks
are skipped. Both identify a tool by the email address it writes rather than by its name, because a
person can share a tool's name and cannot hold a tool's address; `AiCodingTools` in
`tooling/monorepo/src/config/commits.mts` lists them.

The `attribution` setting in `.claude/settings.json` reaches one tool. The rule still binds a
trailer another assistant adds, one a commit template suggests, and one typed by hand. None of this
reaches a person who co-wrote a change: they keep their `Co-Authored-By` trailer, because for them
it is true.

## A Commit Carries Only What This Change Wrote

A checkout is rarely holding one thing. It carries an edit made by hand while a session runs in it,
a file half-written, work meant for a different branch, or something deliberately held back, and
none of that is visible in a diff. A commit that stages whatever `git status` happened to list
therefore publishes a decision nobody made, and the person it is attributed to finds out afterwards.

The discipline is to stage by path: read `git status --short` before each commit, and where it names
a file this change did not write, put that file to whoever owns it before staging it. Ask once for
the whole set rather than once per file, and keep committing this change's own work while the answer
is outstanding, so the question costs nothing in progress.

```bash
# Correct: the paths this change wrote are staged, and the commit names them, so nothing else in
# the index rides along.
git add -- services/api/src/roster.service.ts services/api/tests/roster.service.test.ts
git commit -m 'feat(roster): seat ordering' -- \
  services/api/src/roster.service.ts services/api/tests/roster.service.test.ts

# Disallowed: `add` names paths and `commit` then takes the whole index, including anything
# another process staged.
git add services/api/src/roster.service.ts
git commit -m 'feat(roster): seat ordering'
```

The disallowed form is worth dwelling on, because it reads as staging by path and is not. `git add`
narrows what it stages and narrows nothing else; the bare `git commit` after it commits every staged
path. The hazard is live here rather than theoretical: several sessions can share a checkout's
index, and a `git mv` stages its rename the moment it runs, so a commit written for two files can
carry a third nobody was thinking about. `git commit -- <paths>` takes those paths whatever else the
index holds, which is why it is the form worth the extra characters. It refuses a path git does not
track yet, so the paths are staged first, and staging them is also what gives the debug-output check
a staged diff to read.

Two constraints apply once a file from outside the change is approved into it. Never stage one
blind: read it first, so the message describes what it actually changes rather than what its
filename suggests. And name it in the body, grouped by subject: a docstring fixed on a module the
commit already touches rides along quietly, and an unrelated feature edit takes its own commit.

Asking is not free, and saying so is part of asking well. A commit carrying this change alone leaves
the pull request lagging the working copy, and a file that sits unstaged across several pushes is
work that can be lost. Name that cost, as in "these four files have been unstaged across two
pushes", because it is what turns an open-ended question into one that can be answered in a word.

### A Case-Only Rename Is Committed From the Index

A rename that changes only a path's case is the one change the pathspec form cannot commit. On a
case-insensitive disk the two spellings are one file to the filesystem and two paths to git, so a
pathspec naming both is refused with `will not add file alias`. The rename is staged with
`yarn move:paths <from> <to>` or `git mv` instead and committed from the index with no pathspec. A
commit with no pathspec is the form the section "A Commit Carries Only What This Change Wrote" warns
against, so the same reading has to come first: `git status --short` before the move, and the index
holding only this change's paths when the commit runs, with anything else staged unstaged or
committed on its own before it.

```bash
# Correct: `git status --short` showed nothing staged, `yarn move:paths` (or `git mv`) stages the
# rename, so the index holds it alone, and a commit with no pathspec takes exactly it.
git status --short
yarn move:paths app/features/rooms/tests/roomBanner.test.tsx app/features/rooms/tests/RoomBanner.test.tsx
git commit -m 'test(rooms): name the banner spec after its component'

# Disallowed: the pathspec names both case variants, and git refuses it as a file alias.
git status --short
git mv app/features/rooms/tests/roomBanner.test.tsx app/features/rooms/tests/RoomBanner.test.tsx
git commit -m 'test(rooms): name the banner spec after its component' -- \
  app/features/rooms/tests/roomBanner.test.tsx app/features/rooms/tests/RoomBanner.test.tsx
```

## Why It Is Not Only Hygiene

The first four habits on this page (the issue link, the commit type, the closing milestone and the
not-planned close) feed the software-capitalization policy at
`docs/business/finance/software-capitalization.md`. Under that policy a GitHub milestone is the unit
of accounting (the thing that gets authorized, built, and placed in service), and the conventional
commit type is an input to whether a change is capitalized or expensed.

That raises the stakes on two of the habits in particular. Work assigned to no milestone cannot be
attributed to a project and lands in an exceptions list for manual triage, which the policy names as
the single largest driver of audit friction. And a `feat:` on a refactor is not a style nitpick
there; it is a misstatement in the evidence behind a financial figure.

None of that changes what the habits are. Follow them for the ordinary reason, that attributable
work is findable work, and treat the accounting dependency as the reason they are not negotiable.
