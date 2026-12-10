# Slice Reviewers

A slice reviewer is a `pr-rule-reviewer` agent that reviews a pull request against one slice of a
rules corpus too large for one reader. Step 1a's rules plan splits such a corpus into a lead and
slices, Step 1b launches one slice reviewer per slice beside the lead `pr-reviewer`, and Step 3
checks that each read its chunks before merging its findings. Its standing instructions are
`.claude/agents/pr-rule-reviewer.md`; this page sets what the session sends it and what the session
does with what comes back. The test reviewer's prompt is in the skill, in Step 1b, and a
`tests-slice-<n>` reader of a split test rules corpus takes the slice prompt below, with the changes
_A Test Slice's Prompt_ sets out.

## The Slice Reviewer's Prompt

The prompt carries only what differs per launch, in the shape the lead's prompt in Step 1b takes:

- **It opens on the line `Pull request: #<n>`**, with nothing before it, since the review procedure
  reads the pull request a launch belongs to from that line.
- **Its `Reader:` line is the slice's name in the plan**, `slice-<s>`, and its `Corpus:` line names
  the corpus directory as an absolute path, the slice's own chunk files and the slice's heading
  count, all as the plan printed them under that reader.
- **It lists the files the slice reads**, pasted whole from the `paths` of the slice's entry in the
  rules plan, or from the entry's `pathsByPullRequest` item for the pull request under review where
  the plan serves several. The slice reviewer reads the diff of those files and no other file's.
- **It names no focus chunk**, since the focus plan's one reader is the lead, and no lead chunk.
- **It mentions no earlier run, no earlier reviewer and no context pressure**, a relaunch included.
- **Its `Checks:` line states the resolved grid**, in the form Step 1b gives, and its `Options:`
  line carries the other options Step 0 resolved.

```text
Pull request: #<n> "<title>" by <author>
Reader: slice-<s>
Mode: <peer | self>
Checks: rules <on | off> · lenses <inline | agents | off> · correctness <on | off> · refutation <on | off>
Options: <the other options Step 0 resolved, as values, or the single word defaults>
Checkout: <the absolute path of the checkout this session runs in>
Head: <head_sha>
Base: <base_sha>
Range: <the range Step 1a settled>
Round: <first | follow-up since <last_reviewed_sha> | rewritten since <last_reviewed_sha>>
Corpus: <the absolute path of <scratchpad>/review-<n>/>, rules-<first>.md to rules-<last>.md
        (<count> rule headings)

Files your rules govern:

<the slice's paths, pasted whole>

Files the pull request changes:

<the changed-file list, pasted whole>
```

One slice reviewer is launched per slice, and it reviews the files its rules govern. The
changed-file list beside them is context, never its scope. A slice's chunk files are never handed to
a second reviewer over a part of the files, so each chunk is read once in a review.

### A Test Slice's Prompt

A `tests-slice-<n>` reader takes the prompt above with three changes:

- **Its `Reader:` line is `tests-slice-<n>`**, as the test rules plan names it
- **Its `Corpus:` line names the `tests/` corpus directory**, with the slice's own chunk files
- **Its file list is the slice's `paths`**, under the heading `Files your rules govern:`, with
  `rules-test-files.txt` pasted beside it as context

## The Slice Reviewer's Report

The report is data for the session, in five parts:

1. **`Head:`** on its first line, naming the commit the reviewer reviewed, with the heading count it
   verified on the next
2. **`## Findings`**: one heading per finding, each with its `file:line`, its rung and badge, its
   authority, its mechanism, its source (the reader name) and the rule it rests on, with a draft
   comment body
3. **`## Proposal candidates`**: each larger rethink the slice's rules point to, with what it would
   change and how far it reaches
4. **`## Uncertain`**: each file or rule the reviewer could not settle, with what stopped it
5. **`## Drafts`**: one fenced `json` block restating each finding as a typed draft in its `rules`
   list, which Step 3's `pr-reviewing:reader-drafts` command writes into the rules set

The session acts on each part in Step 3:

- **A report that returns a short heading count, or an unreadable chunk, and nothing else is a
  failed reader**, handled as the subsection on a failed reader below sets out.
- **A reader whose report carries a `Head:` line that is not the pinned head is relaunched alone at
  the pinned head**, as any reviewer is, and the pull request never restarts at Step 1a.
- **Its findings are rules findings**: they join the `pr-reviewer`'s in the rules set, after Step
  3's vetting, and a finding two reviewers both raise folds into one at Step 3.5a's compose step.
- **Its findings are never refuted in Step 3.5**, since each is a convention finding grounded in a
  quoted rule.
- **Its proposal candidates join the lead's**, a rethink the lead also reported folded into one, and
  are presented apart from the findings, never composed as an item of kind `proposal`.

### A Failed Reader

A report that returns a short heading count, or an unreadable chunk, and nothing else is a failed
reader. It carries no `Head:` line, so it is checked before the `Head:` comparison. Discard the
report, launch a fresh slice reviewer with the same prompt, put its agent id in the failed one's
place in the coverage check, and merge its report instead. A reader that fails to report a second
time ends the review through the stop of [stopped-review.md](stopped-review.md) with the `report`
cause, and nothing posts for the pull request.

### A Compacted Reader

A reader whose context was compacted fails the coverage check, and a fresh reader of the same chunks
would compact again, so the reader is split rather than relaunched. A slice reviewer's slice is
split in two:

```bash
yarn workspace @tooling/agents rules:bundle --split slice-<s> <the other flags of the call that wrote the plan> \
  --write <the absolute path of the directory that call wrote>
```

The bundler replaces the slice with two readers that each read half its rules, and records the
replacement in the plan file. Launch the two in its place, each with the prompt above under the
reader name and chunk files the new plan prints for it, and name both to the coverage check, which
judges no replaced reader.

A compacted lead is split as a slice is, with `--split` and the lead's name: it keeps its name, its
convention part and the code review rule, and slice readers take every other rule it held. Each of
those slice readers takes the prompt above. No reader the split kept is relaunched, since the split
keeps its chunk files. _Check That Every Reader Read Its Chunks_ in Step 3 of
[SKILL.md](../SKILL.md) sets out the steps for a slice and a lead alike, and what ends the review
where the lead holds nothing to shed.
