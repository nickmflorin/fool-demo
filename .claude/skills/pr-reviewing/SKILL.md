---
name: pr-reviewing
description: >-
  Review a pull request in the larder repo, a teammate's or your own. Name PRs, issues, branches or
  just describe them; set inline which checks run, the test files each reads, severity floor,
  refutation, mode and submit action. Each PR is reviewed by a pr-reviewer against the committed
  rule corpus, its correctness findings refuted when --refute asks, and the comments already on it
  audited. A teammate's PR then goes to pr-peer-reviewing, which discusses the findings and posts on
  your word; your own to pr-self-reviewing, which posts them inline, addresses them, pushes and
  replies, verifying per --verify or the check config, unless --no-comment or --no-address stops it.
  Several PRs go to pr-managing. Use when the user asks to review a PR, self-review a PR, look over
  a pull request, check a teammate's changes, or names a PR number in a review context, even without
  the word "review" and whoever opened it. Not for answering a PR's feedback (pr-addressing). For
  work not on a PR yet, use the built-in /code-review.
argument-hint:
  '[targets] [--self | --peer] [--takeover [n]] [--no-comment] [--no-address] [--verify |
  --no-verify] [options]'
---

# Review a Pull Request

This skill is the front half every review shares, and the router to the half that differs. It
resolves the targets and decides each pull request's mode, pins each head, classifies the changed
files, prepares the rule corpus, launches one `pr-reviewer` agent per pull request, a
`pr-rule-reviewer` per slice of a rule corpus too large for one reader and one or two more for the
test files the rules check and the lenses read, checks that each of them read its chunks, merges
what comes back, and audits the comments already left. Then it hands each pull request to its mode's
skill:

```text
/pr-reviewing <targets> [options]
  Steps 0–1d   resolve the targets, the options and each PR's mode; the /reviewing comment;
               detect earlier rounds; in peer mode and a self-review that does not address,
               save and classify the pending notes
  Step 1a      pin each head; resolve the checks and classify the changed files; write the
               corpus chunks to the scratchpad, unread
  Step 1b      the lead pr-reviewer ──▶ pr-lens-reviewer per lens, and with --refute
               pr-finding-refuter per finding; a pr-rule-reviewer per corpus slice and up to
               two for the test files; /code-review per PR, beside them, or the capture
  Steps 2–3.5  explain, check each reader's corpus coverage, merge and vet, type the correctness
               source's output through feedback-triager, and with --refute refute its findings
  Step 3.5a    compose-review merges the rules, lens and correctness sets into one item list
  Step 3.6     audit earlier comments; where the notes are woven, account for every note and settle
               its outcome
  Step 4       present, then hand off with the composed items file
                 ├── peer ──▶ pr-peer-reviewing   discussion, the selectable close, posting
                 └── self ──▶ pr-self-reviewing   post inline, pr-addressing --self, push
```

What belongs to the built-in `/code-review` alone is work not on a pull request at all, where
seconds matter more than exhaustion. On a pull request this skill runs it as well, in Step 3,
because it reads the diff for bugs in a context that holds no rule corpus.

A session that picked up the handoff of a stopped review enters at _Finishing a Stopped Review_ in
[references/stopped-review.md](references/stopped-review.md), never at Step 0, and launches only the
readers the stopped review still owes.

## Ground rules

Every standard a review is held to (what makes a finding, its rung and its authority, how it reads,
how it is posted, what decides the verdict) is
[.rule-library/workflow/code-review.md](../../../.rule-library/workflow/code-review.md), and this
skill and both mode skills name the section each step applies rather than restating it. Three parts
of that subject sit in `.rule-library/workflow/code-review/`: `review-submission.md` (the draft
hold, the named actions, the verdict, a later review under a standing approval and the selectable
close), `re-review-rounds.md` (the comments already left, the delta, another reviewer's finding and
who resolves a thread) and `review-finding-answers.md` (the test an answer to a finding runs, which
`pr-addressing` applies). The main context, which posts, reads a part in full at the step that names
it below, and the `pr-reviewer`, `pr-rule-reviewer` and `pr-lens-reviewer` agents read
`code-review.md` alone. These hold regardless of anything else in the session:

- **Posting follows the rule's _Comment Posture_ and `review-submission.md`'s _A Named Action Is the
  Last Instruction Needed_.** In peer mode nothing is approved, submitted or posted unless the user
  asks for that action by name, or answers the closing questions; an action named that way posts in
  the same turn, except that a named approve that meets a blocking finding or a fix finding is put
  back to the user as a question, per Step 0. In self mode the review posts as a comment by default,
  per the rule's _Reviewing Your Own Pull Request_, unless `--no-comment` holds it.
- **Reviewing fans out; posting never does.** Reading a pull request and forming findings run in
  agents: one `pr-reviewer` per pull request, one `pr-rule-reviewer` beside it for every slice of a
  split rule corpus, and one or two `pr-rule-reviewer` agents as the test reviewer where Step 1a's
  classification gives it test files, never more than Step 1a's ceiling. Everything that touches
  GitHub state happens only in the main context, and every review agent is read-only and held there
  by a hook.
- **Several pull requests are planned by `pr-managing`, and they review at the same time.** Where
  the request resolves to more than one, this skill reviews none of them itself: it hands the set to
  `.claude/skills/pr-managing/SKILL.md` with the action `review` and the flags it was given, and it
  stops.
- **Every review option passes through to each review**, and a `--takeover <n>` reaches pull request
  n alone.
- **`pr-managing` runs every review at once under its review plan**, the pull requests of one stack
  included, since a review pushes nothing. A session runs this skill for several pull requests only
  under an in-session plan `pr-managing` handed it, as
  [references/parallel-reviews.md](references/parallel-reviews.md) sets out.
- **The review plan's shape, queue and passes hold the subagent cap.** Reviews the cap cannot hold
  at once wait in the plan's queue in the order given, and a review whose readers outnumber the cap
  runs in passes and is merged once, after its last pass, as _Several Reviews and a Large One Run
  Under the Review Plan_ in Step 1a sets out.
- **A head or a base that moves under a running review is put to the check, never to judgment.** A
  pull request beneath this one that is pushed, rebased or merged moves its base, and a push or a
  rebase moves its head. [references/base-change.md](references/base-change.md) sets when the check
  runs and what each verdict does, and a review the verdict has finish as pinned reaches the new
  head through _Reconcile a Moved Head Before the Presentation_ in Step 4.
- **Nothing posts through the GitHub MCP write tools.** This skill and both mode skills read through
  `pull_request_read`, but a review, its comments and its submission go through `submit-review`
  ([.claude/skills/pr-submitting-review/SKILL.md](../pr-submitting-review/SKILL.md)), and a
  conversation comment or a reply goes through `pr-feedback`
  ([.claude/skills/pr-feedback/SKILL.md](../pr-feedback/SKILL.md)). Never call
  `pull_request_review_write`, `add_comment_to_pending_review` or `add_issue_comment`, because those
  calls record nothing in the review ledger.
- **Every step runs, each as the agent this skill names.** A review runs these agents:
  - One `pr-reviewer` per pull request, which runs the focus areas as the lenses mode says (inline,
    or through `pr-lens-reviewer` agents) and, only under `--refute`, launches the refuters
    (`pr-finding-refuter`) for its own findings
  - A `pr-rule-reviewer` per slice of a split rule corpus, and one or two as the test reviewer, in
    Step 1b
  - The built-in `/code-review` per pull request, in Step 3, where the correctness check is on,
    unless `--code-review=captured` takes the session's capture in its place
  - A `feedback-triager` over the correctness source's output, in Step 3
  - Only under `--refute`, a refuter for each of its eligible correctness findings, in Step 3.5
  - Only a check that is off, or an empty list from Step 1a's classification, stops one of them, as
    _The Checks a Review Runs_ in Step 0 and _Nothing Reviewable_ in Step 1a set out
  - Reading the diff by hand replaces none of them, no `general-purpose` agent stands in for one,
    and a pass that cannot run is downgraded and named, per
    [references/refuters.md](references/refuters.md)
- **A request about how agents are arranged constrains only the agents this skill launches.** A
  request to run agents flat, not to fork, to run from a pool or to cap how many run at once reaches
  the lead `pr-reviewer`, the slice and test readers, the lens reviewers, the refuters and the
  `feedback-triager`, and nothing else:
  - A review engine the skill does not control always still runs, and forks as it needs: Claude
    Code's built-in `/code-review` and `/security-review`, and any third-party or external review
    skill. There is no other way to run one.
  - Running the review whole, with every part the developer's configuration or this skill defines,
    outranks an instruction about how agents are arranged that is inconsistent with it. The session
    never turns a part off to satisfy such an instruction: it runs the part, and the report says how
    the instruction was applied.
  - A part is turned off only by the review config, a flag, or the developer naming that part.
  - The concurrency cap still bounds launches: where an engine's own agents fill it, this skill's
    launches wait for a notification, as _A Review Has a Ceiling on Its Size_ in Step 1a sets out.
- **An unregistered reviewer agent stops the review before Step 1b.** Claude Code registers agent
  types when a session starts, so where `pr-reviewer` or `pr-rule-reviewer` is not registered,
  because the session began before its file existed, stop before Step 1b and say that a new session
  registers it.
- **The corpus is written once per pull request, and each reader reads only its own chunk files.**
  The chunks each reader reads are:
  - Where the rule corpus fits one reader, the `pr-reviewer` reads every chunk
  - Where it is split, the `pr-reviewer` reads the lead's chunks and each `pr-rule-reviewer` its
    slice's
  - The test reviewer reads the chunks of a corpus of its own, written beside the main one, and
    where that corpus is split, each of its two readers reads its own chunks
  - A summary of the corpus never stands in for the files
- **The main context never reads a chunk.** It writes the chunks to files it never reads, and reads
  only `.rule-library/workflow/code-review/review-findings.md` (the finding shape, the severity
  ladder and its carve-outs) in place of the whole of `code-review.md`, the part of
  `.rule-library/workflow/code-review/` each posting step applies, and the rules a finding cites.
- **What Step 0 resolved holds for the whole review, and for every re-run of a step.** The PR
  numbers, the options, each mode, the intended action, and any model or effort the request names
  carry through unchanged.
- **A step that cannot continue is a defect in this skill, never a reason to stop.** Where a step
  cannot run as written (a moved head, a refused plan, a failed reader, a refused launch), the
  session finishes the review by the nearest route that reconciles what it already has, and Step 4's
  opening line names the route it took. It ends the turn on a question only where a rule names the
  developer's own decision: an event, a finding left out, or a permission.
- **A stop this skill sets elsewhere stays as written.** They are a merge conflict too deep to
  review, the _Nothing Reviewable_ outcome, and a stopped review, which
  [references/stopped-review.md](references/stopped-review.md) sets out.
- **Each agent runs at the model and effort this skill sets.** The `pr-reviewer` and each
  `pr-rule-reviewer` run at the Opus and medium effort their files pin, or at Opus high where the
  request names it, since they form the findings the rest of the review vets, and the built-in
  `/code-review` at the correctness effort Step 1a's classification resolved, per _Run the built-in
  correctness review_ in Step 3. Every other agent runs at the effort its file pins and never above
  medium, unless the request names one.

## Step 0: Read the invocation

Everything after the skill name is free text, resolved rather than parsed: read what the user wrote,
work out which PRs they mean and which options they set, and confirm the resolution before acting on
it. The flags are names for options a sentence can set as well, never a grammar to get wrong. No
agent launches and no step past this one starts until the resolved PR numbers are echoed.

```text
/pr-reviewing
/pr-reviewing 1427 1429
/pr-reviewing PR 1427, the guardrail hooks one
/pr-reviewing 1202                 ← an issue number, not a PR
/pr-reviewing the two capture PRs, skip the nits
/pr-reviewing 1427 correctness only, --refute
/pr-reviewing 3308 --self --no-address
/pr-reviewing please self review 3308, but don't comment
```

### Resolving the target

A number is ambiguous by design: it may be a PR or an issue, and guessing wrong reviews the wrong
thing. Resolve it against the repository rather than assuming:

```text
mcp__github__pull_request_read  method: get  pullNumber: <n>    a PR with that number?
mcp__github__issue_read         method: get  issue_number: <n>  or an issue with it?
```

- **A PR number** → that PR.
- **An issue number** → the PRs that close it. Find them with `mcp__github__search_pull_requests` at
  `query: "<n> in:body"` and confirm the match before reviewing; an issue with no PR is reported as
  such, never silently treated as a PR number.
- **A branch name** → `mcp__github__list_pull_requests` with `head: <branch>`.
- **A description** ("the two capture PRs", "sam-devlin's") → match against the open list by title,
  author or head branch, and **show what you matched before reviewing it**.
- **Both a PR and an issue carry the number** → ask which; do not pick.

Always echo the resolution as a line per target (number, title, author) and only then continue. A
target that resolves to nothing is named as unresolved rather than dropped.

### Resolving the options

Eleven behaviors are adjustable. Everything not set takes the default, and the defaults are the
skill's ordinary behavior. The checks, their test scopes, the lenses mode and refutation take their
defaults from the review config, as _The Checks a Review Runs_ below sets out. How a review is
_written_ is not among them, and is fixed below.

| Option                 | Default                     | Set it by saying                                                                          | What it changes                                                                                                                                                                                              |
| ---------------------- | --------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Mode**               | by authorship, per Step 1c  | `--self`, `--peer`, `--takeover <n>`, "self review", "peer review", "I took 1427 over"    | Which skill takes the pull request in Step 4. Self mode on another author's pull request needs the takeover named for that pull request, per Step 1c                                                         |
| **Severity floor**     | none (everything)           | "skip nits", "fix and up"                                                                 | Findings below the floor join the leave-out list, and Step 4 leaves out only those the developer confirms. The rest post                                                                                     |
| **Checks**             | the review config's grid    | "correctness only", "no rules", "no lenses", `--lenses=off`                               | Which of the rules check, the lenses and the correctness check run, per _The Checks a Review Runs_ below. A check that is off reads nothing                                                                  |
| **Test scope**         | the review config's grid    | "skip the tests", "all the tests", "no test files for the rules check"                    | Which changed test files each check reads: `none`, `triggered` or `all`, per _The Checks a Review Runs_ below                                                                                                |
| **Lenses mode**        | the review config's grid    | `--lenses=agents`, "lens agents", `--lenses=inline`                                       | How the focus areas run: `inline` in the `pr-reviewer`, `agents` one `pr-lens-reviewer` each                                                                                                                 |
| **Correctness source** | the built-in `/code-review` | `--code-review=captured`, "use the review I just ran"                                     | What fills the correctness part: the built-in review at the classification's correctness effort, or with `captured` the review skill the session already ran on the pull request, whose capture Step 3 reads |
| **Refutation**         | the review config's grid    | `--refute`, "refute", "refute f2 f5"                                                      | Refutes every eligible finding, or after Step 4 the ids a `refute` reply names. Otherwise correctness findings are **labeled unrefuted**                                                                     |
| **Intended action**    | none (ask at the end)       | "approve it", "request changes", "post it"                                                | Peer mode: names the event the review submits with, and authorizes the drafts that carry it                                                                                                                  |
| **Comment**            | on, in self mode            | `--no-comment`, "don't comment"                                                           | Self mode presents a fix list instead of posting                                                                                                                                                             |
| **Address**            | on, in self mode            | `--no-address`, "don't fix", "just review"                                                | Self mode stops after posting, without running `pr-addressing --self`                                                                                                                                        |
| **Verify**             | the check config's setting  | `--verify`, "verify", "make it green"; `--no-verify`, "don't verify", "skip verification" | Self mode's `pr-addressing --self` runs `local-verifying` before its push, or skips it on `--no-verify`. The setting is `run` unless the machine's check config says otherwise                               |

Three rules hold over all of them:

- **A formed finding posts unless the developer confirms leaving it out.** A severity floor proposes
  leaving findings out and never removes one, as _Ask Before Leaving a Finding Out_ in Step 4 sets
  out. Silent suppression would make a filtered review look like a clean one.
- **Skipping is visible in the output.** A review states its resolved checks in its opening line, so
  a check that was off is named there, and a review that ran no refuter labels its correctness
  findings unrefuted.
- **A stated action authorizes the event and the drafts that carry it.** See below.

Echo the resolved options alongside the resolved targets, then proceed. When the free text sets
nothing, say "defaults" rather than listing unchanged rows.

#### The Checks a Review Runs

A review runs three checks, and together they form a grid: each check is on or off for the review,
and each has its own test scope. A check that is off reads nothing, its code files included. The
checks are these:

1. **The rules check**: the rule corpus, read by the lead, the slices and the test reviewer
2. **The lenses**: the focus areas, run by the `pr-reviewer` or by one `pr-lens-reviewer` each
3. **The correctness check**: the correctness source of Step 3 and the `pr-reviewer`'s own
   correctness reading

A check's test scope decides which changed test files it reads:

| Test scope  | The test files the check reads                                                |
| ----------- | ----------------------------------------------------------------------------- |
| `none`      | None                                                                          |
| `triggered` | The changed test files a trigger committed in `pr-workflow.config.mts` picked |
| `all`       | Every changed test file                                                       |

Two settings sit beside the grid. The lenses mode is `inline`, where the `pr-reviewer` works through
each focus area itself, or `agents`, where one `pr-lens-reviewer` runs each focus area. Refutation
is on or off.

##### Where Each Setting Comes From

The `review` key of `pr-workflow.config.mts` declares the grid and refutation. Its committed values
run the rules check and the lenses on the triggered test files, the lenses inline, and the
correctness check on every test file, with refutation off.

A machine's `pr-workflow.config.local.mts` may set any of those cells under `review`, and these
limits hold in both files:

- **`run` is `true` or `'ask'`, never `false`.** No config turns a check off, so leaving a check out
  is a choice made for one review.
- **`tests`, `mode` and `refutation` may be `'ask'` as well**, which leaves the cell to be chosen
  for each review, as _Classify the Changed Files_ in Step 1a sets out.
- **Each cell is resolved on its own**: what the request says, then the local config, then the
  committed config.
- **The severity floor is not part of the grid.** It has no config key and no `'ask'`.

```typescript
// Correct: the local config leaves whether the rules check runs to each review.
// pr-workflow.config.local.mts
export default {
  review: { checks: { rules: { run: 'ask' } } },
};

// Disallowed: a config never turns a check off.
// pr-workflow.config.local.mts
export default {
  review: { checks: { rules: { run: false } } },
};
```

##### What the Request's Words Set

The request's words settle a cell for this review, and each maps to the flags Step 1a passes to
`classify-review-files`:

| The request says                                    | What it sets                       | Flags for `classify-review-files`    |
| --------------------------------------------------- | ---------------------------------- | ------------------------------------ |
| "correctness only", "bugs only", "quick pass"       | The rules check and the lenses off | `--checks correctness`               |
| "no rules", "skip the conventions"                  | The rules check off                | `--checks lenses,correctness`        |
| "no lenses", `--lenses=off`                         | The lenses off                     | `--checks rules,correctness`         |
| "skip the tests", "no tests"                        | Every check's test scope `none`    | `--tests none`                       |
| "all the tests", "review every test file"           | Every check's test scope `all`     | `--tests all`                        |
| A phrase naming one check and its test files        | That check's test scope alone      | `--tests <check>:<scope>`            |
| `--lenses=agents`, "lens agents", `--lenses=inline` | The lenses mode                    | `--lenses agents`, `--lenses inline` |
| `--refute`, "refute"                                | Refutation on                      | `--refutation on`                    |

- **`--checks` names every check that runs**, with the others off, so a request that turns off one
  check names the other two.
- **"Correctness only" is the correctness check alone**, and the lenses do not run under it.
- **`--tests` takes comma-separated pairs for several checks**, such as
  `--tests rules:none,correctness:all`.
- **A `refute` reply after the presentation is unchanged**, and runs as _Refuting findings after the
  presentation_ in Step 4 sets out.

### How a review is written and published

How a review is written is fixed rather than an option, and two rules hold all of it:

- _How a Review Reads_ for the voice, the length ceilings and showing the code, in
  `.rule-library/workflow/code-review/review-findings.md`
- _What No Review Compresses Away_ for what survives however short the review runs, in
  `review-findings.md`
- _Every Finding and Proposal Carries Its Badge_ for the closed badge vocabulary, in
  `review-findings.md`
- _The Body Reports Findings, Not Process_ and _A Finding Posts on Its Line, Its File or the Review
  Body_ for where each finding posts, the review body, its index and the closing considered table,
  in `.rule-library/workflow/code-review.md`

### The intended action: named means posted

Read `.rule-library/workflow/code-review/review-submission.md` in full before this step runs. Naming
an action ("approve it", "request changes", "just comment", "post it") is the instruction
`review-submission.md`'s _A Named Action Is the Last Instruction Needed_ describes, and it is the
last one needed: present the findings, write the drafts, post them, submit with that event, and
report what landed, in one turn. Choose the comment set as that section says, unless the user named
a severity.

Four checks still run, and only four:

- **A draft PR holds the submission.** Read `draft` from the `get` call that resolved the target.
  While it is `true`, the comments go into a pending review and nothing is submitted, whatever
  action was named, per `review-submission.md`'s _A Draft Pull Request Gets No Submitted Review_.
  Say so while echoing the resolution, and name the event the review will carry once the PR is
  marked ready for review. The one exception is in `review-submission.md` and in `code-review.md`'s
  _Reviewing Your Own Pull Request_: on a draft the user authored, a `comment` submits, because the
  author is the one the hold would be protecting, and self mode's comment review on the user's own
  draft is that case. A draft taken over from another author is not.
- **A named approve over open findings is put back as a question.** When the intended action is
  `approve` and the review produced a blocking finding or a fix finding that counts toward the
  verdict, nothing is submitted: the user is asked, with the findings named, whether to approve
  anyway, request changes instead, or post nothing, per `review-submission.md`'s _A Named Approve
  Over Open Findings Is Put Back as a Question_. A stronger named verdict is honored as named.
- **An action stated for several PRs is decided per PR**, never carried from one to the next.
- **`approve` and `request-changes` do not exist on the user's own PR**, which GitHub refuses with
  a 422. Say so while echoing the resolution, before the review runs, and offer `comment` in its
  place.

Without a stated action nothing is inferred in its place: in peer mode, `pr-peer-reviewing` presents
the findings and closes with the selectable ask, and the event that comes back carries the same
authority as one named up front.

## Step 1: Pick the PRs

Skip this step entirely when Step 0 resolved targets: they are the selection.

Otherwise list every open PR, newest activity first, the user's own included:

```text
mcp__github__list_pull_requests
  state:  open
  sort:   updated
  fields: [number, title, user, updated_at, draft, head]
```

Show the full list as a table (number, author, title, last updated), marking the user's own rows as
theirs, and put PRs they did not author first: reviewing a teammate's work is the more common
errand, not the only one. Then use AskUserQuestion with **`multiSelect: true`** to select them, with
"Other" covering the rest by number. Checking several is the supported case, not an edge case; label
the question so that reads as offered ("Which PRs should I review? Check as many as you want.
Several review at the same time; your own are listed too.").

Never filter the user's own PRs out of the list. `-author:@me` was the old default and it hid a
supported case behind a search flag. One pull request goes on to Step 1b and gets its own
`pr-reviewer`. Several are handed to `pr-managing`, per the ground rule _Several pull requests are
planned by `pr-managing`, and they review at the same time_.

## Step 1c: Choose each PR's mode

Resolve the viewer once with `mcp__github__get_me` and compare its login against each selected PR's
author. The mode follows:

- **Self**, where the viewer opened the pull request, or where the request names a takeover of
  another author's pull request: `--takeover <n>`, which names pull request n, or words that name
  the pull request and say the viewer took it over ("I took 1427 over"). A number directly after
  `--takeover` is always its argument, so `--takeover 1427 1428` takes over 1427 alone. A
  `--takeover` with no number directly after it covers the single target another author opened;
  where more than one target is another author's, ask which the takeover covers.
- **Peer**, everywhere else, and where `--peer` names it on the viewer's own pull request.

Authorship outranks the words "self review". On a pull request another author opened, `--self` or
"self review" without a named takeover is refused, never honored and never silently converted:

- **Say so while echoing the resolution, before any agent launches**: name the author, say that self
  mode would fix the findings and push to that author's branch, say that the review runs in peer
  mode unless the developer names the takeover, and say that the peer review submits the event its
  findings derive, so on an open pull request it can be an approval.
- **Then review in peer mode**, with every option the request set that peer mode has.
- **A takeover is never inferred**: not from "self review", not from an earlier pull request by the
  same author the developer took over, and not from the developer having pushed to the branch
  before. A takeover names its pull request and is never carried from one pull request to another.

```text
Disallowed: the words "self review" select self mode on another author's pull request.
  "/pr-reviewing self review 1427"   (a teammate opened 1427)   ->   mode: self

Correct: the mismatch is named, and the review runs in peer mode.
  "1427 is a teammate's, so this runs as a peer review: self mode would fix the findings and push to
   their branch. Say `--takeover` if you have taken the pull request over."
```

Both modes get the same corpus, the same agents, the same opt-in refutation and the same audit, Step
3.6 included. What differs is the rule's _Reviewing Your Own Pull Request_, which self mode applies:
`approve` and `request-changes` are unavailable on a pull request the viewer authored, the
preference ceiling lifts, and the review posts as a comment unless `--no-comment` holds it. When
either unavailable action was named for a pull request the user authored, say so **before
reviewing**, offer `comment` instead, and never downgrade it silently.

Say which mode each PR is in when reporting, in the same line that names the resolved options.

### A Session in the Branch's Worktree

A session that sits in a branch's worktree holds nothing by being there, and the review reads the
head from git objects or a detached worktree. Before the `/reviewing` comment and before any agent
launches, test whether the session is in that worktree:

```bash
git rev-parse --show-toplevel
git worktree list --porcelain
```

It is there where an entry of the list, other than the first (the main checkout), names the printed
path on its `worktree` line and holds the pull request's head, either as `refs/heads/<head.ref>` on
its `branch` line or, on a `detached` entry, as the branch a rebase in progress there is rewriting.
That branch is the content of the file `git rev-parse --git-path rebase-merge/head-name` prints, or
`rebase-apply/head-name`, where the file exists. Compare the two paths as real paths, resolving each
with `realpath` where either runs through a symbolic link.

Read _Leaving the Branch's Worktree_ in
[references/checkout-choice.md](references/checkout-choice.md) when the session is there and has
made no commit, push or file edit on that branch. It sets whether the session leaves the worktree
before the review goes on.

### The Review Runs in the Asked Session

The session asked for a review runs it and posts it, whoever owns the pull request, per
`.rule-library/workflow/pr-session-claims.md`: this session forms the findings, and the mode's skill
posts them. The `/reviewing` comment is posted wherever no skip condition below applies. The mode's
skill runs `pr-attention check` before every change it makes other than the review.

### Claim the review with `/reviewing`

Before reading anything, claim each **open** PR in peer mode by commenting `/reviewing` on it.
`.github/workflows/pr-reviewer-labels.yml` watches for that phrase and adds an
`actively reviewing: <login>` chip, which is how anyone looking at the PR list can see the review is
under way rather than pending. Post it through `pr-feedback`'s `comment` command, never through the
GitHub MCP comment tool:

```bash
yarn workspace @tooling/agents pr-feedback comment --pull-request <n> --body /reviewing
```

The body is a command comment, so `pr-feedback` posts it exactly as written, with no agent-reply
marker, and the workflow's claim pattern matches it as it would a comment typed by hand.

#### A Hold on Posting Never Skips the Claim

A request that holds what the review posts ("prepare the review only", "post nothing", "do not
post") holds the review and its comments, and never the claim. The claim is bookkeeping and posts no
review, so it is still due under such a request unless a case in the table below skips it.

```text
Disallowed: the developer held the review's posting, and the session reads that as covering the
claim, so nobody watching the queue sees the review is under way.
  "Prepare the review of 1427 only, post nothing."   ->   no `/reviewing` comment, straight to Step 1d

Correct: the review is held and the claim is still posted, because no skip condition applies.
  "Prepare the review of 1427 only, post nothing."   ->   pr-feedback comment --pull-request 1427 --body /reviewing
```

#### The Four Conditions That Skip the Claim

Four conditions skip the claim, and the first is the one that matters most in practice:

- **The chip is already there.** A re-review round must not comment again: the label is already
  claimed and a second `/reviewing` adds a comment that changes nothing. Read the labels rather than
  remembering: the name is `actively reviewing: <login>`, falling back to `reviewing: <login>` where
  the login would push the name past GitHub's 50-character limit, so match on either.

  ```text
  mcp__github__pull_request_read  method: get  pullNumber: <n>    then read `labels[].name`
  ```

- **The PR is in self mode.** The workflow refuses to label an author on their own PR, and a pull
  request the viewer took over is one they are answering for rather than reviewing.
- **The PR is not `OPEN`.** The workflow's close sweep strips every chip, and it declines a claim on
  a closed or merged PR precisely so a late comment cannot write a chip nothing will ever remove.
- **The viewer is a bot.** The workflow ignores bot actors outright.

#### A Failed or Missing Claim Never Holds the Review

A failed `/reviewing` post is swallowed, never reported as a problem. If the `pr-feedback comment`
command exits non-zero for any reason (permissions, a rate limit, the workflow not existing in this
checkout, or a refusal such as `Already posted` or an unknown outcome), continue to Step 1d at once
and say nothing about it. The claim is bookkeeping for humans watching the queue; it has no bearing
on what the review finds, so no trouble with it stops, delays or shortens a review.

A claim that failed or was missed is settled later, beside the review and never in place of it:

- **A failed post is tried once more**, after the readers have reported and before Step 4 hands the
  pull request to its mode. Where that attempt fails too, record the skip as `post-failed` and go
  on.
- **A claim found missing at any later step is posted then**, where no skip condition applies. A
  late chip still tells the queue that the review is under way.
- **A hold from the `review-procedure` hook that names the claim is answered by posting it, or by
  recording its skip, and by nothing else.** No step of the review runs again for it.
- **The next round tries again**, because a round that finds no chip posts the claim as a first
  review does.

#### The Claim Is a Recorded Step of the Review Procedure

The claim is a step the `review-procedure` hook requires of every review. The hook holds the stop of
a turn whose review reached the review steps with the claim neither posted nor recorded as skipped.
A `pr-feedback comment` that posts the `/reviewing` body records the claim itself. Where the comment
is not posted, record why, in the same step:

```bash
yarn workspace @tooling/agents review-claim:skip --pull-request <n> --reason <reason>
```

The table gives the reason for each case in which no comment is posted:

| No comment is posted because                                       | `--reason`     |
| ------------------------------------------------------------------ | -------------- |
| The chip is already there                                          | `chip-present` |
| The PR is in self mode                                             | `self-mode`    |
| The PR is not `OPEN`                                               | `not-open`     |
| The viewer is a bot                                                | `bot-viewer`   |
| Another session is writing to the pull request's branch            | `session-held` |
| The `pr-feedback comment` command exited non-zero on both attempts | `post-failed`  |

### A Deep Merge Conflict Holds the Review After the Claim

Read `mergeable_state` from the same `get` call, which is `dirty` when the branch conflicts with its
base. It says whether the branch conflicts and not how deeply, so where it is `dirty`, list the
conflicted files without a checkout:

```bash
git fetch origin pull/<n>/head <base>
git merge-tree --write-tree --name-only --no-messages origin/<base> FETCH_HEAD
```

A clean merge prints only the tree id; a conflicted one prints the conflicted paths after it. Where
that list is deep enough that the diff cannot be read through it (dozens of conflicted files, or a
diff carrying another branch's substantive changes), tell the user the PR is held until the branch
is clean, and stop there for that PR. A conflicted lockfile, or conflicts a few edits resolve, holds
nothing. Either way the conflict is never mentioned on the PR; `code-review.md`'s _What Never
Decides the Verdict_ carries the reasoning, along with what a stale body, an issue mismatch, a
failing check and scope creep may and may not do to a review.

## Step 1d: Detect earlier rounds

Read `.rule-library/workflow/code-review/re-review-rounds.md` in full before this step runs. A PR
the user has reviewed before gets a **re-review round**, not a second first read, and the difference
is detected rather than remembered. One metadata call answers it:

```text
mcp__github__pull_request_read  method: get_reviews  pullNumber: <n>
```

Four facts come out of it, and only facts: **no comment bodies**. Bodies wait for Step 3.6, for the
same anchoring reason that step runs last. The developer's pending notes in peer mode, and the
pending notes and the author's submitted comments in a self-review that does not address, are the
exception, and _Read the developer's pending notes and submitted comments_ in
[references/re-review-round.md](references/re-review-round.md) reads them now:

- **The reviewing user's latest submitted review.** Its existence is what makes this a re-review
  round, and its `commit_id` is the head that round covered.
- **Whether the reviewing user's approval stands.** It stands where their latest review that was not
  dismissed has the state `APPROVED`.
- **A pending review of theirs, if one stands.** GitHub allows one per user per PR and a second
  create fails with a 422 while it exists, so its id is recorded now and its drafts are handled in
  Step 3.6 and by the mode's posting, never discovered at submission. Where it holds the user's own
  notes, a self-review that addresses clears them, and peer mode and a self-review that does not
  address weave them into the review by default, per `re-review-rounds.md`'s _The Developer's
  Pending Notes_.
- **Every other reviewer's rounds**, so Step 3.6 knows whose feedback to score.

Read [references/re-review-round.md](references/re-review-round.md) when the call finds a submitted
or a pending review of the reviewing user's, or the review is a self-review that does not address.
It sets the delta a re-review round reviews, how the developer's pending notes and the author's
submitted comments are read and woven in, and what a standing approval does at posting. Otherwise
the review is a first round with no notes: it echoes nothing for the round, writes no notes file,
and the lead's `Notes:` line reads `none`.

**What this call returns is a snapshot, and a thorough review outlives it.** The agents take long
enough that an automated reviewer can finish a pass, the author can push, and a pending review can
appear, all after this step has reported. Nothing re-reads it on its own, so two later steps are
written not to trust it: Step 3.6 re-queries rather than reusing this inventory, and the mode's
posting runs `submit-review`, which reads GitHub again and reconciles the ledger before it posts,
rather than trusting this call's "no pending review". Of everything this step can report, **"no
reviews at all" is the answer most likely to expire**, because it is the one a single later event
falsifies.

## Step 1a: Pin the head and prepare the corpus

### Pin the head

One review reads one head. Fetch each pull request's head into a ref named for it and confirm it is
the `head.sha` Step 0's `get` call returned, per _Pin the Head Before Launching_ in
[references/lens-reviewers.md](references/lens-reviewers.md):

```bash
git fetch origin +pull/<n>/head:refs/review/<n> <base>
git rev-parse refs/review/<n>
git merge-base origin/<base> refs/review/<n>
```

The merge base is the round's `<base_sha>`. The range depends on the round, as the table in _Pin the
Head Before Launching_ in [references/lens-reviewers.md](references/lens-reviewers.md) also sets
out:

- **A first round**: `<base_sha>...<head_sha>`
- **A re-review round whose Step 1d compare returned `ahead` or `identical`**:
  `<last_reviewed_sha>...<head_sha>`
- **A rewritten history**: `<base_sha>...<head_sha> -- <each file the interdiff names>`, and no
  range at all where the interdiff is empty

#### Compute the interdiff after a rewritten history

The interdiff compares the whole change at the last reviewed head with the whole change at the
pinned head, each against its own base, so the base's movement drops out. Fetch the old head, find
its base, wrap each side's change in one unreferenced commit with the same message, and compare the
two:

```bash
mkdir -p <scratchpad>/review-<n>
git fetch origin <last_reviewed_sha>
git merge-base origin/<base> <last_reviewed_sha>                       # prints <old_base_sha>
git commit-tree -p <old_base_sha> -m change <last_reviewed_sha>^{tree}  # prints <old_change>
git commit-tree -p <base_sha> -m change refs/review/<n>^{tree}          # prints <new_change>
git range-diff --no-color --creation-factor=100 \
  <old_base_sha>..<old_change> <base_sha>..<new_change> > <scratchpad>/review-<n>/interdiff.txt
```

`git commit-tree` writes an object and moves no ref, so the checkout is untouched, and the shared
message and `--creation-factor=100` make `range-diff` pair the two commits even where the patch
changed substantially. The first line of the output settles the round:

```text
1:  72ce6e6 = 1:  694e732 change        # no file's patch changed: a rebase alone, no round

1:  72ce6e6 ! 1:  d8eade3 change        # the interdiff follows, one section per changed file
    @@ services/orders/order.service.ts
```

The files the range takes are the paths a changed line of the output sits under: the path on a
`@@ <path>` line, and the path on each `## <path> ##` line inside that section, which is how a file
after the first of a hunk is named. `@@ Metadata` and `@@ Commit message` are left out. Where the
fetch is refused because the old head no longer exists, or the output leaves the two commits
unpaired (`<` and `>` in place of `=` or `!`), no interdiff can be formed, so the round reviews the
whole PR as a first round and says why.

#### The Pin Is Checked Again Until the Review Posts

The pinned head and base are the ones the review started on, and either can move before it posts.
The `pr-reviewing:base-change` check compares them with the pull request's head and base now, and
its verdict says whether the review goes on as pinned, starts over, finishes and then moves to the
new head, or stops and moves at once. [references/base-change.md](references/base-change.md) sets
the points the check runs at, the rule behind each verdict, and how a review that stops and moves
keeps its findings and their anchors right. A review that finishes and then moves reaches the new
head through _Reconcile a Moved Head Before the Presentation_ in Step 4. The check takes three
pinned shas, so record each where every later step can read it: the pinned head, the pinned base,
and the base branch's tip at the pin, which `git rev-parse origin/<base>` prints straight after the
fetch.

### Classify the Changed Files

Every list a reader receives comes from one classification of the changed files, run before any list
is built. The classifier diffs two points, so it takes `<base_sha>`, the merge base _Pin the head_
printed, never the base branch's tip. It takes only the flags the request's words settled, per _What
the Request's Words Set_ in Step 0, and none where the request settled nothing:

```bash
yarn workspace @tooling/agents classify-review-files --base <base_sha> --head <head_sha> \
  --out <scratchpad>/review-<n> [--checks <list>] [--tests <spec>] [--lenses inline|agents] \
  [--refutation on|off] [--cut-file <path>] [--propose-cut <path>] [--fit-bytes <n>] \
  [--pass-file <path>] [--delta-file <path>] [--fall-back]
```

The script header, `tooling/agents/src/skills/pr-reviewing/scripts/classify-review-files/exec.mts`,
describes every flag. Before it classifies anything, the command resolves the grid, as _A Setting
Left to Be Chosen_ below sets out.

It prints the summary lines and always writes these files into the out directory, a check that reads
no test file included, whose list and diff are then empty files:

| File                                                        | What it holds                                                                                                                                     | Who reads it                                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `classification.json`                                       | Every changed file with its classification, and the resolved checks                                                                               | The bundler and the selection command                                   |
| `checks.json`                                               | The resolved grid (each check on or off with its test scope, the lenses mode and refutation), never holding `'ask'`, and the cells that fell back | Step 4's opening line                                                   |
| `files.txt`                                                 | The code files: every reviewed file that is not a test file                                                                                       | The `pr-reviewer`, every slice and the refuters                         |
| `diff.patch`                                                | The diff of the files in `files.txt` alone                                                                                                        | The main bundler calls                                                  |
| `rules-test-files.txt`, `rules-test-diff.patch`             | The test files the rules check reads, and their diff                                                                                              | The test reviewer's rules call and the test reviewer                    |
| `lenses-test-files.txt`, `lenses-test-diff.patch`           | The test files the lenses read, and their diff                                                                                                    | The test reviewer's focus call and the test reviewer                    |
| `correctness-test-files.txt`, `correctness-test-diff.patch` | The test files the correctness check reads, and their diff                                                                                        | The `pr-reviewer`'s correctness reading and Step 3's correctness source |
| `left-out.txt`                                              | `path<TAB>reason` for every file no check reads                                                                                                   | Step 3's built-in review and Step 4                                     |
| `summary.txt`                                               | The summary lines the command printed                                                                                                             | Step 4's opening line                                                   |

Each diff is the three-dot diff of the whole change restricted to its list's paths, written with
fixed format flags so a user's own git configuration cannot color the output, route it through an
external diff driver or change the path prefixes. Each sits beside its list, unread, so the focus
bundler can load a lens only where the diff changes what it reviews, per the `content` key in
`.rule-library/review-focus/README.md`. Every later step that names the diff means `diff.patch`, and
names a test diff by its file name.

Exit 1 is a git or configuration failure, or a `--cut-file` or `--delta-file` it cannot read, and
stops the review of the pull request with the command's error. Exit 2 is a flag the command refused,
or a setting left to be chosen that no flag answers. Every later step that names the changed-file
list means `files.txt`.

#### A Setting Left to Be Chosen

Where the config leaves a cell as `'ask'` and no flag answers it, the command exits 2 and names each
such cell with the flag that answers it:

```text
the review config leaves these to be chosen: rules tests (--tests), lenses mode (--lenses). Pass
the flag that answers each, or --fall-back.
```

On that refusal the session asks the developer before any reader starts, in as few `AskUserQuestion`
calls as hold the open cells. A call holds four questions, each of two to four options, and the
questions are these:

- **One multi-select question listing each check whose `run` is open**, where a check left
  unselected is off for this review, or a single yes-or-no question where only one is open
- **One question for each open test scope**, offering `none`, `triggered` and `all`
- **One question for the lenses mode**, where it is open
- **One question for refutation**, where it is open

A scope question cannot depend on the multi-select's answer in the same call, so every open scope is
asked, and the answer for a check the developer turned off is ignored. In each question, the option
the cell falls back to is listed first with `(Recommended)`: the committed value, or where that is
`'ask'` too, the default of _Where Each Setting Comes From_ in Step 0 (the rules check on with
`triggered`, the lenses on, `inline` and `triggered`, the correctness check on with `all`, and
refutation off). The session then runs the command again with the answers as flags.

The command is run again with `--fall-back` in three cases: a session that cannot put a question to
the developer, a bulk run through `pr-managing`, and a question that closes with no answer.
`--fall-back` gives every open cell its fallback value and prints one line per cell, such as "lenses
mode was left to ask and fell back to inline". Step 4's opening line names a cell settled that way
as having fallen back, and never as the developer's choice.

#### Which Test Files Each Check Reads

A check's test list holds a test file where the check is on and its scope is `all`, or where its
scope is `triggered` and a trigger picked the file. Three cases decide a test file's place beyond
that:

- **A test file whose added lines the classifier cannot read counts as triggered.**
- **Where the diff deletes a test file, every test file it adds counts as triggered** by
  `weakened-test`, the trigger a deleted test file matches.
- **A test file no check reads is in `left-out.txt`**, with the reason `test file, no trigger` where
  some check that runs has the scope `triggered`, and `test file, no check reads tests` otherwise.

A vitest config and anything under `tooling/testing/` are code files, not test files.

The summary's test line counts the test files, the triggered ones with their triggers, and the
readers of each check, such as
`3 test files: 2 triggered (marked, other); read by rules 2, lenses 2, correctness 3`.

#### The Classification Reads the Checkout, Never GitHub

The classifier reads the changed files from the pinned ref in the checkout. Two reasons rule out the
GitHub reads. `gh pr diff --name-only` downloads the whole diff, which GitHub refuses with HTTP 406
above 300 files, and `get_files` pages at a hundred and answers short without saying so, so either
can gate the corpus on a list missing its tail. And the `review-scope` hook hands the rule selection
to any agent that reads a pull request through those calls, which would push the corpus at a main
context that is not the reviewer.

#### What the Classification Leaves Out

An unreviewable file is never reviewed, and `left-out.txt` names each one with its reason beside
every test file no check reads. A generated file is among them because each is written by a command
and held in parity by a validator, so reviewing one is reviewing its generator. On a pull request
that changes rules those files are about half of the diff, and counting them once sized a review at
four times the readers its hand-written files needed. Which files are unreviewable and which
triggers pick a test file are set in the `review` key of `pr-workflow.config.mts`, never in this
skill.

A modified file, or a renamed file with changes, is also left out as formatting-only where it has at
least one contiguous run of removed and added lines and, in every run, the removed text and the
added text are both non-empty and equal once every run of whitespace collapses to one space, and in
a `.md` or `.mdx` file a table's delimiter row has its dash runs normalized too.

A run that only adds or only removes lines keeps the file reviewed, so a moved block is reviewed. A
run whose line breaks changed counts only in a JavaScript, TypeScript, JSON or stylesheet file, only
where no removed line holds a `//` marker and only where no line matches
`LineBreakSensitivePattern`, since such a moved line break, like one elsewhere, can change what the
file means. The check runs after the other left-out reasons and before a test file is given to any
check. `files.formattingOnly.exclude` in the `review` key of `pr-workflow.config.mts` lists the
languages where whitespace carries meaning, so the reason never applies to them, and only the
committed config sets it. The summary reports "N formatting-only files left out".

##### A Deleted File Is Left Out Unless Its Deletion Is Reviewed

A wholly deleted file is left out too, except one matching `files.deleted.reviewed` in the `review`
key of `pr-workflow.config.mts`, which lists the rule library, the skills, the agent definitions,
the hooks and the settings that switch them. Such a file is a code file whose deletion the checks
read. A deleted test file is still a test file.

#### Nothing Reviewable

The bundler refuses an empty list, so an empty list launches no reader. Three cases follow from the
checks that are on and the lists they read:

- **No check that is on has a file to read**: the review launches no reader and runs no correctness
  source. It reports the summary lines and states that nothing in the pull request is reviewed, and
  stops there for that pull request.
- **Only the test reviewer has files**: the test reviewer runs alone, and no main corpus is written.
- **A check whose lists are all empty**: nothing is written or launched for that check.

### Write the corpus chunks, unread

Every review runs on the full rule corpus for the **kinds of file the PR changes**, decided
**mechanically, from the file extensions and paths in the changed-file list, and never from a
judgment about the diff's subject.** "Read the full file when the diff goes deep on its subject" is
banned in this skill: a reviewer who has not loaded a lens does not notice the diff calls for it, so
the trigger never fires. Judging by file kind is the rule the harness itself applies when it
auto-attaches a rule by its `paths` globs.

The reviewer applying the rules must be the context that read them, and that is each reader Step 1b
launches. Their read-only hooks refuse `yarn`, so the main context runs the bundler, which writes
each chunk to a file the readers read, and never reads one itself. Two calls write every chunk file
of the main review: the rules call, made where the rules check is on and `files.txt` is not empty,
and the focus call, made where the lenses are on and `files.txt` is not empty. Both read the
classification and take the diff, by absolute path, since the yarn scripts run from another
directory, and _Bundle From the Checkout That Holds the Head_ below sets the checkout they run in:

```bash
yarn rules:bundle --classification <abs>/review-<n>/classification.json --diff <abs>/review-<n>/diff.patch --write <scratchpad>/review-<n>
yarn rules:bundle --focus --classification <abs>/review-<n>/classification.json --diff <abs>/review-<n>/diff.patch --write <scratchpad>/review-<n>
```

Two more calls write the test reviewer's corpus, the test rules and the test focus files, into a
directory of its own, because `--write` rewrites its directory's plan file and removes every chunk
file its plan does not name. Each is made only where its list is not empty, and the bundler refuses
it otherwise:

- **The test reviewer's rules call** is made where `rules-test-files.txt` is not empty, and takes
  `rules-test-diff.patch`
- **The test reviewer's focus call** is made where `lenses-test-files.txt` is not empty, and takes
  `lenses-test-diff.patch`

```bash
yarn rules:bundle --classification <abs>/review-<n>/classification.json --reader tests --diff <abs>/review-<n>/rules-test-diff.patch --write <scratchpad>/review-<n>/tests
yarn rules:bundle --focus --reader tests --classification <abs>/review-<n>/classification.json --diff <abs>/review-<n>/lenses-test-diff.patch --write <scratchpad>/review-<n>/tests
```

The test reviewer's rules corpus takes up to `testReviewerReaders` of the review's `maxReaders`
readers, both in `ReviewCorpusBudgets`. A plan too large for one reader names its readers `tests`
and `tests-slice-1`, each a `pr-rule-reviewer`.

`<abs>` is the absolute path of the scratchpad.

Where `pr-managing` reviews two or more pull requests in one session, it plans their rules corpus
once for the run instead, with `pr-managing:prepare-run`, as "One Rules Corpus for the Run" in
`.claude/skills/pr-managing/SKILL.md` sets out. This review then makes no rules call and no test
reviewer's rules call of its own: its lead is the run plan's `lead-<n>`, launched as this review's
`pr-reviewer`, and each slice or test reader that serves it is launched once for the run and returns
a `## Drafts: #<n>` block for this pull request. The focus calls are made per pull request as above.

#### What the Bundler Plans From the Classification and the Diff

The main rules call reads the classification, so where it gives the test reviewer files it plans
within what is left of `maxReaders` once the test reviewer's `testReviewerReaders` are taken, and
the bundler enforces the ceiling with the test reviewer counted, per _A Review Has a Ceiling on Its
Size_ below.

On the focus call, `--diff` loads a lens only where the diff changes what it reviews. On the rules
call it adds or drops no rule: it narrows the lenses the same way, and so decides which grounded
rules, the ones those lenses cite in `grounded-in`, the lead holds when the rules corpus is split.
The rules call also reads the diff's size, because the lead reads the diff and the focus chunks
beside its rules, and the bundler counts both against the lead's budget, which decides both whether
the corpus is split and how many rules the lead holds.

Each call writes one file per chunk of its read plan, `rules-<i>.md` for the rules and
`focus-<i>.md` for the focus areas, removes a chunk file an earlier plan left in the directory, and
records each reader and the files it reads in `rules-plan.json` or `focus-plan.json`, which Step 3's
coverage check reads. It then prints the plan `--manifest` prints, with the rule count, the token
estimate and the chunks, and the count of files it wrote. The token estimate counts 2.4 bytes a
token, the rate measured on a chunk the `Read` tool delivers. A corpus that fits one reader prints
one list of chunks:

```text
<!-- READ PLAN: 43 rule(s), ~102035 tokens, 10 chunk(s). -->
<!-- Run every chunk below, then verify you received 43 rule heading(s). -->

--chunk 1  (5 rule(s), ~8305 tokens)
    .rule-library/code-quality/date-time.md
    ...

<!-- WROTE 10 rules chunk file(s) to <scratchpad>/review-<n>: read every one, then verify the rule heading count. -->
```

A rules corpus too large for one reader prints its chunks under each reader instead, as _Split a
Rules Corpus Past One Reader's Budget_ below sets out.

Never the call with no mode flag, which prints the whole corpus as one result, and never one
`--chunk` call per chunk redirected to a file, which starts the bundler once per chunk to compute
the same plan. On 2026-08-18 a review ran the first form, got a 286 KB result persisted to a file
and replaced with a preview, and missed five rules, `workflow/code-review` itself among them, with
nothing in the transcript looking wrong. One file per chunk is what lets each reader read every one
of its files in full and verify the rule heading count its plan stated, and what lets Step 3's
coverage check confirm from the reader's transcript that it did.

Do not assemble the corpus by hand instead: the script runs the same matcher over the same
frontmatter the harness uses, so its answer **is** the attachment answer, and it emits no line
prefixes. `--list` prints the paths alone, which is the form for reporting what a reviewer loaded.
The table below documents what the script selects, and is never a substitute for running it:

| The changed files include                    | Roughly what comes back                                      |
| -------------------------------------------- | ------------------------------------------------------------ |
| any `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`     | nearly all of the corpus                                     |
| no code, only `.md`                          | `documentation/`, `workflow/`, `code-quality/style/`         |
| no code, only manifests, configs, CI, deploy | `monorepo/`, `workflow/`, `dependency-decisions`, universals |

A check that is off changes which chunks are written:

- **The rules check off**: write none of the rule chunks, in the main directory or in `tests/`.
  - No rules corpus exists to split, so no slice reader and no test reviewer's rules reader
    launches, and Step 4 says so in its opening line.
- **The lenses off**: write no focus chunks, in either directory, and pass each `Corpus:` line
  without them.
  - No focus area runs, and Step 4 says so in its opening line.
  - The test reviewer still runs on its rules where `rules-test-files.txt` is not empty, with no
    focus file.
- **Both off, or `files.txt` empty**: the `pr-reviewer` has no corpus, reads `code-review.md` on its
  own and raises correctness findings alone.
- **A chunk file or plan file an earlier round left for a skipped corpus stays in the directory**,
  because `--write` removes stale files only for the corpus it writes. The `Corpus:` line names only
  the files the current run wrote, each reader reads only those, and Step 3's coverage check names
  only the corpora the current run wrote.

#### Which Rules and Lenses Reach a File

A rule or a lens reaches a file where its `paths` match, its `select.exclude` does not, and the
file's kind, code or test, is among the kinds its review entry names under `'on'`. An entry naming
no `'on'` is reviewed on both kinds. Nothing else narrows what the test reviewer is handed. The main
readers, the lead and the `slice-<n>` readers, read code files alone, and the test reviewer reads
test files alone.

#### Bundle From the Checkout That Holds the Head

A review reads the rule corpus its pull request's head carries. The bundler reads the rule library
of the checkout it runs in, and the bundler that writes a corpus's chunk files also writes that
corpus's plan file, so one call's files always come from one bundler. The **starting checkout** is
the one the session is in when Step 1a begins, whichever checkout the session loaded this skill
from. A review with the rules check and the lenses off writes no corpus, so it writes only the
selection file, in the starting checkout, and takes none of the checkout steps. A review with the
rules check off loads no rule, so its selection file is the empty selection `--none` writes.

A **run** is the same commands in whichever checkout it is made. It begins by deleting the selection
file and the plan file of each corpus the review writes, `rules` or `focus`, in the main directory
and in `tests/` where the test reviewer's corpus is written, because a command that writes no file
leaves an earlier run's file in place:

```bash
rm -f <scratchpad>/review-<n>/selection.json <scratchpad>/review-<n>/<corpus>-plan.json
rm -f <scratchpad>/review-<n>/tests/<corpus>-plan.json
```

The run then makes the call for each of those corpora, and ends by writing the selection file, which
records the rules the review loaded and which the mode's posting hands to `submit-review`. The
command reads the classification in place of a file list. Give it the same `--include`, `--exclude`
and `--preset` lists the calls were given, if any:

```bash
yarn workspace @tooling/agents write-review-selection --classification <scratchpad>/review-<n>/classification.json --output-file <scratchpad>/review-<n>/selection.json
```

Where the rules check is off, the review loaded no rule, and the command is given `--none` in place
of `--classification` and the selection lists. It writes the empty selection, which the ledger
records as zero loaded rules, so the ledger never claims rules the review did not read:

```bash
yarn workspace @tooling/agents write-review-selection --none --output-file <scratchpad>/review-<n>/selection.json
```

The session chooses the checkout in these steps:

1. **Make a run in the starting checkout**, and read how it ended:
   - **A command exits non-zero, or no selection file is written**: report the command's error, fix
     its cause, installing where the checkout's install is missing, and make the run again. Such a
     failure says nothing about the age of the checkout.
   - **Every command exits 0 and a corpus gets no plan file**: stop the review, as _Stop Where the
     Starting Checkout Writes No Plan File_ in
     [references/checkout-choice.md](references/checkout-choice.md) sets out.
2. **Keep the starting checkout's output, and take no further step**, where one of these holds:
   - **The starting checkout holds the head**: its `HEAD` is `<head_sha>`, and its rule library,
     tooling and preset config carry no uncommitted change.
   - **The head writes no plan file**: its tooling declares no suffix for one.
   - **The head comes from a fork**: Step 0's `get` call returned a `head.repo.full_name` that
     differs from its `base.repo.full_name`. Running the head's bundler would run an outside
     author's code on this machine.
   - **The two checkouts differ in a file format**: the starting checkout parses the plan files and
     the selection file, whose schemas differ between its `HEAD` and the pull request's head.

   The first condition holds where `git rev-parse` prints `<head_sha>` and `git status` prints
   nothing, the second where `git grep` exits 1, and the fourth where `git diff` exits 1:

   ```bash
   git rev-parse HEAD
   git status --porcelain -- .rule-library tooling pr-workflow.config.mts
   git grep -q -w ReviewCorpusPlanFileSuffix <head_sha> -- tooling
   git diff --quiet HEAD <head_sha> -- tooling/monorepo/src/model/rules/schemas.mts tooling/monorepo/src/model/github/reviews/ledger/schemas.mts
   ```

Read [references/checkout-choice.md](references/checkout-choice.md) when no case of step 2 holds, so
the review needs a checkout other than the starting one. It sets the steps that enter a checkout
holding the head, make the run there and return, and what follows from a corpus bundled there. Where
the corpus came from a starting checkout that does not hold the head, Step 4's opening line says so
and gives the reason.

### Reading Divided Between Readers

One reader holds its chunks and the diff in one context, and a reader past that budget stops part
way and reports on only what it reached: a review of 97 changed files put 567,000 tokens of rule and
focus chunks in front of a 537 KB diff, and the reviewer left about half of the files unread. The
rules corpus is therefore split by the bundler, where its rule bodies and what the lead reads beside
them (the focus chunks and the diff) pass the lead's budget. The corpus is written once, by the two
calls above, each chunk is read by exactly one reader, and the lead reviews the whole diff. A slice
reader reviews only the changed files its rules govern, and the slice is costed at its rules plus
the diff of those files, so a review of a large pull request needs fewer readers than charging each
slice the whole diff would. The diff's bytes count toward the lead's budget, so a larger diff can
split the corpus or move rules from the lead into a slice, and add a reader that way.

#### Split a Rules Corpus Past One Reader's Budget

The bundler splits a rules corpus between readers itself where its rule bodies plus what the lead
reads beside them pass the lead's budget, `leadBytes`, and its plan says so. What the lead reads
beside them is the byte total of the focus corpus plus the byte size of the diff given with
`--diff`, and with no `--diff` and no matching lens it is zero. The budgets are
`ReviewCorpusBudgets` in `tooling/monorepo/src/config/rules.mts`, and the plan's readers are these:

- **The lead**: `workflow/code-review`, which always goes to the lead, and the rules the diff's
  lenses are grounded in, up to the lead's own budget less what it reads beside its rules. The
  `pr-reviewer` reads the lead's chunks and every focus chunk, since the focus plan always has the
  one reader `lead`.
- **Each slice**: the rest of the rules, ordered so that rules governing the same files sit
  together, and so share a slice wherever the budget allows, and packed up to the slice budget,
  which shrinks with the diff of the files the slice reads, because the slice reader reads that diff
  beside its rules. A `pr-rule-reviewer` reads one slice's chunks, and no focus chunk.
  - **The slice's `paths`**: the plan lists the changed files its rules govern. A rule governs a
    changed file where it is always on, with no globs, or one of its globs matches the file, and the
    paths are those of the file kinds the rule is reviewed on.
  - **Several pull requests reviewed together**: a slice carries `pathsByPullRequest` instead,
    holding for each pull request it serves the files its rules govern there.
  - **The lead and the reader of an unsliced corpus**: they read the whole diff and list no paths.
- **The last slice, where it fits**: the bundler moves the last slice's rules into the lead where
  they fit in what is left of the lead's budget, since each reader fewer saves one whole read of the
  diff.

The chunk numbers run on across the readers, so the lead's files come first and each slice's follow
in order. A later `--split`, which names a slice reader or a lead reader, leaves each reader it
keeps on the chunk numbers it had and numbers the readers it produces after the plan's highest, so
the numbers of a split plan can have gaps. _Check That Every Reader Read Its Chunks_ in Step 3 sets
when a split runs. The plan lists each reader with its chunks and its heading count:

```text
<!-- READ PLAN: 176 rule(s), ~341667 tokens, 35 chunk(s) across 3 reader(s). -->
<!-- Each reader runs only the chunks listed under it, then verifies it received its own rule heading count. -->

--reader lead  (chunks 1-13, 41 rule heading(s), ~125000 tokens)
--chunk 1  (3 rule(s), ~10417 tokens)
    .rule-library/workflow/code-review.md
    ...

--reader slice-1  (chunks 14-28, 98 rule heading(s), ~145417 tokens)
--chunk 14  (6 rule(s), ~10625 tokens)
    ...

--reader slice-2  (chunks 29-35, 37 rule heading(s), ~71250 tokens)
    ...

<!-- WROTE 35 rules chunk file(s) to <scratchpad>/review-<n>: each reader reads only its own files, then verifies its own rule heading count. -->
```

#### A Review Has a Ceiling on Its Size

A review launches at most six readers for one pull request, the test reviewer's included, and
reviews at most 450 KB of `diff.patch`, both held by the bundler as `maxReaders` and `maxDiffBytes`
in `ReviewCorpusBudgets`. A rules corpus holds the diff lower still, to the room the lead's budget
leaves beside `workflow/code-review` and the focus chunks. The plan it prints carries a
`REVIEW COST` line with the reader count and the tokens the readers read in all, which Step 4's
opening line repeats. Read [references/ceilings.md](references/ceilings.md) when a ceiling is
reached: the bundler refuses a plan or a diff, or a launch fails on the cap on running subagents. A
change too large for one review is reviewed in further sequential passes, recorded through
`classify-review-files --pass-file`, and one compose and one posted review follow the last pass.

Two requirements hold for the readers of every review:

- **Each reader reads a large diff one file at a time**, with `git diff <range> -- <path>`, so no
  single result is persisted to a file and cut to a preview.
- **A report that lists files it did not read leaves those files unreviewed.** Launch a fresh reader
  under the same reader name on the unread files alone before Step 3, add its agent id to the
  coverage check as another `--reader` under that name, merge both reports, and never merge a review
  that names unread files without saying so.

### Several Reviews and a Large One Run Under the Review Plan

`pr-managing:review-plan` reads each review's readers from the plan files the bundler wrote, and
plans how they run under the subagent cap: the lower of `parallel.maxSubagents` in the `review` key
of `pr-workflow.config.mts` and Claude Code's own `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, where that
is set. The session follows the plan it prints and chooses nothing the plan settles:

```bash
yarn workspace @tooling/agents pr-managing:review-plan <numbers> --plan <n>:<file>,... [--parallel <mode>]
```

#### The Shape the Reviews Run In

One pull request is reviewed by the calling session itself, under the shape `single`. Several run in
one of three shapes, which the plan picks from the `parallel.mode` the request or the config names:

| Shape      | One review runs as                                                     | The cap counts                                         |
| ---------- | ---------------------------------------------------------------------- | ------------------------------------------------------ |
| `sessions` | A background review session                                            | Running review sessions, up to `parallel.maxSessions`  |
| `agents`   | One review agent in the dispatching session, launching its own readers | Subagents: each review's agent and each of its readers |
| `pool`     | Its readers, launched by the dispatching session among the others'     | Subagents: one per reader                              |

Under `auto`, the reviews run as `agents` where every review's agent and readers fit the cap at
once, and as `pool` otherwise. A named `agents` whose largest review does not fit falls back to
`pool`, and the plan's `fallback:` line gives the reason. A run that shares one rules corpus between
its pull requests always runs as `pool`, so each shared reader launches once.

#### The Queue

What the cap cannot hold at once waits in the plan's queue, in the order the pull requests were
given, and nothing starts out of order or past the cap:

- **Under `sessions` and `agents`, whole reviews wait.** The plan lists the reviews that start at
  once under `start now` and the rest under `waiting, in order`. As a running review finishes, start
  the first waiting review whose slots fit under the cap.
- **Under `pool`, readers wait.** The plan lists the readers that start at once under `readers now`
  and the rest under `readers waiting, in order`. As each running reader reports, launch the first
  waiting reader.

#### The Passes of a Large Review

A review whose readers outnumber the cap is planned in passes, which the plan's `passes:` line lists
for each pull request. The planner cuts the readers, in plan order, into groups the size of the cap:

- **The first pass holds the lead and as many slice readers as fit beside it**, and each later pass
  holds the next readers, the test readers among them.
- **Under `pool`, the passes are the run's**, cut from every review's readers together, so a review
  can launch nothing in a pass, which the line shows as an empty group.
- **Each later pass starts as readers of the one before report**, by the queue above.
- **The review is merged once, after its last pass.** Step 3's coverage check, its drafts and its
  merge wait for every reader of every pass to report.

## Step 1b: Launch the reviewers of each PR

Launch every reader of the pull request in a single message, in the background, within the ceiling
Step 1a sets, which the bundler's plan already counts the test reviewer in. A review whose readers
outnumber the subagent cap launches its first pass in that message and each later pass as the queue
frees slots, per _The Passes of a Large Review_ in Step 1a. Run the check of _Stale Agent
Definitions_ below before the first launch. The readers are these:

- **One `pr-reviewer` as the lead**, where there is a code file and any check is on, or where the
  correctness check is on and reads a test file
- **One `pr-rule-reviewer` for each slice** the main rules plan lists
- **One `pr-rule-reviewer` as the test reviewer**, where `rules-test-files.txt` or
  `lenses-test-files.txt` is not empty, and a second for `tests-slice-1` where the test rules plan
  lists one

Where only the test reviewer has files, it is the only reader, per _Nothing Reviewable_ in Step 1a.
The `pr-reviewer`'s standing instructions are `.claude/agents/pr-reviewer.md`: it reads its chunk
files, verifies their heading counts, reviews the pull request, runs the focus areas as the lenses
mode says, launches its refuters only where refutation is on, and returns a report. A slice
reviewer's prompt and report are [references/slice-reviewers.md](references/slice-reviewers.md).

Every prompt carries only what differs per launch, with the options written as resolved values and
the file list pasted whole, since a paraphrase such as "mostly React components" is the
subject-level judgment the gate exists to avoid:

- **It opens on the line `Pull request: #<n>`**, with nothing before it: the review procedure reads
  the pull request number a launch belongs to from that line.
- **It names its reader**, `lead`, `slice-<s>`, `tests` or `tests-slice-1` as the plan names it, and
  its chunk files and heading count, with the corpus directory as an absolute path.
- **It states the resolved grid on its `Checks:` line**, written exactly in this form, from
  `checks.json`:

  ```text
  Checks: rules <on | off> · lenses <inline | agents | off> · correctness <on | off> · refutation <on | off>
  ```

- **Its `Options:` line carries the other options Step 0 resolved**, and never the checks, the
  lenses mode or refutation.
- **It mentions no earlier run, no earlier reviewer and no context pressure**, a relaunch included.
- **Only the lead's prompt carries the developer's pending notes**, on its `Notes:` line, which
  names the absolute path of the notes file Step 1d wrote, or reads `none` in a self-review that
  addresses and where there are no notes. A slice reviewer's prompt carries no notes, and the lead
  passes none to a lens reviewer.

The lead's prompt:

```text
Pull request: #<n> "<title>" by <author>
Reader: lead
Mode: <peer | self>
Checks: rules <on | off> · lenses <inline | agents | off> · correctness <on | off> · refutation <on | off>
Options: <the other options Step 0 resolved, as values, or the single word defaults>
Checkout: <the absolute path of the checkout this session runs in>
Head: <head_sha>
Base: <base_sha>
Range: <the range Step 1a settled>
Round: <first | follow-up since <last_reviewed_sha> | rewritten since <last_reviewed_sha>>
Corpus: <the absolute path of <scratchpad>/review-<n>/>, rules-1.md to rules-<L>.md (<count> rule
        headings), focus-1.md to focus-<F>.md (<count> rule headings); each corpus this run
        wrote, and none where it wrote neither>
Notes: <the absolute path of <scratchpad>/review-<n>/notes.md> (<count> notes), or none

Files the pull request changes:

<the changed-file list, pasted whole>

Test files the correctness check reads:

<the whole of correctness-test-files.txt, pasted, or none>
```

The `rules-<L>.md` file is the lead's last rules chunk, which is the plan's last where the corpus is
not split. The lead's prompt pastes the whole of `files.txt`. A slice's prompt pastes the same list
as context, and adds the slice's own `paths`, which are its scope.

The test reviewer's prompt takes the same shape, with its own reader, corpus and two lists. It reads
the chunk files of the test rules corpus and the focus files the test focus call selected, all in
`tests/`, and no other file of the review. It applies its rule chunks to the rules list and its
focus files to the lenses list:

```text
Pull request: #<n> "<title>" by <author>
Reader: tests
Mode: <peer | self>
Checks: rules <on | off> · lenses <inline | agents | off> · correctness <on | off> · refutation <on | off>
Options: <the other options Step 0 resolved, as values, or the single word defaults>
Checkout: <the absolute path of the checkout this session runs in>
Head: <head_sha>
Base: <base_sha>
Range: <the range Step 1a settled, which the two test diffs cover>
Round: <first | follow-up since <last_reviewed_sha> | rewritten since <last_reviewed_sha>>
Corpus: <the absolute path of <scratchpad>/review-<n>/tests/>, rules-1.md to rules-<T>.md (<count>
        rule headings); the line is left out where the test rules call was not made>
Focus files: <each focus-<i>.md the test focus call wrote, by absolute path; the line is left out
              where the test focus call was not made>

Test files the rules check reads:

<the whole of rules-test-files.txt, pasted, or none>

Test files the lenses read:

<the whole of lenses-test-files.txt, pasted, or none>
```

A `tests-slice-<n>` reader gets the slice prompt of
[references/slice-reviewers.md](references/slice-reviewers.md), with its reader name, the `tests/`
corpus directory, the slice's `paths` and `rules-test-files.txt` as context.

Keep the agent id each launch returns, with the reader it launched as: Step 3's coverage check names
every reader by it.

While the agents run, read `.rule-library/workflow/code-review/review-findings.md` in full, never
the whole of `code-review.md`, and fill each pull request's correctness part as Step 3 describes:
launch the built-in `/code-review` where the classification's correctness effort is not `skipped`,
or under `--code-review=captured` read the capture. Then wait for each agent's notification. A
report is never predicted, summarized early or filled in on an agent's behalf. As each notification
arrives, and again once the last reader has reported, run the check of
[references/base-change.md](references/base-change.md) and do what its verdict says.

### Stale Agent Definitions

Claude Code registers an agent's definition from the checkout the session started in, so a session
whose start checkout is behind launches its agents with older instructions, an older report format
included. This command, run once per review, finds those agents:

```bash
yarn workspace @tooling/agents pr-reviewing:stale-definitions
```

It prints one line per review agent whose loaded definition differs from this checkout's, as the
agent type, a tab, the kind of difference, a tab and the absolute path of the current file. The
loaded checkout is a heuristic, read from the session's own transcript as the working directory of
its latest startup or resume, or else the first directory the transcript records, because Claude
Code does not record which directory it registered the agents from. The review acts on the outcome:

- **Nothing printed, exit 0**: every definition matches, and every prompt is written as this skill
  sets it out
- **An `instructions` line**: the definition's body differs and no registered frontmatter key does,
  and the prompt repairs it, as _An Instructions Line_ below sets out
- **A `registration` line**: the frontmatter differs in a key Claude Code applies when it registers
  the agent (`tools`, `model`, `hooks`, `effort` and the like), and the review stops, as _A
  Registration or Absent Line_ below sets out
- **An `absent` line**: the checkout the session loaded from has no definition for the agent, so the
  session has no such agent type, and the review stops the same way
- **A non-zero exit**: the run failed and printed `stale-definitions: <message>` on stderr, and the
  review stops before any agent launches, with the reply reporting that error. A failed run is never
  read as nothing being stale.

#### An Instructions Line

For each agent listed as `instructions`:

- **Every launch of that agent type ends its prompt on this text**, a `feedback-triager`, a refuter
  and a relaunch included:

  ```text
  Definition: <path> replaces the instructions you were loaded with. Read it in full before
  anything else, and follow it wherever the two differ.
  ```

- **Where it is `pr-lens-reviewer` or `pr-finding-refuter`, the lead's prompt carries this text**,
  since the lead launches those itself:

  ```text
  End every <agent> prompt you write with: Definition: <path> replaces the instructions you were
  loaded with. Read it in full before anything else, and follow it wherever the two differ.
  ```

- **The text follows a blank line, apart from whatever the prompt ended with.** A reader's prompt
  ends on a pasted file list or the word `none`, and the text would otherwise read as one more entry
  of that list:

  ```text
  Files the pull request changes:

  src/orders/totals.mts

  Definition: <path> replaces the instructions you were loaded with. Read it in full before
  anything else, and follow it wherever the two differ.
  ```

- **The agent type stays the one this skill names.**

#### A Registration or Absent Line

No prompt repairs a `registration` or an `absent` line. A prompt grants no tool and changes no hook,
so an agent told to follow the current instructions can lack a tool they need, and a launch of an
agent type the session does not have is refused:

- **The review stops before any reader launches**, for the whole review and not only for the listed
  agent.
- **A listed agent type of any kind that is not among the session's own agent types is treated as
  `absent`.** An unknown loaded checkout, one with no session id or no launch record in the
  transcript, reports every agent as `instructions`, and this catches the ones the session lacks. A
  loaded checkout that no longer exists, such as a removed worktree, is known and holds no
  definitions, so the command reports every agent as `absent`.
- **The reply names each such agent, whether it is `registration` or `absent` and why no prompt
  repairs it, and says that the review runs from a session launched in this checkout.**

## Step 2: Explain each PR

Before any judgment, explain each pull request to the user from its report's `## What it does`: what
it does, why (per the ticket), how it is structured, and anything notable about its shape. This is
its own message, not a preamble buried above the review. On a re-review round, explain the delta
instead, naming the boundary commit: the pull request as a whole was explained last round.

## Step 3: Merge the reports and the correctness source

The correctness part of the review is filled by one source per pull request: the built-in
`/code-review` by default, or the session's capture under `--code-review=captured`. Whichever runs,
its output is typed by a `feedback-triager` before Step 3.5 refutes it and Step 3.5a composes it
with the sets of the `pr-reviewer` and every `pr-rule-reviewer`. The compose step refuses a
correctness draft that no `feedback-triager` in the session returned, so a source's findings never
reach the correctness part typed by hand.

The correctness source and the `pr-reviewer`'s own correctness reading together make up the
correctness check, and both read `files.txt` and `correctness-test-files.txt`. Where the correctness
check is off, no correctness source runs, the `pr-reviewer` raises no correctness finding of its
own, and Step 3.5a composes the correctness part as `turned-off`.

### Run the built-in correctness review

Step 1a's classification settles whether the built-in review runs and at what level, as the
`correctness effort: <effort>` line of `summary.txt`. The classification resolves it from
`checks.correctness.effort` in the `review` key of `pr-workflow.config.mts`, a machine's
`pr-workflow.config.local.mts` laid over it, keyed by what the main list holds:

| The main list (`files.txt`)                                                       | Its content | Effort, as committed |
| --------------------------------------------------------------------------------- | ----------- | -------------------- |
| At least one code, config or workflow file: any file the `files.prose` globs miss | `code`      | `high`               |
| Only files the `files.prose` globs match, or no file at all                       | `prose`     | `skipped`            |

The effort is also `skipped` where the correctness check is off. Read the line rather than these
committed values, since the config sets the effort for each content.

Where the effort is not `skipped` and `--code-review=captured` was not given, once the agents are
launched, call Claude Code's built-in `/code-review` on each pull request's range through the Skill
tool, at that effort. Where it is `skipped`, the built-in review does not run, and Step 3.5a passes
`--correctness-status turned-off`. The built-in review takes a commit range and cannot take a file
list, so first write the paths it is told to leave out to
`<scratchpad>/review-<n>/code-review-left-out.txt`, one per line: every path in `left-out.txt`, and
every path in `rules-test-files.txt` or `lenses-test-files.txt` that `correctness-test-files.txt`
does not hold. Where they are few, name them inline in place of the file:

```text
Skill  skill: code-review  args: "<effort> <base_sha>...<head_sha>. Read every file at the head through
                           `git show <head_sha>:<path>`. Never run git checkout, git switch or any
                           command that moves HEAD or the working tree. Leave out every path listed
                           in <the absolute path of code-review-left-out.txt>, and return no finding
                           on one. Run no check, and drop a line about checks from what you return,
                           never relaying it."
```

The review forks into a context of its own that holds no rule corpus, reads the diff for bugs alone,
and returns its findings to this turn as text. The `pr-reviewer` shares its context with the whole
corpus, and the two find different things. Eight things govern the call and what it returns:

- **Target**: the pinned range, never the pull request's number. A number sends the fork to GitHub
  for a diff the checkout already holds at the pinned head. The fork reads the files around the diff
  at the head, as _Read the Files at the Pinned Head_ below sets out.
- **Level**: the `correctness effort` the classification resolved, whatever the other checks are,
  and a level the user names at invocation wins.
- **Flags**: never `--comment` or `--fix`. The first posts to the pull request outside the mode's
  posting, and the second edits the checkout.
- **Arrangement**: a request to run agents flat, not to fork, from a pool or under a cap never skips
  the call, since it reaches only the agents this skill launches. The review forks as it needs, and
  Step 4 says how the instruction was applied, per the ground rules.
- **Left out**: the instruction to leave out the listed paths is best effort, since the review can
  still read them. Step 4 says the built-in review was told what to leave out, and a finding it
  returns on a listed path joins the leave-out list, as _Type the correctness findings_ below sets
  out.
- **Findings**: the returned text goes to the `feedback-triager`, as _Type the correctness findings_
  below sets out, and no finding is sorted, deduplicated or dropped by hand. Neither a claimed
  failure's wording nor any other finding's is posted as it stands. The review returns at most 32
  findings, so a count of 32 means the cap cut the list, and Step 4 says so.
- **Source**: Step 4's arithmetic reports how many correctness findings each source raised and how
  many of each survived refutation, where refuters ran. The built-in review's findings that claimed
  no failure are counted on their own line, with how many were kept and how many were overruled.
- **Failure**: a run that errors is re-run once, then named in Step 4, and the review proceeds
  without it, with Step 3.5a passing `--correctness-status failed`. A review that reports it found
  nothing has succeeded, and counts as zero.

### Read the Files at the Pinned Head

The session's working tree is on whatever branch the checkout is on, with the developer's
uncommitted edits, so the fork reads the files around the diff through `git show <head_sha>:<path>`
and never checks the head out: a checkout in the session's own tree moves its `HEAD` and can carry
those edits to another commit. A review worktree at the head would also serve the reads, but its
creation runs the install hook and a worktree without `node_modules` holds its hooks closed, which
costs more than the reads do. Step 1a enters a worktree for the bundler alone, which has to run in a
checkout, and leaves it before any agent launches.

A fork that reports it read from the working tree, or moved `HEAD`, has its findings that rest on
surrounding code read at the head, by Step 3.5's refuter where one runs, before they count, and the
move is reported to the developer.

### Read a captured review

Under `--code-review=captured`, the built-in review does not run. The correctness part takes what
the session captured from a review skill already run on the pull request, by the developer or by
Claude: `review-routing` opened the capture when that skill was invoked, and the review-write gate
saved each post it refused while the capture held, which is until the developer typed a new prompt.
The capture stays composable until it is discarded. Two things make up the capture:

- **The captured calls**: one JSON line per post, in `<pr>.jsonl` under the session's directory in
  the captures store, which is `REVIEW_CAPTURES_STATE_DIR` where that is set and
  `claude-review-captures` in the system temporary directory otherwise. A refused GraphQL review
  that named no pull request sits in the same directory's `session.jsonl`.
- **The returned text**: the findings the skill returned to the session, as it returned them.

The captured calls are preferred over the returned text, because they already carry their anchors.
Any other capture open in the session on the same pull request, such as a `security-review` run,
joins the correctness part as one more source, typed the same way. Where the session holds neither
captured calls nor returned text for the pull request, say that no capture exists and stop that pull
request before Step 3.5a, rather than composing a review without the correctness part the request
named.

```bash
ls "${REVIEW_CAPTURES_STATE_DIR:-$TMPDIR/claude-review-captures}/$CLAUDE_CODE_SESSION_ID/"
```

### Write the rules and lens sets from the readers' drafts

Every `pr-reviewer`, `pr-rule-reviewer` and `pr-lens-reviewer` ends its report with a `## Drafts`
section holding one `json` block, `{ "rules": [...], "lenses": [...] }`, with a typed draft of each
finding the report carries, in the format [references/drafts-block.md](references/drafts-block.md)
sets. A command writes Step 3.5a's rules and lens sets from those blocks, so the session never types
a reader's finding by hand. Run it once per pull request, after every reader of the pull request has
reported and the coverage check below has passed, and before the `feedback-triager` launches:

```bash
yarn workspace @tooling/agents pr-reviewing:reader-drafts --pull-request <n> \
  --out <scratchpad>/review-<n> \
  --reader lead=<agent id> --reader slice-1=<agent id>
```

The command takes the same `--reader <name>=<agent id>` flags the coverage check was given, one for
each reader that passed it. It reads the last report of each reader named from the session's
transcripts, validates each draft, and rates it with a severity in code. It assigns each draft its
`id`: `R1`, `R2` and on for the rules drafts and `L1`, `L2` and on for the lens drafts, in the order
the readers launched and then in each block's order. It writes `rules.json` and `lenses.json` into
the directory, and prints each reader with its counts and the two paths.

The command exits 1, writes nothing and names every problem, where any of these holds:

- A named agent is unknown: the session holds no transcript of it, it is none of the three reader
  types, or its opening prompt does not name the pull request.
- A reader's report holds no `json` block under `## Drafts`, or more than one.
- The block is not an object holding the two lists.
- A draft fails the schema, named by its reader, its part and its 0-based index.
- A draft carries an `id`.
- A draft names a classification the registry does not hold.
- An output file already exists. An `id` is never renumbered, so a second run never overwrites.

A refused run is answered at its cause, never by hand:

- **A missing or invalid block**: continue that reader with `SendMessage`, asking for the corrected
  `## Drafts` block alone, or relaunch it where its context is past the resume ceiling, then run the
  command again.
- **An existing output file**: the sets are already written, so keep them and go on from them.
- **Never type a reader's findings into either file yourself.**

Once the files exist, the session edits them only where a later step says to, such as Step 3.5's
verdicts, a merged pending note, a finding the developer leaves out in Step 4, the `questionable`
field and a `relationToLead`.

### Type the correctness findings

Launch one `feedback-triager` in classify mode per correctness source. Its prompt carries the
source's output (the captured calls where there are any, and the returned text), the findings of the
`pr-reviewer` and of every `pr-rule-reviewer` for the pull request with an identifier, a summary and
an anchor each, the source's name and the rubric at
`tooling/agents/src/skills/pr-feedback/rubric.generated.md`. It returns typed drafts, each with its
source, its relation to our findings and a `failingInput` flag, in a `## Drafts` block. Once every
triager of the pull request has returned, write the correctness file Step 3.5a reads with the
command that wrote the rules and lens sets, naming each triager, so no draft is typed by hand:

```bash
yarn workspace @tooling/agents pr-reviewing:reader-drafts --pull-request <n> \
  --out <scratchpad>/review-<n> \
  --triager <agent id> --triager <agent id>
```

The command reads each named triager's `## Drafts` block and writes the drafts of every source of
the pull request, as one JSON list, to `correctness.json`. A draft the built-in review anchored on a
path in `code-review-left-out.txt` stays in that file and joins the leave-out list with the reason
that its path was left out.

Each identifier the prompt gives is the finding's `id` in the rules or the lens file, such as `R1`
for a finding of the rules set and `L1` for one of the lens set, which the
`pr-reviewing:reader-drafts` command assigned. A draft's relation names its target by that `id`, so
the compose step matches a duplicate or a contradiction to the finding the triager meant. The
command writes both files before the triager launches, and no `id` is renumbered afterwards.

The compose step proves each draft against what the triagers returned. It reads the session's
transcripts, takes the last hand-back of each `feedback-triager`, or its final message where it made
no hand-back, and matches every draft in the correctness file to one draft a triager returned by its
kind, its path, its line and its sources:

- **What a draft may change**: Step 3.5 may revise its verdict, its claim and its rating, and Step 4
  may remove it or its `contradicts` relation, because none of those is matched.
- **What a draft keeps**: its kind, its anchor and its sources stay as the triager returned them.
- **What fails**: a draft no triager returned, a second copy of a draft a triager returned once, a
  draft carrying the `request` source, and any draft at all from a run with no session id refuse the
  whole composition, which then writes nothing.

What each draft becomes follows from its claim, never from whether a rule covers it:

| The draft claims                                                   | Authority    | Step 3.5 | Its wording                         |
| ------------------------------------------------------------------ | ------------ | -------- | ----------------------------------- |
| A failure: a mechanism with a failing input (`failingInput: true`) | `repo`       | Eligible | Stated as a defect                  |
| Anything else: a simplification, a reuse, a design remark          | `preference` | Skipped  | Worded as a proposal, never a claim |

- **A third-party finding is never dropped for lacking a rule**, whatever checks run.
- **The triager assigns no severity**: the compose step rates each draft from the properties it
  filled.
- **A draft that duplicates or contradicts one of our findings keeps its `relation`**, and the
  compose step settles it.

### Check That Every Reader Read Its Chunks

Before any report of a pull request is merged, check from the readers' own transcripts that each of
them read every chunk file its plan assigns it whole. A reader's report cannot show that it did.
Once every reader of the pull request has reported, run the check once over all of them, with one
`--reader` per agent Step 1b launched and the directory Step 1a wrote, as an absolute path:

```bash
yarn rules:coverage <the absolute path of <scratchpad>/review-<n>/> --pull <n> --corpus rules,focus \
  --reader lead=<agent id> --reader slice-1=<agent id> --reader slice-2=<agent id>
```

Where the test reviewer launched, run the check once more over its own directory,
`<scratchpad>/review-<n>/tests/`, naming each test reader the plan lists:
`--reader tests=<agent id>` and, where the plan has one, `--reader tests-slice-1=<agent id>`, with
`--corpus` naming the corpora written there. Where only the test reviewer launched, that run is the
only one.

`--corpus` names the corpora Step 1a wrote in the directory the check reads, whose plan files the
check reads:

| The checks                         | `--corpus`    |
| ---------------------------------- | ------------- |
| The rules check on, the lenses on  | `rules,focus` |
| The rules check off, the lenses on | `focus`       |
| The rules check on, the lenses off | `rules`       |
| The rules check and the lenses off | `none`        |

A corpus whose call Step 1a did not make for that directory, because its list was empty, is left out
of `--corpus` as a check that is off is.

Under `none` the lead is still named, and the check reads no chunk: it fails a missing transcript, a
compacted one and a launch prompt that names another pull request. Each plan name appears once,
apart from a fresh reader launched on the files an earlier one left unread, which goes in as another
`--reader` under the same name.

The check fails on each of these, and names the reader it found it on:

- **A chunk not read whole**: a file its plan assigns the reader that no whole-file `Read` in its
  transcript covers
- **A compacted reader**: one whose context was compacted, which drops what it read before
- **A missing transcript**: an agent id the session holds no transcript for
- **A reader that is not this review's**: one that belongs to another pull request or another round
- **A plan reader with no agent**: a reader a plan lists that no `--reader` names
- **A reader no plan holds**: a `--reader` name that no plan lists

Discard each failing reader's report, relaunch the reader as a fresh agent with the prompt Step 1b
gave it, wait for its report, and run the check again with the new agent id in the failed one's
place. The relaunched reader's report is the one merged.

A compacted reader is never relaunched on the same chunks, because a fresh reader of the same chunks
compacts again. It is split instead, a slice reader and the lead alike:

1. **Split the reader.** Run the bundler call of Step 1a that wrote the reader's plan again, with
   the same flags and directory, adding `--split` and the reader's name:

   ```bash
   yarn workspace @tooling/agents rules:bundle --split <reader> <the other flags of the call that wrote the plan> \
     --write <the absolute path of the directory that call wrote>
   ```

2. **Launch the readers the split produced.** Each slice reader takes the slice prompt of
   [references/slice-reviewers.md](references/slice-reviewers.md) under the reader name and chunk
   files the new plan prints for it. A lead that shed is relaunched with the prompt Step 1b gave it
   and the `Corpus:` line of the new manifest, and the slice readers it shed to launch in the same
   message.
3. **Run the check again over every reader**, naming the produced readers and leaving out a replaced
   slice, which the check no longer judges since the plan records its replacement. A lead that shed
   keeps its name, so its new agent id takes the compacted one's place.

The bundler writes the chunk files of each reader the split produces and records the replacement in
the plan file. A slice is replaced by two readers that each read half its rules. The lead keeps its
name, its convention part and the code review rule, and every other rule it held moves to slice
readers named after the plan's last slice.

No reader the split kept is relaunched. The split keeps their chunk files and the time their plan
counts from, so the check still counts what they read.

Three outcomes end the review through the stop of
[references/stopped-review.md](references/stopped-review.md), and nothing posts for the pull
request:

- **A lead the bundler refuses to split**: the refusal says that the lead holds no rule that could
  move to a slice, or that it is the lead of a focus or grounded corpus, which is never split. The
  lead is not relaunched, and the review stops at once with the `bare-lead` cause.
- **A reader that fails the check a second time**: a relaunched reader, or a lead that shed, that
  fails again stops the review with the `coverage` cause.
- **A split the bundler refuses at the reader ceiling**: the refusal reads
  `rule-bundle: splitting <reader> would take this plan past the number of readers the review may run, so it is not split.`
  The reader is not relaunched, and the review stops at once with the `reader-ceiling` cause.

Nothing is merged or posted for the pull request until the check passes, and the review procedure's
`Stop` hook holds the turn until it has, or until a stopped review's notice is posted.

### Merge and vet each report

A report that names a short heading count or an unread chunk is a failed reader and is relaunched
alone, checked before the `Head:` comparison, since it carries no `Head:` line. Merge a report only
where its `Head:` line is the pinned head; a reader that reports another commit is relaunched alone
at the pinned head, and the pull request never restarts at Step 1a.

A head that moved after the pin is the check's to rule on, per
[references/base-change.md](references/base-change.md). Under `finish-then-repoint` it changes
nothing in this step: the review finishes at the pinned head, and _Reconcile a Moved Head Before the
Presentation_ in Step 4 carries it to the live one.

In self mode with addressing, each report is vetted as it arrives, as _Fix While the Readers Report_
in `.claude/skills/pr-self-reviewing/SKILL.md` directs:

- **Vet each reader's report as it arrives**, rather than once the last one has, and hand each
  finding that survives to the pull request's writer at once.
- **The unit is a reader's whole report, never part of one.**
- **The finding stays in its set for the compose step**, so the review still posts it.
- **A finding that arrives while the writer works queues for that writer.**
- **Nothing is handed to a writer before the post** under `--no-address` or `--no-comment`, on or on
  another author's pull request.

The slice reviewers' findings and the test reviewer's join the `pr-reviewer`'s as rules findings,
and the duplicates among them fold into one at Step 3.5a's compose step. Then, per pull request:

- **Vet before relaying.** The reviewers researched, and the main context decides what the user
  sees. Read each rule a finding cites, in full, before vetting it, at the head where Step 1a took
  the corpus from the head's checkout, and record how many distinct rules that came to against the
  `--list` count.
- **Put what fails vetting on the leave-out list.** A finding that neither clears the reachable-harm
  bar nor qualifies as latent under the rule's refutation section stays in its set, and joins the
  leave-out list with the reason vetting found. Vetting removes no finding.
- **A record that a design was chosen never fails a finding.** The pull request body, the linked
  issue, a plan, an architecture decision record (ADR), a comment or the author's reply shows that a
  design was chosen, never that it is right, so vetting judges the finding on its merits. A finding
  the record bears on names the record and why the record does not answer it.
- **Read the record for whether the choice is temporary.** Where the record says the design is
  temporary and names the tracked work that replaces it, the finding says so. That fact never
  decides on its own how the finding is presented or what rung it takes, and a temporary choice with
  no tracked replacement is treated as permanent.
- **Do not re-refute what came back judged.** Where the agent's refuters ran, vetting asks a
  different question. A correctness finding that came back with no verdict is the exception under
  `--refute`, and goes through Step 3.5.
- **Vet the report's `## Notes` section as findings are vetted.** Read every entry against the notes
  file, and name a note the section leaves out as unread, never as settled. Each ruling decides the
  note's outcome, which the saved notes file records:
  - **carried**: the note holds, no finding covers it, and the lead's drafted finding for it carries
    it as an item of its own
  - **merged**: a finding of the review already covers the note, and that finding's body gains what
    the note adds
  - **amended**: the note partly holds, so a corrected version is carried or merged
  - **answered**: a question the review investigated, whose answer leaves nothing to post
  - **left out**: the note does not hold, or should not be posted
- **Vet a finding the lead drafted for a note as any other finding.** One that fails vetting makes
  its note left out, and Step 4 puts that outcome to the developer.
- **Keep every table.** Read the report's `Lenses:` line against the focus areas the chunks carried.
  Each focus area is accounted for in one of three ways:
  1. **A table**, built by a `pr-lens-reviewer` or by the `pr-reviewer` itself, as the lenses mode
     set
  2. **Not applicable**, named with the reason the diff gives the area nothing to review
  3. **`❌ not run`** in the closing table, for a focus area with neither, and the user is told
     before the handoff
  - A table built inline under `--lenses=agents` counts as a table only where the report names its
    lens reviewer as having failed twice. Otherwise the area is `❌ not run`.
- **Carry the arithmetic through**, per pull request and per source, never collapsed into a total.
- **Name an agent that failed.** A `pr-reviewer` that errors, returns nothing, or reports it could
  not read the pull request is named as such and offered a re-run. A pull request never falls out of
  the set silently.
- **Relaunch a slice reviewer or the test reviewer that failed.** A `pr-rule-reviewer` that errors
  or returns nothing is relaunched fresh, as a reader the coverage check fails is, and its new agent
  id replaces the old one in the check. One that fails a second time ends the review through the
  stop of [references/stopped-review.md](references/stopped-review.md) with the `report` cause, and
  nothing posts for the pull request.
- **A failed `pr-reviewer` stops the review.** No finding is formed from the correctness source or
  any other source in its place and nothing posts, the user is told, and a re-run is offered once
  the cause clears.

### Keep the Leave-Out List

A review posts every finding it formed, per _A Review Posts Every Finding It Formed_ in
`.rule-library/workflow/code-review.md`. A finding any step would leave out is therefore kept in its
set and written to `<scratchpad>/review-<n>/leave-out.md`, and Step 4 asks the developer about each
entry before anything posts. Each entry carries the finding's `file:line`, its badge, its comment
text or a one-line claim, the set and `id` it sits under, and the reason it would be left out. The
reasons are these:

- **Below the floor**: the severity floor the user set
- **Failed vetting**: the reachable-harm bar, with what vetting found
- **On a left-out path**: a built-in review finding on a path `code-review-left-out.txt` lists
- **Marked by a reviewer**: a finding a `pr-reviewer`, a `pr-rule-reviewer` or a lens reviewer
  returned with a mark, carried with the mark's reason
- **Refuted**: Step 3.5's verdict, with the enforcer the refuter named
- **Overruled**: Step 3.5a's composition, with the rule or lens that overrules it
- **Already raised**: another reviewer's comment that makes the same point, with its link, from Step
  3.6
- **Withheld under a standing approval**: a nit the command would withhold, as _A standing approval
  at posting_ in [references/re-review-round.md](references/re-review-round.md) sets out

Two findings that make the same point within this review are folded into one item that keeps every
point and every source of both. A fold is not a leave-out, so it takes no entry. Two readers'
findings at the same file and line fold at compose into one item where the two share a
classification or their summaries are alike, and the folded item keeps both bodies and sources.

## Step 3.5: Refute the correctness source's findings, when asked

Refutation is off unless the requester passes `--refute` or replies `refute` after Step 4, and this
step does nothing without one of them. A finding that would benefit is one that would be `blocking`,
and in peer mode also a correctness or performance finding at `fix`; a nit, a convention finding and
a style finding never would. With `--refute`, every such finding gets one independent attempt to
kill it before it reaches Step 4.

The `pr-reviewer` refuted its own findings and its lens reviewers'. What remains for the main
context is each eligible correctness draft the triager returned, from the built-in review or a
captured one alike, that is not marked a duplicate of a finding the report carries, and any eligible
finding that came back with no verdict. The refuters run before the compose step, so each verdict
sits on the draft the merge rates. Launch the refuters for them per
[references/refuters.md](references/refuters.md), all in one message, with the prompt, the model and
the effort that file sets, and `files.txt` as the file list each refuter receives. Apply each
verdict as that file's _What a Verdict Becomes_ sets out:

- A refuted finding stays in its set, its body states the enforcer the refuter named, and it joins
  the leave-out list.
- No verdict caps a rung, and a confirmed or latent finding whose refuter found part of the claim
  wrong or named a caveat is revised to what the refuter established and rated again.

Convention, comment-substance and preference findings skip the step, because their grounding is a
quoted rule rather than a mechanism, and vetting already checks that against the rule.

### The Invocation Is the Request for Subagents

**Invoking this skill is the request for the procedure it documents, subagents included.** A
standing instruction that the Agent tool be used only when asked for is satisfied by that
invocation. Three things follow, and none is discretionary:

- **Never stop to raise it.** A review that pauses to ask whether its agents are allowed has spent a
  turn on a question this paragraph already answered.
- **Never turn a part off over how agents are arranged.** A request to run agents flat, not to fork,
  from a pool or under a cap reaches only the agents this skill launches, and the built-in
  `/code-review`, `/security-review` and any external review skill still run and fork as they need,
  per the ground rules.
- **Never spend the disclosure in the review body.** What belongs in a comment is the **epistemic
  status of the claim**, traced by reading or confirmed by a pass that tried to break it, and
  nothing whatever about where that pass ran or why it did not.

**Without `--refute`**, no refuter runs in this step or in any `pr-reviewer`. Every correctness
finding is then presented carrying the word **unrefuted** at the rung the severity grid gives it,
`blocking` included, and the report says plainly that it was not refuted. Never label a finding
confirmed when nothing tried to break it. The same holds for anything else the review could not do:
traced by reading rather than reproduced by a test is one clause and belongs in the comment.

## Step 3.5a: Compose the review

The compose step merges the three parts of each pull request's review (the rules part, the lens part
and the correctness part) into one list of typed items. It runs once the parts have returned and
Step 3.5's refuters have run, and before Step 3.6 audits the earlier comments. The `compose-review`
command writes the composed items to a file, prints the composition, records the `composed` step of
the review, and never posts.

### The three sets

Each part is a JSON list of the typed feedback items `submit-review`'s `--items-file` takes, in the
pull request's scratchpad directory:

- **The rules set**: `rules.json`, the `pr-reviewer`'s own findings and the slice reviewers' and the
  test reviewer's findings, which Step 3's `pr-reviewing:reader-drafts` command wrote with their ids
- **The lens set**: `lenses.json`, the findings the focus areas drew from their tables, which the
  same command wrote with their ids
- **The correctness set**: the drafts Step 3's `feedback-triager` returned, which the same command
  wrote to `correctness.json` from each triager named on a `--triager` flag, carrying Step 3.5's
  verdicts

Every set holds each finding on the leave-out list too, since only the developer's answer in Step 4
takes one out.

An item the developer asked for directly, such as a note on one line with no review behind it, is
written as a typed draft to a file of its own and passed as `--requested-file`, never into the
correctness set. The command marks each such item with the `request` source kind, and gives a
finding or a question the `request` authority, before it joins the correctness part. It is then
rated and rendered as every other draft is, and its Source cell reads `request` rather than naming a
review source. Passing the file alone, with no correctness file, composes a correctness part that
holds only the requested items. The command takes `--requested-file` under every
`--correctness-status` (`returned`, `failed` and `turned-off`), since a requested item is the
developer's own and composes without a returned correctness part.

Read _Weave the developer's pending notes in_ in
[references/re-review-round.md](references/re-review-round.md) when Step 1d wrote a notes file: in
peer mode and in a self-review that does not address, each note enters the composition by the
outcome Step 3 settled for it.

#### A Part That Did Not Return

A part that did not return is written as `[]` and named by its status flag, so the composition
records why it is empty rather than reading it as a clean pass:

| The part    | `turned-off` where                                                                              | `failed` where                               |
| ----------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Rules       | the rules check and the correctness check are both off, and no test reviewer ran                | never, since a failed `pr-reviewer` stops it |
| Lenses      | the lenses are off, or no main focus call was made and only the test reviewer ran               | never, since a failed `pr-reviewer` stops it |
| Correctness | the correctness check is off, or its effort resolved to `skipped`, so no correctness source ran | the built-in review errored twice in Step 3  |

Where only the test reviewer ran, the rules part is passed with its file and
`--rules-status returned`, and the lens and correctness parts with `--lenses-status turned-off` and
`--correctness-status turned-off`. Where the rules check is off and the correctness check is on, the
rules part is passed with `--rules-status returned` too, since the rules set then holds the
`pr-reviewer`'s own correctness findings.

`--defects-source` names the correctness source: `code-review` for the built-in review, the captured
skill's name, or `request` where only the developer's requested items fill the part. A machine-local
skill is named by its kind alone, `third-party`, because outbound text never names a local skill.

#### Lead with a direction-setting finding

Where the review has a direction-setting finding, per the rule's _A Direction-Setting Finding Leads
the Review_, the session writes its lead section as markdown to `<scratchpad>/review-<n>/lead.md`,
which the command takes as `--lead-file`. It then sets `relationToLead` on each draft or item whose
fate the finding decides:

- **`moot-if-adopted`**: the finding no longer applies once the lead ask is adopted
- **`holds-either-way`**: the finding stands whether or not the lead ask is adopted
- **`is-lead`**: the item is the lead's own inline comment, which neither line of ids lists

With a lead file, a finding, a question or a proposal without `relationToLead` counts as holding
either way, and a note without it is listed on neither line. Without one, the command refuses an
item that carries it. The session never types the moot line into an item body: the tooling ends each
moot item's inline comment with "Moot if the lead ask is adopted." and writes the "Moot if adopted"
and "Hold either way" lines of item ids into the review body.

### Run the command

Run the command once per pull request:

```bash
yarn workspace @tooling/agents compose-review --pull-request <n> \
  --rules-file <scratchpad>/review-<n>/rules.json \
  --lenses-file <scratchpad>/review-<n>/lenses.json \
  --correctness-file <scratchpad>/review-<n>/correctness.json \
  --defects-source code-review \
  --requested-file <scratchpad>/review-<n>/requested.json \
  --lead-file <scratchpad>/review-<n>/lead.md \
  --output-file <scratchpad>/review-<n>/composed.json
```

The `--requested-file` line is passed only where a requested item exists, a carried note included,
and the `--lead-file` line only where the review has a direction-setting finding.

A correctness draft the command cannot prove, per _Type the correctness findings_ in Step 3, stops
the run before anything is written: it exits 1 and names each such draft. Dispatch a
`feedback-triager` over the source's output and write the drafts it returns to the correctness file,
or move an item the developer asked for directly to `--requested-file`, then run the command again.

The merge ranks the lens part over the rules part over the correctness part, and interweaves the
three into one list ordered by severity, path and line, so no section of the review belongs to a
source. A finding from a higher part wins a conflict only by the evidence of the finding below it:

- **Same subject**: the two collapse into one item. The more severe of the two stands whole, the
  higher part's item on a tie, and the collapsed item carries both sources and a body that folds in
  the points of both, so the fold leaves no finding out.
- **A contradiction whose failing input survived refutation**: the lower finding posts, and its
  comment states that the higher finding's rule or lens requires the failing behavior.
- **A contradiction whose failing input was refuted**: the lower finding posts labelled refuted, and
  its comment never states that the higher finding's rule or lens requires the failing behavior,
  since the input was shown not to fail.
- **A contradiction that refutation did not settle**: the lower finding is put to the developer.
- **A contradiction with no failing input**: the lower finding is overruled, and joins the leave-out
  list with the rule or lens that overrules it.

A correctness finding is never dropped for lacking a rule.

### Read the composition

The command prints one JSON report, and each of its fields decides one thing the rest of the review
does:

| Field           | What the session does with it                                                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `items`         | Step 4 presents them in this order, numbering the ids `f1`, `f2` and on                                                                                                                                                                                                              |
| `overruled`     | Each joins the leave-out list with the rule or lens that overruled it. One the developer does not confirm leaving out has its `contradicts` relation removed from its part file, and the command runs again, so it posts beside the finding it contradicts                           |
| `needsDecision` | Step 4 puts each to the developer before the hand-off, quoting the rule or lens it contradicts, and the answer decides which is wrong. The losing finding is removed from its part file, and the command runs again, which composes the parts afresh and records the new composition |
| `recorded`      | Where it is `false`, the command exits 3: no session id was set, so nothing recorded the composition. The compose step stays unsettled, and the review-procedure Stop hook holds the review until a run inside a session records it                                                  |
| `event`         | Step 4 reports it as the event the findings derive. It is never passed as `--event`, since `submit-review` derives the event itself and only an event the user named, or the one the mode fixes, is passed                                                                           |
| `isReadyToPost` | While it is `false`, nothing is handed to posting                                                                                                                                                                                                                                    |
| `lead`          | Set where `--lead-file` was passed. Step 4 presents it first, and the file at `itemsFile` carries it beside the items, so `submit-review` posts it at the top of the review body                                                                                                     |
| `itemsFile`     | The hand-off passes it, and the mode's posting gives it to `submit-review` as `--items-file`                                                                                                                                                                                         |

## Step 3.6: Audit the comments you already left

A PR reviewed more than once accumulates the reviewer's own comments, and they go stale the way any
other unchecked claim does: the code moves under them, the author fixes what they asked for, or the
comment was wrong when it was written. Nothing else looks at them, so this step does.

Two limits bind the step:

- **Run it only in the main context, and only after Steps 3 and 3.5 have finished.** Reading what
  you said last time before forming this review anchors it: you find what you already found, and you
  defend what you already claimed. No reviewer agent reads earlier comments for the same reason.
- **Inventory every comment with a fresh call, never from Step 1d's result.** That step read
  metadata only and deliberately read no bodies, and a review that landed during the read is
  precisely what this step exists to catch. Query the reviewing user's comments in all three places
  they live (the pending review, submitted review comments, and issue-level comments), and every
  other reviewer's, by the mechanics in
  [references/gh-pending-reviews.md](../pr-submitting-review/references/gh-pending-reviews.md).

Read [references/earlier-comments.md](references/earlier-comments.md) when the inventory returns any
comment, a pending note of the developer's included. It audits each comment against
`re-review-rounds.md`'s _Comments Already Left Are Maintained, Not Accumulated_, scores a re-review
round's earlier findings, and accounts for every note the review weaves in. Where the inventory
returns none, the step has nothing to audit.

## Step 4: Present, then hand each PR to its mode

Step 4 ends in the hand-off, and the hand-off is not optional. Presenting the findings is the first
half of this step, never the end of the review, and the turn does not end until each pull request
has gone to its mode's skill, as _Handing off_ below sets out. A stopped review is the one
exception, and _The Report of a Stopped Review_ below sets what it gives instead.

Before the presentation, run the check of [references/base-change.md](references/base-change.md)
once more, as _Reconcile a Moved Head Before the Presentation_ below sets out, so the review that is
presented and posts is anchored to the head the pull request holds. That one check serves the
presentation and the hand-off alike, and a post that waited on the developer's answer is checked
again on the answer.

- **Self mode always posts and addresses**, through `pr-self-reviewing`, unless `--no-comment` or
  `--no-address` was named. A review of one nit, or of none, hands off exactly as one of twenty
  does.
- **A review that formed no finding hands off and posts in either mode**, per _A Review With No
  Findings Still Posts_ in `.rule-library/workflow/code-review/review-submission.md`: the composed
  items file carries no item, and `submit-review` renders the body that says so.
- **How weak a finding looks never decides whether to post.** The findings shape what the review
  says, not whether the mode's skill runs.
- **Ending the turn on a question about whether to post is the failure this paragraph exists to
  close.** In self mode the invocation was the instruction, and in peer mode the closing ask belongs
  to `pr-peer-reviewing`, which this skill hands off to rather than anticipating.

```text
Disallowed: the findings are presented and the turn ends on a question about posting.
  "Should I post this nit?"

Correct: the findings are presented and the pull request goes to its mode's skill in the same turn.
  Skill  skill: pr-self-reviewing  args: "<n> <the pinned head, options and findings>"
```

### The Report of a Stopped Review

A stopped review, per [references/stopped-review.md](references/stopped-review.md), formed nothing
to present, so it is neither presented nor handed off. Its report carries three things:

- **That no review was posted** for the pull request, and the cause the stop named
- **A link to the posted notice**, or, where `pr-feedback` failed to post it, that the notice was
  not posted and the error it gave
- **The handoff's slug**, and the line that picks it up, `/pickup-handoff <slug>`

```text
Correct: the report says nothing posted, links the notice and names the pickup.
  "No review was posted for #<n>: slice-2 failed the coverage check a second time. Notice:
   <the notice's link>. Handoff <date>-review-<n>-stopped; pick it up with
   /pickup-handoff <date>-review-<n>-stopped."

Disallowed: the reader is named as not covered, and nobody learns how the review finishes.
  "slice-2 was not covered, so nothing was posted."
```

### Reconcile a Moved Head Before the Presentation

A review runs long enough for the author to push, so the check of
[references/base-change.md](references/base-change.md) gives its verdict before the session presents
anything. Under `unchanged` and `continue-pinned` the presentation follows: the review posts as
pinned, and under `continue-pinned` Step 4's opening line names the reviewed files the base's change
also touches. Under `stop-and-repoint`, which this point reaches only where no interdiff can be
formed, the review follows _Stop and Repoint_ in that reference. Under `finish-then-repoint` the
session carries the finished review to the live head by the steps below, so the presentation, the
asks and the hand-off all describe the live head: it never restarts at Step 1a, never discards a
report and never asks the developer what to do.

The steps take from the verdict what it prints: the files of the delta, which step 3 reconciles and
which step 4's `--delta-file` lists after a rewritten history, the files whose anchors move, which a
repoint moves as _Finish, Then Repoint_ in that reference sets out, and the range the delta round
reads.

1. **Fetch the live head** into `refs/review/<n>` with Step 1a's fetch, and keep the pinned head's
   SHA as the old head.
2. **Compute the interdiff.** Where `git merge-base --is-ancestor <old_head> <live_head>` holds, it
   is `git diff <old_head> <live_head>`. Otherwise the history was rewritten, and it is the
   interdiff of _Compute the interdiff after a rewritten history_ in Step 1a.
3. **Reconcile every item** of the three sets and every Step 3.6 proposal against the interdiff, as
   the table after these steps sets out.
4. **Review the newly changed hunks alone, in a delta round.** Where the live head descends from the
   old head, run `classify-review-files --base <old_head> --head <live_head>` and the bundler over
   its lists, so the range names the delta's files and cuts no path. After a rewritten history, run
   them over the live base and head with `--delta-file <path>`, a file of the paths the interdiff
   names, so every other path is left out as unchanged since the reviewed head.
5. **Launch the delta round's readers.** Launch Step 1b's readers and Step 3's correctness source on
   that range, then check their coverage and vet their findings as Step 3 sets out.
6. **Compose again** over the reconciled sets and the delta round's findings, and run Step 3.6
   against the live head.
7. **Run the check once more.** Where the head moved again, repeat from step 1 with the interdiff
   from the head just reconciled. The presentation carries the live head as the head the review
   posts against.

What the interdiff did to the code an item cites decides what step 3 does with the item:

| The interdiff                                          | What the session does with the item                                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Left the item's code unchanged                         | Repoints it to its path and line at the live head                                         |
| Removed the code, or changed it as the item asked      | Drops it, and the report says why                                                         |
| Changed the code, and the problem the item names stays | Rewrites it against the live code, and passes a correctness item to the triager once more |

Step 4's opening line names both heads, and how many items were repointed, dropped, rewritten and
newly formed. A head that moves while the developer is answering the asks is reconciled again on the
answer, and the delta round's new, rewritten or overruled items are put to the developer through
_Ask Before Leaving a Finding Out_ before the hand-off.

### What every presentation carries

Present the review to the user in the order Step 3.5a composed, which is by severity, in either
mode, after a direction-setting finding where the review has one. Every finding carries at minimum
an id (`f1`, `f2` and on, numbered in that order across every source), its `file:line` and a
severity label (blocking / fix / nit), set by what the finding **costs**, plus the mechanism in a
sentence. A `blocking` or `fix` finding also carries the concrete failure scenario; a finding with
no reachable harm says so in those words. Say separately whether it is repo-enforced or
preference-only; `blocking` is reserved for the former.

The rest of the presentation follows these requirements:

- **Present a direction-setting finding first**, before every other finding, in full with its
  evidence and the options it leaves the author, per the rule's _A Direction-Setting Finding Leads
  the Review_. List by id the findings it would make moot if adopted and the ones that hold either
  way, and present and post the rest of the review in full.
- **Take the moot and hold-either-way ids from each item's `relationToLead`.** The tooling adds the
  moot note to each moot item's comment, so the session adds none by hand.
- **Carry into the review a question or study the developer asked the review to answer about the
  pull request's approach**: as the direction-setting finding where adopting the answer would change
  the direction of most of the pull request, and as an ordinary finding where it would not, never
  only in this reply.
- **Watch the distribution before presenting.** A review whose findings are nearly all one rung has
  usually rated them on authority rather than on cost: the failure that produced this rule was eight
  of ten findings badged at the lowest rung while the review requested changes.
- **Present every finding the pass formed**, per the rule's _A Review Posts Every Finding It
  Formed_, those on the leave-out list included, each marked with the reason it would be left out.
- **Show the sweep tables with the findings**, collapsed to the rows that carry a finding plus a
  count of the rows that did not. They are the evidence each lens ran, and they are for the user
  alone: the posted body carries only the closing considered table.
- **Open the correctness section with the arithmetic** (raised, confirmed, latent, refuted,
  contested, unrefuted, overruled), split by source: the `pr-reviewer`'s own pass, its lens
  reviewers and the correctness source, with that source's findings that claimed no failure on a
  line of their own. Present a contested finding with the blocker that stopped its refuter, and a
  latent one as fragility, never as a bug, with the edit that would break it.
- **Name every overruled finding** with the rule or lens that overruled it, and say it posts unless
  the developer confirms leaving it out.
- **Never compose an item of kind `proposal`**: a larger rethink the agents report is presented as a
  proposal candidate, apart from the findings, and only `pr-peer-reviewing` writes one, on the
  user's word.
- **Put every `needsDecision` finding to the developer before the hand-off**, quoting the rule or
  lens it contradicts and its failing input, and let the answer decide which of the two is wrong.
  The hand-off waits for the answers, in either mode.
- **Carry a notes section in peer mode and in a self-review that does not address**, listing every
  one of the developer's pending notes, and in the self-review every submitted comment of the
  author's, with its id, its kind, its outcome and the finding that carries it, or why none does,
  beside the path of the saved notes file.
- **In peer mode, list every amended, answered and left-out note in the notes section**, because
  each changes or drops the developer's words. Give each one the evidence, what the investigation
  found and a recommendation. `pr-peer-reviewing` puts the question to the developer in its
  discussion, without holding the hand-off, and a note waiting on that answer stands on the pending
  review and holds the post.
- **Open the review with a single line stating the resolved grid from `checks.json`**, before the
  findings and whatever decided it: "Rules check on (test files: triggered), lenses inline (test
  files: triggered), correctness check on (test files: all), refutation off." The line then names
  each cell that fell back from `'ask'`, as having fallen back and never as the developer's choice,
  and any other option that was not the default, such as "floor at fix". A reader who sees findings
  without that line is entitled to assume a full pass ran.
- **Name in the same line a corpus Step 1a bundled from a starting checkout that does not hold the
  head**, with the reason, a worktree Step 1a could not remove and focus areas Step 1a ran inline
  against the lenses mode.
- **Carry the lines of `summary.txt` in the opening line**, such as "3 test files: 2 triggered
  (marked, other); read by rules 2, lenses 2, correctness 3" and "4 generated files left out", and
  say that the built-in review was told what to leave out, with the count of its findings on a
  left-out path, each of which is on the leave-out list.
- **Where no refuter ran, close the presentation with a note** naming, by id, the findings that
  would benefit from one, in words such as "type `refute` if you want refutation for these items, or
  `refute` with the ids of just some of them, such as `refute f2 f5`." The note never blocks
  submission or posting, and a reply to it runs as _Refuting findings after the presentation_ sets
  out.

Four options change what the presentation reports:

- **Severity floor** removes no finding. Each finding below the floor is presented on the leave-out
  list, and posts unless the developer confirms leaving it out.
- **No refutation**, the default, puts `unrefuted` on every correctness finding, leaves its rung
  uncapped, and replaces the arithmetic with a statement that the pass did not run.
- **The rules check off** means no convention findings exist to present. Say that, rather than
  letting their absence read as compliance.
- **The correctness check off** means no correctness findings exist to present. Say that, rather
  than letting their absence read as a clean pass.

On a re-review round, open with Step 3.6's scoreboard (one line per earlier finding: who raised it,
where, and applied / partial / open) before any per-comment proposal, and present Step 3.6's
proposals as their own short section after the new findings. Say how many comments were inspected
and how many were left alone.

### Ask Before Leaving a Finding Out

Where the leave-out list Step 3 keeps holds any entry, put the list to the developer before the
hand-off, in either mode, as `needsDecision` findings are put. This question is about which findings
post, never whether the review posts, so it is not the question about posting that this step rules
out. The ask follows these requirements:

- **Show every entry whole**: its `file:line`, its badge, its comment text or a one-line claim where
  the text is long, and why it would be left out, numbered in the reply's text.
- **Ask in one sentence which to leave out, which to post as it is and which to post flagged**, and
  say that every entry the answer does not name posts as it is.
- **The developer's answer decides each entry.** An answer that names no entry, or no answer, leaves
  every entry in, posted as it is. An answer to post everything and flag the questionable ones, or
  the like, flags every entry on the list.
- **Where nobody can be asked**, as in a run with no developer at the terminal, every entry posts
  flagged, and the report names each.
- **Remove each entry the developer confirms leaving out** from its part file, and run Step 3.5a's
  command again, so the composed items file carries the answer.
- **Flag each entry to post flagged**: set its `questionable` field in its part file to the reason
  it was on the leave-out list, keeping the draft's kind, anchor and sources as they are, and run
  Step 3.5a's command again. `submit-review` renders the field as a `**Questionable:** <reason>`
  line under the item's badge line.
- **Clear the entries that stay in**: an overruled finding loses its `contradicts` relation, as
  _Read the composition_ sets out, and a finding already raised by another reviewer moves out of its
  part file into a reply on their thread, which the mode's skill posts after the review.
- **Hand the confirmed and the flagged entries to the mode's skill**, which names each one in the
  reply that posts, by `file:line` and claim, the flagged beside the ones left out.

The hand-off waits for the answer. A later reply that counts what was left out is never the way to
leave one out.

### Handing off

Each pull request then goes to its mode's skill, through the Skill tool, with everything this skill
resolved and formed: the pull request, the pinned head, the options, the path of Step 3.5a's
composed items file, the event the composition derived, the direction-setting finding with the ids
it would make moot and the ids that hold either way, the tables, the themes, what was done well,
Step 3.6's proposals, the findings the developer confirmed leaving out and the ones posting flagged,
the replies on other reviewers' threads and, in peer mode and in a self-review that does not
address, the notes record (the path of the saved notes file, with each note's kind, its outcome and
the item that carries it). The composed items file is what the mode's posting hands to
`submit-review` as `--items-file`, narrowed to the findings the user approved where the mode asks
and keeping its `{ items, lead }` shape where it has a lead, so no finding is posted through the
GitHub MCP review tools or rendered by hand.

- **Peer mode**: `pr-peer-reviewing`, which presents the findings as discussion, closes with the
  selectable ask where no action was named, and posts. It settles the notes still waiting on the
  developer, and reads the pending review once more immediately before `submit-review` runs, so no
  note stands unaccounted at the post.
- **Self mode**: `pr-self-reviewing`, which posts the findings as an inline comment review, then
  addresses them through `pr-addressing --self`, pushes and replies, and verifies where `--verify`
  is given or the check config's setting says so and `--no-verify` is not, as its flags allow.

Several PRs never reach this step in one session, because `pr-managing` gives each stream its own
session, and each session presents the findings of its one pull request, which stay per pull request
and are never merged into one list.

### Refuting findings after the presentation

A requester who reads the closing note can ask for refutation then, since the ids exist only once
the findings are presented. A reply of `refute` covers every finding the note named, and `refute`
with ids, such as `refute f2 f5`, covers those findings alone. The reply runs Step 3.5 for those
findings in the main context, whatever source formed them, applies each verdict as that step sets
out, and runs Step 3.5a again so the composed items file carries the verdicts. Present those
findings again with their verdicts and the refutation arithmetic for them, and change nothing else:
every other finding, the options and the mode's progress stay as they were.

## The Parallel Flags

The skill takes three flags that set how the units of its run are scheduled. Each outranks the
`review.parallel` group of `pr-workflow.config.mts` for that run alone, and the skill passes each
flag the request named to `pr-managing:plan`, which schedules the run's units as
`.claude/skills/pr-managing/references/operation-plan.md` sets out. A request that resolves to
several pull requests carries the flags to `pr-managing` with it:

| Flag                      | What it sets                                     |
| ------------------------- | ------------------------------------------------ |
| `--parallel <mode>`       | The mode: `auto`, `sessions`, `agents` or `pool` |
| `--max-subagents <count>` | The subagent cap the run's units count against   |
| `--max-sessions <count>`  | The session cap under the `sessions` mode        |

A unit of the run starts a background session only under `--parallel sessions`, or where the review
config's `parallel.mode` is `sessions`.
