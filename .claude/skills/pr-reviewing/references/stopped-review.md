# A Stopped Review

A stopped review is a review that ends with a reader still owed, so no review is posted for the pull
request. The stop tells the pull request that the review stopped, and saves what a fresh session
needs to finish the review without launching again the readers that reported. This page sets when a
review stops, how the session stops it, and how a fresh session finishes it.

## What Stops a Review

A review stops for one of four causes, each named to the stop command by its `--cause` value:

1. **`coverage`**: a reader fails the check of _Check That Every Reader Read Its Chunks_ in Step 3
   of [SKILL.md](../SKILL.md) a second time, a relaunched reader and a lead that shed its rules
   included
2. **`bare-lead`**: the lead compacted, and the bundler refused `--split` for it, either because it
   holds no rule that could move to a slice reader or because it is the lead of a focus or grounded
   corpus, which is never split
3. **`reader-ceiling`**: a reader compacted, and the bundler refused `--split` for it with
   `rule-bundle: splitting <reader> would take this plan past the number of readers the review may run, so it is not split.`
4. **`report`**: a reader failed to report a second time, as _A Failed Reader_ in
   [slice-reviewers.md](slice-reviewers.md) sets out; the readers that failed to report are the ones
   `--failed` names, together with any reader whose agent only narrated

Each cause ends the review with nothing posted for the pull request: no report is merged, no review
is composed and nothing is submitted. The stop below is the one way such a review ends, so a review
never ends with nobody told.

## Stopping a Review

The session stops a review in four steps, in order:

1. **Save the correctness source's text.** Where the correctness source has returned, write its
   returned text to a file in the review directory, such as
   `<scratchpad>/review-<n>/correctness.md`. Where it has not returned, save nothing.
2. **Run the stop command** over the directory of the coverage check that the reader failed:

   ```bash
   yarn workspace @tooling/agents pr-reviewing:stop-review <the absolute path of <scratchpad>/review-<n>/> \
     --pull <n> --head <the full pinned head> --cause <coverage | bare-lead | reader-ceiling | report> \
     --corpus rules,focus --reader lead=<agent id> --reader slice-1=<agent id> \
     --correctness <the file of step 1>
   ```

3. **Post the notice** with the `pr-feedback comment` call the command prints, which names the
   notice file as `--body-file`:

   ```bash
   yarn workspace @tooling/agents pr-feedback comment --pull-request <n> \
     --body-file <the review directory>/stopped-review-notice.md
   ```

4. **Give the report** that _The Report of a Stopped Review_ in Step 4 of [SKILL.md](../SKILL.md)
   sets out.

### The Stop Command's Flags

The stop command takes the review directory as its argument, and these flags:

- **`--pull <number>`**: the pull request whose review stopped
- **`--head <sha>`**: the full 40-character head the review was pinned to
- **`--cause <cause>`**: `coverage`, `bare-lead`, `reader-ceiling` or `report`
- **`--corpus <list>`**: the corpora written as chunk files in the directory, as one comma-separated
  list in the form `rules:coverage` takes (`--corpus rules,focus`), named once and left out where
  none was written
- **`--reader <name=agentId>`**: each reader and the agent that read under it, given once per
  reader, in the form the coverage check takes
- **`--failed <names>`**: a comma-separated list of the readers whose report the session judged bad
  although the coverage check found one, left out where none; each is recorded as owed with no
  report, and a name that is no reader of the review is refused
- **`--correctness <path>`**: the file of step 1, left out where the correctness source has not
  returned

At least one `--corpus` or `--reader` is required. The command refuses, writes nothing and exits 1
where `CLAUDE_CODE_SESSION_ID` is unset, where the `--correctness` file does not exist, and where
every reader is covered and has reported, since such a review has not stopped.

### What the Stop Command Writes

The stop command asks the coverage check which readers reported and which are owed, then writes four
things and records `ReviewStopped` in the session's review procedure log:

| What             | Where                                          | What it holds                                                                  |
| ---------------- | ---------------------------------------------- | ------------------------------------------------------------------------------ |
| The record       | `stopped-review.json` in the review directory  | The pull request, the pinned head, the cause, the corpora and each reader      |
| The notice       | `stopped-review-notice.md` there               | The text the pull request is told                                              |
| The reader files | `stopped-review/` there                        | Each reported reader's last report, and each launched owed reader's prompt     |
| The handoff      | `<main checkout>/.store/.data.local/handoffs/` | The finish below, under the slug `<date>-review-<n>-stopped` or a numbered one |

The record also holds the stopping session's whole list of reader sessions, the time of the stop and
the correctness file, or null where none was saved. The list carries the sessions of every earlier
stop, so a review stopped and resumed more than once still finds the readers of each of them. For
each reader it holds the name, whether the reader reported or is owed, and the reasons it is owed. A
reported reader's entry holds its agent id and its report file. An owed reader's entry holds its
launch, which is one of three: a recorded prompt with its file and the agent id where one was named,
an agent that ran with no prompt recorded, or no agent and no prompt.

The notice says that the review stopped and that no review was posted. It names each owed reader in
plain words with its reason, the short pinned head and how many readers reported, and says that a
handoff on the reviewer's machine finishes the review. It names no path, no agent id and no session
id, since a gitignored path never goes into outbound prose and the ids mean nothing to a reader of
the pull request.

The handoff takes the shape `.claude/skills/handoff/SKILL.md` defines and names the checkout, the
branch and the worktree of the stopping session. Its Next list gives the finish with each owed
reader's name, agent type and prompt file. The command prints each file it wrote, the handoff's slug
and the `pr-feedback` call.

### The Notice Holds the Session

The review procedure's `Stop` hook holds the session until the notice is posted, naming the pull
request and the `pr-feedback` call, and the posted notice closes the review. Where `pr-feedback`
fails to post it, the report says that the notice was not posted. The notice is a conversation
comment rather than a review, so it posts on a draft and on another author's pull request alike.

The `/reviewing` claim stays on the pull request after a stop. The notice below it says that the
review stopped, and the finish reuses the claim rather than posting another.

### A Stop in a Run of Several Pull Requests

A stop names one pull request. In a run of several, the other pull requests of the run go on, and
each stopped one has its own record, notice and handoff.

## Finishing a Stopped Review

A fresh session finishes a stopped review from its handoff, and launches only the readers still
owed. It enters at this section, never at Step 0, and takes these steps in order:

1. **Pick up the handoff** with the `pickup-handoff` skill, as `/pickup-handoff <slug>`.
2. **Resume the review** with the command the handoff names:

   ```bash
   yarn workspace @tooling/agents pr-reviewing:resume-review <the review directory> --pull <n>
   ```

   It reads the record, compares the pinned head with the pull request's live head, and checks that
   every plan file of the record's corpora is still in the directory. It then records the resumption
   in the session's review procedure log, and prints each reported reader as `name=agentId` with its
   report file, each owed reader with its agent type and prompt file, a line saying whether the
   correctness source's text was saved, was saved to a file that is now gone, or was never saved,
   and the coverage call to run.

3. **Start a new round on a refusal.** The command refuses where the head moved, a plan file is gone
   or the directory holds another pull request's stop, and the review then starts again as a new
   round from Step 0 of [SKILL.md](../SKILL.md).
4. **Put the handoff's Open Decisions entry to the developer** before a compacted lead is launched.
   The entry says that relaunching the lead as it is can compact again and that reviewing the diff
   in passes starts a new round, and the lead launches only on the answer that relaunches it.
5. **Launch only the owed readers**, each as the agent type the command printed, and from its prompt
   file where its prompt was recorded. An owed reader with no prompt file, whether its agent ran
   with no prompt recorded or no agent ran at all, takes a prompt written as Step 1b writes a
   reader's. A reader that reported is never launched again.
6. **Run the coverage check** the command printed, which names every reader, reported and
   relaunched, as `name=agentId`, with each relaunched reader's agent id in place of `<agentId>`.
7. **Carry on from _Merge and vet each report_** in Step 3, reading each reported reader's report
   from its report file.
8. **Read the correctness source's text from its file**, and type it as Step 3 types a returned
   text, or run the correctness source where the record holds none or its saved file is gone.
9. **Compose and post** as any review does, from Step 3.5a through Step 4.

The coverage check, `pr-reviewing:reader-drafts` and the compose command read the transcripts of the
stopping session as well as this one, because the resumption names that session in the review
procedure log, and the resumption logs each session of the record's list. None of them takes a flag
for it.
