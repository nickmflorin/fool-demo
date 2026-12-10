---
description:
  'Find the call sites before editing a shared module, check the most recent real example against
  the official docs online before mirroring it, and escalate past the named thresholds'
select:
  acts: ['read', 'plan']
  design-units: ['prose', 'tree', 'table']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/change-scope.md -->

# Change Scope

<!-- illustrative-names: @larder/recipes -->

How far a change reaches is decided before it is made.

## The Baseline Is Named Before the Diff

- **A task that compares, cleans up or rebases has a baseline, and `origin/main` is not it by
  default.**
- **The baseline is the pull request's base branch, or the branch the request named.**
- **Establish the baseline before reading a diff and state it in the task's first reply.**
- **Read the base through `mcp__github__pull_request_read` at `method: get`, whose `base.ref` names
  it.**

```bash
# Correct: the base the pull request actually targets, read rather than assumed.
git diff origin/feat/transcript-search...HEAD

# Disallowed: main is the wrong base under a stack, so the diff carries the branch below as well.
git diff origin/main...HEAD
```

## Other Open Pull Requests Are Surveyed Before a Decision

- **Before a plan, a design decision, a new build or a refactor, survey every open pull request not
  merged into `main`, drafts included, in one bulk read of base, head, draft state, title and
  changed paths**, and read further only those whose paths overlap.
- **Name each that overlaps, stacks, conflicts or needs updating in the reply that carries the
  decision, or say the survey found none.** A decision that duplicates or contradicts one goes to
  the developer before it is made.
- **Repeat the survey after a pull request opens or merges, and before a pull request is opened or
  marked ready.** It never replaces the baseline, the blast-radius count or the trial merge.
- **Work an open pull request of the developer's own already carries lands on that pull request's
  branch, drafts included**, in the checkout `.rule-library/workflow/checkout-selection.md` selects
  for it, and no new branch or pull request is opened. A pull request carries the work where it
  closes the same issue, or where the work is a follow-up to or a correction of its own change.

```text
Correct: the survey finds the developer's open pull request whose change the work corrects, so the
fix lands on its branch.
  "Survey: #4730 (draft, feat/ledger-split, the developer's own) added the reader this fixes, so
   the fix goes on that branch, in its worktree, and no new pull request is opened."

Disallowed: the correction gets a branch and a pull request of its own beside the one it corrects.
  git fetch origin main
  git worktree add .claude/worktrees/ledger-fix -b fix/ledger-reader --no-track origin/main
```

- **A new pull request is opened for such work only where the developer asks for one**, in the
  request or in answer to a question about where the work goes.
- **Work on a concern no open pull request carries still gets a branch of its own.**
- **A pull request another author opened is never the landing place on this ground**, since
  `.rule-library/workflow/agent-behavior.md` bars pushing to its branch without the developer's
  explicit permission.

## Blast Radius

- **Before modifying a shared module (changing a signature, a type or a return value), find the call
  sites.**

The shared libraries are every workspace not declaring the `tooling` sub-type that two or more other
workspaces depend on:

```bash
# Count importers before editing. @ui/base is imported by subpath, so match the prefix.
git grep -l "from '@larder/recipes" -- '*.ts' '*.tsx' '*.mts' | wc -l
git grep -l "from '@ui/base" -- '*.ts' '*.tsx' '*.mts' | wc -l
```

| Importer count | Action                                        |
| -------------- | --------------------------------------------- |
| 0–2            | Proceed normally                              |
| 3–5            | Review each consumer to confirm compatibility |
| 6+             | Present the change plan before editing        |

- **Proceed normally for 0 to 2 importers, review each consumer to confirm compatibility for 3 to 5,
  and present the change plan before editing for 6 or more.**
- **Every shared library is already past the 6+ threshold, so a change to its public surface needs a
  plan first.** The count for any of them is the search above with the package name swapped in.
- **The plan this row asks for presents the correct change and its reach, never a narrower one
  chosen to avoid the plan.** The threshold decides when the developer sees the change and never
  which change is made.
- **A fix to a shared library is never traded for a workaround at the call sites because the library
  has many importers**, per _The Correct Fix Wins_ in `.rule-library/workflow/agent-behavior.md`.
- **Reach never decides a recommendation or a now-or-later call.** A finding states what a change
  touches, and never uses that as grounds to defer or narrow it.
- **Count rather than assume for anything else.**

A change to `@ui/base` gates every workspace that depends on it, because it has no build step and is
compiled from source by its consumers.

## Pattern Mining

- **When implementing something that has been done before, find the most recent real example and
  read it.**

The example is evidence of the current state, never automatically the template:

```bash
# The most recently added instance of a pattern, newest first.
git log --oneline -10 --diff-filter=A -- 'services/api/src/**/*.service.ts'
```

- **Before mirroring, check the pattern against the dependency's official documentation online,
  current for the major in `package.json`.** `docs/wiki/practices/workflow/rule-precedence.md` ranks
  that documentation, and every rule, above the example.
- **When the example, the rules and the documentation agree, mirror freely.**
- **Where they conflict, present the legacy pattern and the documented ideal with their trade-offs,
  per the escalation row for competing valid approaches, and let the developer pick.** Matching the
  real code is right only after the developer chooses it.
- **Never mirror a sibling's structure where a rule governs that structure, and never write "model
  it on" a sibling into a brief or a plan for one.** The brief or the plan names the rule's shape,
  and the sibling that breaks the rule is migration debt, per the next section.

```text
Correct: the plan names the shape the rule sets, and the sibling is reported as debt.
  "The new validator's exec.mts calls one model method and prints, per tooling-models. The
   validators beside it keep their logic in main.mts, which the rule rules out."

Disallowed: the plan names a sibling as the template for a structure a rule governs.
  "Model the new validator on validate-invoices beside it."
```

- **The most recent example of a pattern is evidence of the current state, and never a reason to add
  onto a layer that no longer fits.** The change reshapes that layer instead, per
  `.rule-library/workflow/agent-behavior.md`.

## Existing Code and Prose Convert When a Change Edits Them, Never in a Sweep

Every rule governs new code and prose, and the code or prose a change already adds to, moves or
rewrites. What was written before a rule is migration debt, never precedent: a declaration comes
into conformance in a change that already edits it, a documentation section in a change that adds to
or edits it, and neither is converted as a side effect of unrelated work. A rule repeats this only
where its own case differs: what a conversion reaches, or a narrower or wider scope.

- **What was written before a rule is migration debt, never precedent.**
- **A declaration comes into conformance in a change that already edits it, and a documentation
  section in a change that adds to or edits it.**
- **Never convert existing code or prose as a side effect of unrelated work.**
- **A layer a change passes through is code the change edits, so it is brought into conformance and
  into shape in that change.** The layers are the ones `.rule-library/workflow/agent-behavior.md`
  defines under Changes.
- **The ban on converting as a side effect of unrelated work reaches code the change does not pass
  through, never the layers it does.**

## Escalation

- **Stop and ask rather than guessing.**
- **Present a plan before starting where the change spans more than five files and its approach is
  still open.**
- **Ask where a test fails twice under different approaches, because the requirement may be
  misunderstood.**
- **Confirm the deletion is intended before an edit removes more than two hundred lines net**: the
  lines it removes beyond the lines it adds.
- **Present the options with their trade-offs where two or more valid approaches have no clear
  winner.**
- **Confirm scope before modifying shared infrastructure: migrations, auth, the API contract.** The
  confirmation covers the correct change, never a narrower one chosen because the infrastructure is
  shared.
- **Ask rather than making speculative changes on a build or typecheck failure whose fix is not
  obvious.**

| Situation                                                            | Action                                     |
| -------------------------------------------------------------------- | ------------------------------------------ |
| The change spans more than five files and its approach is still open | Present a plan before starting             |
| A test fails twice under different approaches                        | Ask — the requirement may be misunderstood |
| About to remove more than two hundred lines net                      | Confirm the deletion is intended           |
| Two or more valid approaches with no clear winner                    | Present the options with their trade-offs  |
| Modifying shared infrastructure — migrations, auth, the API contract | Confirm scope before proceeding            |
| A build or typecheck failure whose fix is not obvious                | Ask rather than making speculative changes |

- **The file row is crossed by breadth and an open approach together, never by a count alone.**
- **An approach is open where the diff will carry a decision the request did not settle: an
  abstraction, a naming, a design the developer has not seen.**
- **An approach is settled, whatever the file count, for a change the developer named (a removal, a
  rename, a sweep or a conversion they asked for), an addressing pass answering review feedback (a
  self-review's included) where each fix was approved thread by thread, a mechanical move, rename or
  repoint of paths, a prose-only change to comments, JSDoc blocks or documentation pages, and a
  design-level fix a self-review pass makes on the developer's own pull request.**
- **A settled change starts in the same turn.** Where it spans more than five files, the plan the
  last section asks for is stated for the record, and the work follows it without waiting.

```text
Disallowed: the removal was asked for by name, and the turn ends on a plan nobody needs to answer.
  "The swarm removal touches nine pages. Here is the plan; say go."

Correct: the plan is stated, and the work starts in the same turn.
  "Removing the swarm skill from the nine pages that name it: <paths>. Baseline: origin/main.
   Out of scope: the dated research file. Starting now."
```

- **A reshape of the layers a change passes through is a settled approach where the request named
  the change**, so it starts in the same turn with its reach stated.
- **That reshape is still presented first where it crosses another threshold of this rule**: a
  shared library with six or more importers, or shared infrastructure such as migrations, auth or
  the API contract. A design-level fix a self-review pass makes on the developer's own pull request
  is not presented first for reaching a shared library: it states its plan and proceeds, per "What a
  Plan States Before a Refactor Begins" below.
- **The deletion row is crossed by a net removal alone.** A rewrite that replaces the lines it
  removes, a reshape of a layer the change passes through included, is not a deletion under the row
  and asks for nothing.
- **The deletion row's confirmation asks whether behavior or content was removed by accident**,
  which is what the row exists to catch.

`tooling/agents/src/guards/hooks/change-scope/hook.mts` holds the rows a hook can check on the edit
they are about:

- Path rows: fire once per session for each shared library and each kind of shared infrastructure,
  with the notice arriving beside the result of the edit that crossed it. A file inside a shared
  library, the migration ledger, the auth theme or the API contract (a controller, a resolver, a
  transfer object) crosses one.
- Deletion row: fires once per file per session on an edit whose net removal, the lines it removes
  beyond the lines it adds, passes two hundred.
- `CHANGE_SCOPE_MODE`: `warn` by default, delivering the notice beside the edit's result; `deny` is
  a machine's own choice and denies the edit; `off` silences it. Every hook's switch is
  `docs/wiki/reference/ai/settings/hooks/overrides.md`.
- No hook: the file row, and the rows a hook cannot check at all (a test failing twice, competing
  approaches, an opaque build failure), stay the session's own judgment.

- **When several approaches are valid, present them rather than silently picking one.**

```text
Disallowed — silently picking an approach when more than one is valid:
"I'll store the filter state in localStorage."

Correct — present the options with their trade-offs:
"Filter state can live in the URL search params (shareable, survives refresh, matches the other
 admin tables) or in localStorage (persists across sessions, invisible to a shared link). Which
 fits here?"
```

## A Large or Unverifiable Change Gets a Second Opinion First

- **Before the first edit of a change that crosses a threshold above, or that no command in the
  session can check, put the approach to an independent reviewer.**
- **This binds the session that dispatches agents, never a subagent.** A subagent seeks no second
  opinion and never calls the advisor tool: its brief settles the approach, and the dispatching
  session reviews its result.
- **A change crosses where it meets the file row with its approach still open, a shared library with
  six or more importers, or a change no command in the session can check.**
- **A settled change crosses no threshold through the file row alone.** It is still reviewed where
  it reaches a shared library with six or more importers or no command can check it.
- **The advisor tool reviews where the session has one, otherwise a read-only subagent.**
- **Give the reviewer the plan the next section asks for, the constraints, and what cannot be
  verified, and never the conclusion to confirm.**
- **Act on what returns.** Where it conflicts with evidence already gathered, put the conflict back
  to the reviewer once instead of choosing silently.
- **The report names the change the review made to the approach.**
- **The review is not a substitute for the plan the developer approves, or for a check that can
  run.**

```text
Disallowed: a sixty-site rewrite that no command can check, started on the first approach thought of.
  "Converting every set to a frozen object across the six tooling packages now."

Correct: the approach is put to a reviewer first, and its objections shape the batches.
  "Before converting, I put the approach to a reviewer. It flagged that the key sorter reorders a
   frozen object's members, so sets whose order is read stay arrays, and I batch accordingly."
```

## What a Plan States Before a Refactor Begins

Two rows ask for a plan: the 6+ importer count under Blast Radius, and the five-file row in the
table above. Before the first edit, state four things:

1. **State the files the change touches, by path.**
2. **State the public API or naming the change introduces or renames.** That is every exported
   symbol, type, option and file name.
3. **State what is out of scope.** That is the adjacent work the author believes the code needs and
   the request did not name, listed by name and left undone.
4. **State the baseline the change is measured against.** That is the pull request's base branch, or
   the branch the request named, per "The Baseline Is Named Before the Diff" above.

- **Present the plan and wait for the answer.**
- **Never write a plan and proceed past it in the same turn.**
- **A self-review pass on the developer's own pull request does not wait.** A design-level fix there
  that reaches a shared library's public surface states its plan in the reply for the record, with
  the library's importer count and the reach, and proceeds.
- **A change the file row calls settled is the answer the file row's wait is for, and an explicit
  request to do named work in a named pull request is the answer either row's wait is for.**
- **State the plan for the record, and start the work in the same turn.**
  - **Work added to a pull request already under review is priced first**, per Economy in
    `docs/wiki/practices/workflow/agent-behavior.md`.
- **Where writing that plan surfaces a decision the request left open, the decision is put to the
  developer before the first edit.**

```text
Disallowed: the plan names only the work it will do, so the shared base class arrives as a diff
and the developer declines it after it exists.
  "I'll refactor the capture error handling and clean up the callers."

Correct: the plan names the generalization it is not making, so one word settles it before the
code exists.
  "Files: services/api/src/capture/capture.service.ts, capture.controller.ts, capture.errors.ts.
   API: adds `CaptureUploadError`; `uploadSegment` throws it, nothing else does.
   Out of scope: a shared `LarderError` base the other domains would inherit, and the duplicated
   retry block in transcode.service.ts. Both look needed; the request named neither.
   Baseline: origin/feat/capture-retry, the pull request's base."
```
