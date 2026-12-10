---
name: pr-feedback
description: >-
  Post a reply, a batch of thread replies, a conversation comment or an edit on a pull request
  through the recorded posting route, with the body written exactly as given and the hidden
  agent-reply marker added. Use when a skill or the developer says "reply to the thread", "comment
  on the pull request", "edit that comment", or invokes /pr-feedback. It formats and posts nothing
  else: it rewrites a review's body but never creates or submits a review, it never posts a review
  comment, a thread resolution or a reaction, and it never composes the body.
argument-hint: '<reply|reply-batch|comment|edit> --pull-request <number> --body-file <path>'
---

# Posting a Reply, a Comment or an Edit

The `pr-feedback` command posts a write on a pull request through the posting route, or, under
`reply-batch`, several thread replies in one call, each a write of its own. The route records the
write in the pull request's review ledger before the call and its outcome after it, so the
review-write gate can tell a write the pipeline made from any other. The commands are format-only:
the body goes out as written with the hidden agent-reply marker appended, and a command comment (a
body such as `/reviewing`, which tooling on GitHub acts on) and a review's rewritten body go out
exactly as written, with no marker. The command never writes the body, never classifies or
deduplicates feedback, and never posts a review.

## 1. Run the Posting Command

Each command takes the pull request's number, and the body as `--body-file` or `--body`, except
`reply-batch`, which takes its bodies from `--batch-file`:

```bash
yarn workspace @tooling/agents pr-feedback reply --pull-request 12 --comment 3401 --body-file reply.md
yarn workspace @tooling/agents pr-feedback reply-batch --pull-request 12 --batch-file replies.json
yarn workspace @tooling/agents pr-feedback comment --pull-request 12 --body-file note.md
yarn workspace @tooling/agents pr-feedback edit --pull-request 12 --comment 3401 --kind review --body-file reply.md
yarn workspace @tooling/agents pr-feedback edit --pull-request 12 --review 5120 --body-file body.md
```

The commands differ in what they post and in the flags they take:

| Command       | Posts                                                  | Flags it takes                                                       |
| ------------- | ------------------------------------------------------ | -------------------------------------------------------------------- |
| `reply`       | A reply on the review thread of a comment              | `--pull-request`, `--comment`                                        |
| `reply-batch` | A reply on each thread a batch file names, in order    | `--pull-request`, `--batch-file`                                     |
| `comment`     | A comment on the pull request's conversation           | `--pull-request`                                                     |
| `edit`        | An edit of one comment's body, or of one review's body | `--pull-request`, and `--comment` with `--kind`, or `--review` alone |

- **Give the body as `--body <text>` or `--body-file <path>`, never both.** `--body-file -` reads
  the body from standard input, which keeps a multi-line body out of the shell's quoting.
- **`--comment` is the id of the review comment a reply answers, or of the comment an edit
  changes.** `.claude/skills/pr-feedback/references/gh-review-replies.md` tells that numeric id
  apart from a thread's node id, and shows where a caller answering a review finds it.
- **`--batch-file <path>` is a JSON array of one `{ "commentId": <id>, "body": "<reply>" }` per
  thread**, each `commentId` the numeric id of the thread's first comment; `-` reads it from
  standard input. A malformed file, or an entry with an empty body, is refused before anything
  posts. Each entry posts through the recorded route as a single reply does, in the file's order.
- **`reply-batch` stops at the first refusal or failure.** It prints the line of each reply that
  landed, writes the entry that stopped it, how many landed before it and the reason to standard
  error, and exits 1. Read the refusal in section 2, then send only the entries from that one on.
- **`--kind review` or `--kind issue` names which comment an edit changes.** The two kinds number
  their comments separately, so an id alone does not say which comment it is.
- **`--review <id>` names the review whose body an edit rewrites**, in place of `--comment` and
  `--kind`. The review must be one of the signed-in account's own. The command prints `<id> changed`
  or `<id> unchanged`, and a rerun after an unknown outcome is safe without `--confirmed-absent`,
  because GitHub sets a review's body the same way each time.
- **`--repository <owner>/<name>` overrides the repository** the checkout's `origin` remote names.
- **`--confirmed-absent` lets the command post where the ledger cannot rule out a duplicate**: after
  an unknown outcome, and for a reply or a comment while the ledger is newer, unreadable or
  quarantined. Pass it only after checking the pull request and finding that the write is not there.
- **A pull request's ledger stays quarantined once a corrupt ledger file has been moved aside**,
  because a persisted marker records the move. From then on, every reply or conversation comment on
  that pull request is refused without `--confirmed-absent`, while edits and command comments still
  post. Nothing clears the marker automatically: the `clear-ledger-quarantine` command of the
  `pr-submitting-review` skill clears it, once the developer has checked on the pull request what is
  already posted.
- **Post a reply, a comment or an edit only where the developer or the calling skill asked for that
  write.**

## 2. Read the Posting Result

On success the command prints the created comment's id and URL and exits 0. A usage error (an
unknown command, a missing or doubled body, a flag the command does not take) exits 2, and every
other refusal exits 1 with its reason on standard error. The refusals mean the following:

| Refusal                    | Meaning                                                                        | Next step                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Already posted             | The ledger records this exact write as posted                                  | Post nothing: it would duplicate the write                                                                                         |
| Outcome unknown            | An earlier attempt ended with no result                                        | Check the pull request: post nothing if the earlier post is there, or run the command again with `--confirmed-absent` if it is not |
| Write not identified       | The flags name no repository, pull request or comment in full                  | Correct the flags and run the command again                                                                                        |
| Write failed               | `gh` did not start, or GitHub refused the write                                | Read the reason and run the command again; where the reason names GitHub's secondary rate limit, wait the time it gives first      |
| Write not verifiable       | A reply or a comment met a newer, unreadable or quarantined ledger             | Check the pull request: post nothing if the write is there, or run the command again with `--confirmed-absent` if it is not        |
| Target edited since posted | The comment an edit changes was changed on GitHub after this tooling posted it | Do not overwrite it: reply to it or ask its author. `--confirmed-absent` does not lift this refusal                                |
| Edit target not readable   | Reading the comment an edit changes failed, so nothing was posted              | Fix the cause the message gives and run the command again                                                                          |
| Posted but not recorded    | GitHub created the comment and the ledger save then failed                     | Use the id printed on standard output, post nothing                                                                                |
| Review not the viewer's    | The review an edit names is not one of the signed-in account's reviews         | Post nothing: only the account's own review body is rewritten here                                                                 |
| Review edited since posted | The review's body was changed on GitHub after this tooling posted it           | Do not overwrite it: report it to the developer with the body it now holds                                                         |

The command retries an unknown outcome only with `--confirmed-absent`, which the caller passes after
checking the pull request: the earlier attempt may be on the pull request already, and a second post
would put a duplicate beside it.

## 3. Reconcile a Duplicate After a Post

After any post this command makes, a session that finds the same write now standing twice on the
pull request reconciles the duplicate in the same turn, without asking, per
`.rule-library/workflow/duplicate-posts.md`. It runs the `repair-duplicates` command of the
`pr-submitting-review` skill, never a hand-run `gh` call or an MCP tool, and names in the reply what
was deleted or rewritten to a pointer:

```bash
yarn workspace @tooling/agents repair-duplicates --pull-request 12 --dry-run
yarn workspace @tooling/agents repair-duplicates --pull-request 12
```

The command compares exact bodies only, so the same point posted twice in different words is the
session's to repair on its own later copy through `edit`, or to report. A repair that fails is put
to the developer with the facts its line names.
