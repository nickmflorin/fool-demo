---
name: refactoring-at-scale
description:
  Carry one code refactor across many files through the sweep engine's code kind, with a plan
  approved before any edit, one codemod run alone first, Sonnet area agents refused prose under the
  code profile of bulk mode, the doc-debt ledger filling for the sweep after, and the circle-back
  run once over the finished tree. Use when the developer asks to refactor, rename, migrate or
  rewrite a pattern across a package, a directory or the repository, to apply one mechanical change
  to many call sites, or invokes /refactoring-at-scale. A change confined to a handful of files is
  an ordinary edit, and a sweep of comments, JSDoc or prose is refining-documentation's.
argument-hint: '--scope <paths…> | --branch <base> | --all  [--split <n>] [--codemod <script>]'
---

# Refactoring at Scale

A refactor across many files has two phases that pull against each other: the edits want to land
fast, with no gate reading rules for every file, and the result wants to be checked once, hard,
against the tree as it was. This skill runs the first phase under the `code` profile of bulk mode,
with one codemod and one Sonnet agent per area, and the second as a circle-back over the whole tree,
so neither phase pays for the other.

## Step 1: Plan, and Have the Plan Reviewed

Before any edit, state the plan the change-scope rule asks for: the files the change touches, the
public API or naming it introduces or renames, what is out of scope, and the baseline it is measured
against. Where the change crosses five files or a shared library with six or more importers, put the
approach to an independent reviewer (the advisor tool where the session has one, otherwise a
read-only subagent) with the constraints and what cannot be verified, and act on what returns. The
plan is presented and waits for the answer; an explicit request to do named work in a named pull
request is that answer.

Settle in the plan which parts a codemod makes (one script, written under the job directory, run
once, never committed) and which parts need judgment (an area agent).

## Step 2: Resolve the Scope, Record the Base, Run the Codemod

```bash
yarn workspace @tooling/agents refactor:sweep --scope services/api --split 3 \
  --codemod "$CLAUDE_JOB_DIR/tmp/rename-session-id.mjs" --out "$CLAUDE_JOB_DIR/tmp/refactor"
```

- The entry records `HEAD` as the last verified commit in `<out>/run.json` before anything changes,
  so the circle-back's behavior diff has a fixed point however many commits the run makes.
- Where `--codemod` is given, the script runs once, alone, with the checkout root as its argument,
  before any agent starts, and the entry records `git diff --stat` in `<out>/codemod.diffstat`. Read
  that stat and what the script reported left alone or unresolved before dispatching anything.
- The scope is cut into areas and each area into shards of files (eight by default), with spec files
  apart from source, and each area gets a `brief.json` carrying `profile: 'code'`, the base commit
  and the ledger path.

## Step 3: Turn Bulk Mode On, Dispatch the Areas, Turn It Off

Run `yarn workspace @tooling/agents bulk-edit code` before the first shard and `bulk-edit off` after
the last. Under the `code` profile the write gate holds no write on a rule and the per-write check
runner is skipped, while the gate still refuses prose under `PROSE DEFERRED` and the doc-debt ledger
write still runs, so every declaration an agent adds or makes stale is recorded for the sweep after.

- Each shard goes to one `planned-code-writer` agent on Sonnet at medium, briefed from the plan with
  its files and the settled design, told that it writes no comment and no JSDoc block and reports
  each declaration's why, and told that bulk edit mode is on. Opus at medium only where an area
  needs a design judgment the plan left open.
- A new member on a shared model, a new error type or any construct the areas depend on is written
  by one agent, and committed, before the areas that use it start.
- Agents on disjoint shards run at once; two agents never hold one file.
- A file a hook or CI runs before an install (the hook dispatcher, a settings command, a seed) is
  left alone unless the plan names it, because a broken one blocks every later tool call.
- A `@param` tag on a retyped parameter is left for the prose sweep, which reads it against the new
  signature.

## Step 4: The Circle-Back, Once

When the last area's agent has reported, run the verification in this order, once:

1. **The behavior diff**: for every site a check or a user reads (a route's rendered output, a
   script's printed output, a fixture a spec compares against), compare the tree against the base
   commit the run recorded, and name every site whose output changed; an unexplained change is a
   defect to fix before anything else runs.
2. **Typecheck** each affected workspace first, since a refactor breaks types before it breaks
   behavior.
3. **The specs brought to the new signatures**: one `test-writer` per affected workspace, briefed
   with the renames and the new shapes; it writes only specs and runs nothing.
4. **The doc-debt sweep**: `ai-sweeping-doc-debt` hands the ledger's declarations to the
   `prose-writer` with the whys the area agents reported, and the ledger is empty before the commit.
5. **Lint, the suites and the validators**, once, through `local-verifying`, scoped to the
   workspaces the run changed and the related runs of their dependents.

Fix everything the circle-back reports, then run only what the fixes invalidated, once more at most.

## Step 5: Commit Once the Ledger Is Empty and Every Check Passes

One commit per area where the run used `--split`, else one commit, each made only once the ledger
holds nothing on the files it carries and the circle-back has passed. The commit body names the
codemod's intent (the script itself is never committed), the areas, and every site the behavior diff
named with why its change is intended. The report states the profile the run used, the base commit,
what the codemod touched, what each area agent reported, and what the circle-back found.
