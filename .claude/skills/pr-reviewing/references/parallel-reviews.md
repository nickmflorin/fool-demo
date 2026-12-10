# Several Reviews in One Session

`pr-managing` plans the reviews of several pull requests, and its plan can run them inside the
session that dispatches them, in place of one background session each. This page sets what that
session does under the plan's two in-session shapes, `agents` and `pool`, and how it keeps the
running subagents at or under the plan's cap. Under the third shape, `sessions`, every review runs
this skill unchanged in a session of its own, and this page does not reach it.

## What the Two In-Session Shapes Share

Under both shapes the dispatching session holds every review's state and is the only context that
touches GitHub:

- **Steps 0 to 1d and Step 1a run in the session, once per pull request, before the plan is made**:
  the options, the mode, the `/reviewing` comment and the earlier rounds, then the pinned head, the
  classification and the corpus, whose plan files the review plan reads its readers from.
- **Steps 3.6 and 4 run in the session, once per pull request**, as soon as that pull request's
  review is composed and without waiting for the others. Posting never fans out.
- **Each pull request keeps its own scratchpad directory, `<scratchpad>/review-<n>/`, its own pinned
  ref and its own corpus.** Nothing is shared between two reviews.
- **The cap is the plan's subagent cap**, and the session counts every subagent it has running
  against it, as _The Review Queue Holds the Cap_ in `.claude/skills/pr-managing/SKILL.md` sets out.
- **The check of [base-change.md](base-change.md) runs per pull request**, at the points that page
  names.

A lead reviewer launches agents of its own where the lenses mode is `agents` or refutation is on,
and the queue cannot count them. Where a planned review resolved to either, run the plan again with
`--parallel sessions`, follow it, and say in the report why the in-session shape was left.

## The Pool of Readers

Under `pool`, the session launches every reader of every pull request itself, so no agent holds a
slot only to wait on its own readers:

1. **Launch the readers the plan lists under `readers now`**, each named `<number>:<reader>`, as
   Step 1b sets out for its pull request.
2. **On each reader's notification**, run the base-change check for its pull request, then launch
   the first reader of the plan's `readers waiting, in order`.
3. **When every reader of a pull request has reported**, run Steps 2 to 3.6 for it and hand it to
   its mode's skill in Step 4.

A review whose readers outnumber the cap runs in the passes the plan lists for it, and its reports
are merged once, after the last of them.

The built-in code review of a pull request starts when its first reader does, as Step 1b sets out.
Its agents and the feedback triager are not readers: the cap's default leaves room for them under
Claude Code's own limit, and a launch that fails on that limit waits for a notification, as _A
Review Has a Ceiling on Its Size_ in `.claude/skills/pr-reviewing/SKILL.md` sets out.

## The Review Agent per Pull Request

Under `agents`, one `worker` agent on Opus at medium effort runs one pull request's review from its
readers to the composed items file, and launches that review's readers itself. An agent's own
subagents count against the session's total, so the plan reserves the agent's slot and one for each
of its readers, and the session starts a review agent only where that whole count is free.

The session launches the agent with this prompt:

```text
Pull request: #<n> "<title>" by <author>
Role: review agent

Run Steps 1b, 3, 3.5 and 3.5a of .claude/skills/pr-reviewing/SKILL.md for this pull request alone,
as the main context those steps name. Read that skill and the references each step names before
you start. Step 1a has already run for it, and the scratchpad holds what that step wrote: the
classification and the corpus with its plan files.

Pinned: <the head, the merge base and the range Step 1a pinned>.

Mode: <peer | self>
Options: <every option Step 0 resolved, as values>
Round: <first | follow-up since <last_reviewed_sha> | rewritten since <last_reviewed_sha>>
Notes: <the absolute path of the notes file Step 1d wrote, or none>
Checkout: <the absolute path of the checkout the session runs in>
Scratchpad: <the absolute path of <scratchpad>/review-<n>/>
Readers: launch at most <count>, all in one message, as Step 1b sets out.

Run the check of references/base-change.md at each point that page names, and do what its verdict
says.

Change nothing on GitHub: post no review, no comment and no reply, and resolve no thread. Never
create or enter the worktree of this pull request's branch.

Return the path of the composed items file, the explanation Step 2 presents, the reader count and
the coverage check's result, each base-change verdict you acted on with the head the review ended
on, and any step you could not run with why.
```

When the agent returns, the session runs Steps 2, 3.6 and 4 for that pull request from what it
returned. A step the agent could not run is run by the session before Step 4, and the built-in code
review is one such step where the agent cannot start it.
