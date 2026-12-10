# The Ceilings on a Review's Size

This page sets what the ceilings on a review's size hold and what the session does when one is
reached: the bundler refuses a plan or a diff, or a launch fails on the cap on running subagents.
The skill opens it from Step 1a's _A Review Has a Ceiling on Its Size_ when either happens.

## What the Ceilings Hold

A review launches at most six readers for one pull request, the lead, the slices and the test
reviewer's readers together, and reviews at most 450 KB of `diff.patch`. The bundler holds both
ceilings, as `maxReaders` and `maxDiffBytes` in `ReviewCorpusBudgets`: its rules call refuses a plan
past either one, and its `--focus` call refuses a diff past the size ceiling, so a review with the
rules check off, which writes no rule chunk, is held to the diff ceiling too. The rules call holds
the diff lower still, to the room the lead's budget leaves beside `workflow/code-review` and the
focus chunks, because the lead reads all three whole. A refused call exits with an error that names
the count or the size, and writes no chunk file. What the ceilings mean for the review:

- **A refusal of the reader count proposes a cut where it can.** It names a size only where a cut
  order was given: it then names the diff left after cutting the lowest-risk paths in that order
  until the plan fits. Where the rules call is given a classification and a diff and no cut order,
  its refusal proposes a cut.
- **The reader count is the readers the rules plan lists, and the test reviewer's readers where it
  launches.** The test reviewer's rules corpus takes up to two readers, `tests` and `tests-slice-1`,
  and the main `yarn rules:bundle --classification` call plans within the four left where the
  classification gives the test reviewer files, so the bundler enforces the ceiling of six with the
  test reviewer counted, and the session counts nothing itself.
  - **No step multiplies the count**: one `pr-reviewer` reads the lead's chunks, and one
    `pr-rule-reviewer` reads each slice.
  - **What each reader reviews**: the lead reviews every file in `files.txt`, and a slice reviews
    the files its rules govern, which the plan lists as its `paths`. The test reviewer reviews the
    files in `rules-test-files.txt` and `lenses-test-files.txt`.
  - **A slice costs its rules plus the diff of the files it reads**, so a large pull request needs
    fewer readers than the whole diff would.
- **The lead's rule allowance runs out below the diff limit.** The bundler takes the focus chunks'
  bytes and the diff's bytes together out of the lead's budget, so a split corpus leaves the lead no
  grounded rule once the two sum past that budget, which a diff well under 450 KB can reach.
- **A refused diff names the size to cut to.** Its route gives that size as `--fit-bytes`.

## The Cap on Running Subagents

The session's running subagents are capped too:

- **`.claude/settings.json` sets `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` to eight**, and Claude Code
  fails a launch past it with an error that says not to retry, counting every running subagent, the
  lens reviewers and the agents of the built-in `/code-review` included. Where a launch fails on the
  cap, wait for a running agent's notification and launch the reader then, never retry at once and
  never raise the cap for one review.
- **A session that reviews several pull requests under an in-session plan holds its readers to the
  lower `parallel.maxSubagents` of the `review` key of `pr-workflow.config.mts`**, which leaves room
  under Claude Code's cap for the agents that are not readers, per
  [parallel-reviews.md](parallel-reviews.md).

## Fitting a Plan the Bundler Refuses

A plan the bundler refuses is fitted by the session, which never asks which paths to review and
never ends the turn on the refusal. It takes these steps in order, and stops at the first one after
which the bundler writes the chunks:

1. Where the rules plan lists too many readers, the classification gives the test reviewer files and
   the request named no `--tests`, it runs `classify-review-files` again with
   `--tests rules:none,lenses:none` and the same other flags, so the scope Step 0 resolved for
   correctness holds. The test reviewer then launches no reader, so the main plan has all six.
2. It runs `classify-review-files` again with `--propose-cut <file>` and the same other flags. The
   command cuts the lowest-risk paths first, a call site a rename changed by one line, then a
   documentation page, then a test helper, and the files that hold the change's design last.
   - **The proposal fits the main reader's rules plan.** It cuts until the plan lists no more
     readers than the ceiling admits and the diff fits the lead's room, so the session writes no cut
     file by hand.
   - **The same run applies the proposal**: the files in `--out` and the pass it records list what
     remains after the cut, so the session passes no `--cut-file` for its own proposal.
   - **A refused diff's route passes `--fit-bytes`**, the size the refusal named, which lowers the
     aim to it.
   - **`--include`, `--exclude` and `--preset` size the proposal against the rules the review
     loads**, so they are passed as the bundler is given them.
3. It reads the extra line `cut proposal: no cut fits the reader ceiling` as the sign that cutting
   every path still leaves the rules past the ceiling, so no cut order fits the plan.

What the fitting leaves behind:

- **Each cut path lands in `left-out.txt` with the reason `cut to fit the size ceiling`**, the lists
  and diffs are written for what remains, and the review runs on them as one invocation.
- **Step 4's opening line names each path left unreviewed and each test scope the session
  narrowed**, with the refusal that caused it.
- **A review is never divided into groups of files that run at once and each launch their own
  readers.** That form loaded every chunk once per group, and sized one review at twenty-eight
  readers. The paths a cut leaves out are reviewed in sequential passes by the same reader
  arrangement, as the next section sets out.

## Reviewing a Change Too Large for One Review in Passes

A change that one review cannot hold is reviewed in further passes, each a full run of the same
readers over the paths the pass before it cut. The passes run one after another, never at once, and
the session joins their results into one review. The record of the passes is a file the session
names with `--pass-file`:

```bash
yarn workspace @tooling/agents classify-review-files --base <base_sha> --head <head_sha> \
  --out <scratchpad>/review-<n> --propose-cut <file> \
  --pass-file <scratchpad>/review-<n>/review-passes.json
```

- **Pass the same `--head` SHA every time**, spelled as the SHA and never as `HEAD`, because a
  symbolic name defeats the stale-record check. A record made at another head is refused.
- **A missing record is a first pass.** Each pass records the paths it covered and the paths it cut,
  and a later pass classifies only the paths the last pass cut.
- **At most three passes run**, the passes budget. A record at the cap, or one with nothing cut,
  starts no pass. A run whose proposal finds no cut that fits records no pass, so the budget is not
  spent on a pass that covers nothing.
- **Every pass's readers finish before one compose and one posted review.** The session joins the
  rules files and the lenses files of every pass.
- **A path an earlier pass covered lands in `left-out.txt` with the reason
  `reviewed in an earlier pass`**, and it does not count as a skipped review.

A run that starts no pass prints one of two lines:

| The line                                                                            | What it means                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------ |
| `review passes: complete, every reviewable path is covered`                         | No path is left to review                        |
| `review passes: no further pass starts after N passes, and K paths are not covered` | The passes budget ran out with K paths uncovered |

The second line is followed by one `not reviewed: <path>` line for each uncovered path, and the
review body names each of them.
