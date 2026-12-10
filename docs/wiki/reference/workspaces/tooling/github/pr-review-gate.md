# PR Review Gate

This page describes the automated pull request review gate that `@tooling/github` implements: the
`review-gate` module under `src/pull-requests/review-gate/`, and the two commands that run it,
`review-gate:prepare` and `review-gate:finish`. The gate reviews each head of a non-draft pull
request once, with a model that only reads, and code decides everything the model does not.

## How the Gate Runs

The workflow `.github/workflows/pr-review-gate.yml` runs `prepare`, a read-only model step, then
`finish`, in that order. The `PR_GATE_MODE` repository variable gates it, with the values `off`,
`dispatch` and `on`. The workflow and its settings files own the step-level detail, and this page
covers only what the two commands do.

The steps hand work to each other through files in the directory `PR_GATE_DIR` names (the current
directory where it is unset). `prepare` writes `plan.json` and, where a model review is needed,
`prompt.md`. The model step reads the prompt, and the step after it writes the model's structured
output to `model-output.json`. `finish` reads the plan and the model output and posts the review.

## The Review Gate Module

The `review-gate` module holds what both commands share: a findings contract, and the pieces that
turn feedback items into a posted review. Beside the plan schema the two commands hand each other
and the reads and writes against GitHub, it holds four parts the commands' behavior turns on:

1. **Feedback items and outcome**: the findings contract the model's output follows, the rating of
   its drafts, and the outcome derived from them
2. **Secret scan**: the check that keeps a credential out of a posted review
3. **Marker**: the hidden comment that records a reviewed head
4. **Review body**: the rendering of feedback items into a body and inline comments

`Outcome`, `ReviewMarker`, `SecretScan`, `UnifiedDiff` (the parser behind the diff lines a review
may comment on), `GateFindings`, `GateReview`, `GateSource` and `BotLogin` are models and constants
in `@tooling/monorepo`, under `src/model/github/`, because they read no GitHub data. The feedback
model they build on lives beside them, under `src/model/github/reviews/feedback/`. Only `GateGithub`
stays in this module, because it runs the `gh` command, and `@tooling/monorepo` cannot import
`@tooling/github`. The wire-format schemas, the plan and the constants stay here too.

### Feedback Items and Outcome

The gate reuses the feedback model in `@tooling/monorepo`'s `src/model/github/reviews/feedback/`, so
its items, severity ladder and review event are the ones the rest of the pull request workflow uses.
The model emits drafts only, each with a one-line `summary` beside its body and, on a finding or a
question, a `failingInput` flag naming whether it cites a concrete input on which the code fails.
Code attributes each item to the gate's bot identity as its one source, rates its severity and
decides the outcome, so a model can never state a severity, its sources or an outcome. The schema
the model step is told to follow is generated from the draft schema with `zod-to-json-schema`,
because the feedback model is written against zod 3.

Every head the gate handles ends in one of three outcomes:

| Outcome      | Meaning                                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `changes`    | The feedback model's review event is to request changes, or the branch has a merge conflict                                                    |
| `clean`      | Any other event (the gate never approves, so it never records an approval), or a change with nothing that needs a review                       |
| `unreviewed` | The gate did not review the change: the reviewable diff was over `MaxDiffChars`, or only left-out files remained and one of them needed review |

### Secret Scan

`SecretScan.detects` reports text that holds a token with a known prefix (GitHub installation and
personal-access tokens, Anthropic API keys), a JSON Web Token, or any of the exact values the scan
was built with. `finish` passes the value of every environment variable whose name contains
`ANTHROPIC`, `TOKEN` or `KEY`. The name match is a heuristic, so a credential held under another
name is found only by its shape.

### Marker

Every posted review body ends with a hidden comment naming the head SHA and the outcome.
`ReviewMarker.lastIn` reads the last valid marker in a body, and both commands use it to tell
whether a head already has a review.

### Review Body

`GateReview` builds an inline comment for each item whose line is inside the diff, and lists every
other item in the body beside the summary and the marker. GitHub rejects a whole review when one
inline comment targets a line outside the diff, so such an item is listed in the body and never
dropped.

## Prepare

`review-gate:prepare` decides what a head needs and writes the plan. It reads `GITHUB_REPOSITORY`
and `PR_NUMBER`, the token from `GH_TOKEN` or `GITHUB_TOKEN`, and `PR_GATE_DIR`, and appends
`kind=<plan kind>` to the file `GITHUB_OUTPUT` names so the workflow can branch on it.

### Plans That Skip

`prepare` writes a `skip` plan, with a reason and no prompt, where the review cannot or need not
happen:

- **A draft pull request**
- **A pull request from a fork**
- **A head the bot already reviewed**: the bot's newest review that is not dismissed carries a
  marker for the current head
- **A failed read**, or an unset repository or pull request number: the error is logged and the
  reason is its message
- **A pull request that lists no changed file**: the error is logged and the reason says so
- **A failed classification of the changed files**: a review config that fails to load is one such
  failure, and the error is logged with its message as the reason

### Outcomes Decided Without the Model

`prepare` classifies each changed file as reviewable or as left out of review. A skipped test and a
formatting-only change are two of the reasons for leaving a file out. `prepare` writes a `final`
plan, with the findings and the outcome already set, where the result needs no model, and the first
case in the following table that holds decides the plan:

| Case                                                                          | Outcome      | Findings                            |
| ----------------------------------------------------------------------------- | ------------ | ----------------------------------- |
| A merge conflict, GitHub's `dirty` state                                      | `changes`    | One blocking item, outside the diff |
| A diff of the reviewable files longer than `MaxDiffChars`                     | `unreviewed` | None                                |
| No reviewable file, and a left-out file is a skipped test or formatting-only  | `unreviewed` | None                                |
| No reviewable file, and no left-out file is a skipped test or formatting-only | `clean`      | None                                |

A skipped test is a test file that no check of the review reads, and a formatting-only file is one
whose change differs in formatting alone. The `clean` case covers a change whose files are all
generated, lockfiles, pure renames, deleted files whose deletion is not reviewed or otherwise
unreviewable, such as a Dependabot change to `yarn.lock` alone.

### Plans That Review

Otherwise `prepare` writes a `review` plan naming the head and the rules the review reads, and
writes `prompt.md` from the diff cut to the reviewable files, a summary of what that cut leaves out,
the linked issue, the pull request and those rules. The rules are the union of what
`@tooling/monorepo`'s `reviewRulesFor`, the selection behind `yarn rules:bundle`, picks for the main
reader and the test reviewer over the classified paths. For each reader, those are the always-on
rules it takes and the rules matching one of its paths, among the rules Claude reviews, and no lens.

## Finish

`review-gate:finish` turns the plan into a posted review. It reads the plan, and for a `review` plan
the model output, then rates the drafts and derives the outcome from the rated items. A `final` plan
carries its own items and outcome. It appends its result to the file `GITHUB_STEP_SUMMARY` names,
followed by the rendered body where no review posts, and always exits successfully. A draft that
types its authority as a preference while setting a failing input is left out of the review, and the
summary lists it with the reason it was refused.

### When Finish Refuses to Post

`finish` posts nothing, and records the reason, where any of these holds:

- **The plan is missing or invalid**, or is a `skip` plan
- **The model output is missing, is not JSON or does not match the findings contract**
- **The review holds a credential**: an item's body or path, the summary, or the text of a refused
  draft matches the secret scan
- **A read fails**, or the repository or pull request number is unset
- **The pull request is a draft**
- **The head moved**: the pull request's head differs from the plan's head
- **The head was already reviewed**: the bot's newest review that is not dismissed carries a marker
  for the head

### The Review Event

Only a `changes` outcome posts a review: `REQUEST_CHANGES` on a pull request the bot did not author,
and `COMMENT` on one it did, because GitHub rejects a request for changes from the author of the
pull request. A `clean` or `unreviewed` outcome posts no review, so the gate never approves, and the
rendered body goes to the step summary instead.

### Dismissal

After a run whose outcome is not `changes`, `finish` dismisses each earlier review by the bot that
still requests changes, with a message naming the head that superseded it. A failed dismissal is
logged and does not fail the run.

### Dry Run

`finish` posts only where `PR_GATE_DRY_RUN` is exactly `false`. Any other value, or none, makes it
write the outcome and the rendered body to the step summary instead of posting, and dismiss no
review.
