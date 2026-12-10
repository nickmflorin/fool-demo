# Running the Focus Areas as Lens Reviewers

The lenses mode of the review's resolved checks decides how each `pr-reviewer` runs the focus areas
its pull request's diff selected, where the lenses are on:

- **`inline`**, the committed value: the `pr-reviewer` builds each area's table itself, table first,
  and no lens reviewer launches.
- **`agents`**: each area runs through a `pr-lens-reviewer` subagent of its own, all launched in a
  single message so they run concurrently. The rest of this page describes that mode.

Where the lenses are off, the skill writes no focus chunks, so no area runs.

The agent is defined in `.claude/agents/pr-lens-reviewer.md`, which holds its standing instructions:
read the lens and the rules it cites before the diff, read every file at the pull request's head
commit, build the lens's table with every row filled, and return the table, the findings, the
proposal candidates and what it could not rule on. Its tools are `Read`, `Bash` and `WebFetch`, and
a hook its agent file declares refuses every shell command outside a list of reads and every fetch
outside the documentation the corpus names, so a write to a file or to GitHub, and a request that
carries the diff off to another host, are refused rather than forbidden in words. The hook is
`tooling/agents/src/subagents/hooks/review-agent-read-only/hook.mts`.

The `pr-reviewer` still holds its corpus and still reviews: correctness, conventions, the doc block
sweep and everything else its STEP 3 names stay with it. What moves out is only the per-area sweep,
because a table filled by a context holding one lens is filled row by row, and the same table filled
by a context holding the whole corpus is filled where the code matched something loud.

## Pin the Head Before Launching

One review reads one head, and the skill's main context pins it in Step 1a, before any agent
launches. That one commit is the head the whole round reads: the `pr-reviewer`'s diff, every lens
reviewer's range, every refuter's file, the built-in `/code-review`'s range, the `commitID` the
review is posted with, and every permalink in the body. A lens reviewer reads the diff from the
checkout, never from GitHub, so the main context fetches that commit and confirms it is the one the
pull request reports:

```bash
git fetch origin +pull/<n>/head:refs/review/<n> <base>
git rev-parse refs/review/<n>
```

The head is fetched into a ref named for the pull request, because every fetch in a checkout writes
the one `FETCH_HEAD`, and a second fetch for another pull request landing between the fetch and the
`rev-parse` would hand back that pull request's head.

Where `refs/review/<n>` is not the `head.sha` of Step 0's `get` call, the author pushed in between,
and the pin is taken again at the new head. A `pr-reviewer` that finds the pull request's head moved
after the pin goes on reviewing the pinned head and names the live head in its report, because a
pass over one commit and a lens table over another describe neither, and comments merged from both
land on the wrong lines. Every reader of the round reads the pinned head, the round never starts
again from Step 1a, and the session carries the finished review to the live head before the
presentation, per _Reconcile a Moved Head Before the Presentation_ in Step 4 of `SKILL.md`.

The range depends on the round:

| The round                                                                  | The range                                                                                          |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A first round                                                              | `<base_sha>...<head_sha>`                                                                          |
| A re-review round whose Step 1d compare returned `ahead` or `identical`    | `<last_reviewed_sha>...<head_sha>`                                                                 |
| A rewritten history where no file's patch changed, which is a rebase alone | None: a rebase alone starts no review round                                                        |
| A rewritten history where some file's patch changed                        | `<base_sha>...<head_sha> -- <each file the interdiff names>`, which the round reviews as its delta |

## What a Lens Reviewer Is Told

The agent file carries how to run a lens, so the prompt carries only what differs per launch. Name
the lens by path: a summary of it transmits the delegator's reading of it.

```text
Lens: <the lens's path under .rule-library/review-focus/>
Rules check: <on | off, as the review's resolved checks set it>
Checkout: <the absolute path of the checkout this session runs in>
Head: <head_sha>
Range: <base_sha>...<head_sha>

Files the pull request changes:

<the changed-file list, pasted whole>
```

The rules check decides what the agent reads before the diff. With the rules check on, it reads
every rule the lens is grounded in. With it off, it reads the lens, the lens's `sources` and
`code-review.md` alone, since the grounding rules are the convention corpus the review left out, and
it raises only what fails at run time, plus the carve-outs `code-review.md` gives a lens reviewer.

```text
Disallowed: the lens is summarized and the range is left for the agent to find.
  "Check the TypeScript in pull request 2412 for loose types."

Correct: the lens by path, the rules check, the head and range by commit, and the file list whole.
  "Lens: .rule-library/review-focus/typescript.md
   Rules check: off
   Checkout: /home/dev/larder
   Head: 9d0e7c3
   Range: 4f2c1ab...9d0e7c3

   Files the pull request changes:

   services/api/src/roster/roster.service.ts
   services/api/tests/roster/roster.service.test.ts"
```

## Merging What Comes Back

The `pr-reviewer` merges what its lens reviewers return before it reports:

- **Vet each finding.** A lens reviewer researched one subject. Read each finding against the rule
  it cites and against the code.
  - One that fails is kept and marked with a `Leave out:` line naming what vetting found, never
    removed.
  - A design the pull request body or the linked issue records as chosen fails no finding: the
    finding is judged on its merits, names the record, and says why the record does not answer it.
- **Dedupe across lenses and against the reviewer's own pass.** Two lenses reach the same line from
  two subjects often enough, such as a derived value raised by component design and by derived
  state. One finding is reported, carrying every point and every source of both.
- **Refute the correctness findings, when refutation is asked for.** A lens reviewer runs no
  refutation pass, so each correctness finding it returns goes through the `pr-reviewer`'s STEP 4
  with its own, per [refuters.md](refuters.md).
- **Carry the kept drafts.** Each lens reviewer ends its report with a `## Drafts` block whose
  `lenses` list holds a typed draft of each of its findings. The `pr-reviewer` carries the draft of
  every finding it kept into its own block, so that block agrees with its `## Findings`.
- **Merge the proposal candidates.** Each lens reviewer's `## Proposal candidates` joins the
  `pr-reviewer`'s own in one list in its report, a rethink two lenses both reached folded into one.
  A candidate is never turned into a finding.
- **Keep every table.** The report returns them, Step 4 of the skill shows them, and a lens whose
  table is missing is recorded `❌ not run` in the body's closing table.
- **Name a reviewer that failed.** A lens reviewer that errors or returns nothing is re-run once,
  and the `pr-reviewer` runs the lens itself where the re-run fails too. A lens never falls out of
  the set silently.
