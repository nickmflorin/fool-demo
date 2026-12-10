---
name: pr-surveying
description: >-
  Report, in one table, the open pull requests waiting on the developer for a re-review: every open
  pull request by another author on which the developer's latest review requested changes or was an
  approval since dismissed, with the commits since that review, the author's replies on the
  developer's threads, how many replies declined, deferred or only partly did what was asked, and
  whether it is ready for a re-review. Use when the developer says "which PRs need my re-review",
  "what did the author address", "what changes did I request that are open", "check the PRs I
  requested changes on", "is anything waiting on me", or invokes /pr-surveying. It only reads and
  reports: it never reviews, approves, replies, resolves a thread, watches or changes a pull
  request. Starting the re-reviews is pr-managing with --reviewed, or pr-reviewing for one.
argument-hint: '[<author-login>]'
---

# Surveying Pull Requests for a Re-Review

This skill answers one question: of the pull requests the developer reviewed, which has its author
answered, so that it waits on a re-review. It runs one command, prints one table, and changes
nothing. It runs no `pr-attention check`, because it changes no pull request.

The skill takes one argument, `<author-login>`, which narrows the survey to one author's pull
requests and is passed to the command as `--author`. Without it the survey covers every author.

## 1. Run the Survey

Run the command once and read what it prints:

```bash
yarn workspace @tooling/agents pr-surveying:rereviews [--author <author-login>]
```

The command prints three parts, each left out where it would be empty:

1. **The table**: one row per queued pull request, most ready first, with every column of the
   report's table but the last, each commit since the review listed by its subject
2. **The verdict lines**: one line per queued pull request with its verdict and the label beside it,
   then one line per pull request the command skipped, with the reason
3. **The answered threads**: for each of the reviewer's threads the author answered, its pull
   request, its file and line, what the reviewer asked, and the author's latest reply

The skill makes no GitHub read of its own, so every figure in the report comes from this output.
Where the developer wants the whole document, with every thread answered or not, the command writes
it as JSON to a file with `--document <path>`; `--json` prints the same document in place of the
table.

## 2. Read Each Reply

For every thread the command lists as answered, read the author's reply as exactly one of these:

- **Fixed**: the author did what the thread asked
- **Declined**: the author says no
- **Deferred**: the author moves the work to another change or an issue
- **Partial**: the author fixed it with a stated deviation, or left part undone
- **Moot**: the code the thread sat on was reverted or removed

The reading informs the report and never overrides the command's verdict.

## 3. Report

Print the command's table with one column added, the last, filled from the reading of each reply.
The table has one row per pull request, most ready first, with these columns:

| Column                        | Holds                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------- |
| PR                            | The number and the title                                                     |
| Author                        | The author's login                                                           |
| Draft                         | Whether the pull request is a draft                                          |
| Review on                     | `head` where the review covers the latest commit, otherwise the short sha    |
| Commits since                 | The count and each subject, or `rewritten` where the reviewed commit is gone |
| Author replied                | The reviewer's threads the author answered, over the total                   |
| Declined / deferred / partial | The answered threads not fully fixed, split by kind, with moot counted apart |

Below the table, print the command's verdict lines, one per pull request with its verdict and the
reason. The command prints a label beside each verdict, and the skill writes the label it read and
names no verdict of its own. Then print one line per declined, deferred or partial thread, naming
what was not done. End with the count of pull requests that are ready for a re-review, and name
every pull request the command skipped with the reason it gave.

## 4. What the Skill Never Does

- It never reviews, approves or requests changes.
- It never replies to a thread or resolves one.
- It never commits or pushes.
- It never polls, because a run reports the state at that moment.
