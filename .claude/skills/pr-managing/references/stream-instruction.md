# The Instructions `pr-managing` Sends

This page sets the text `pr-managing` sends as the prompt of a background session under the
`sessions` mode, and the order in which a pull request's actions run. No other route sends an
instruction: a unit that pushes runs in a `pr-writer` from the brief
[operation-plan.md](operation-plan.md) sets out, and the orchestrating session owns the work of
every pull request it was asked for. An instruction is the whole contract: its session does not read
the request that produced it. `pr-managing` sends two instructions:

1. **The Unit Instruction**: to the session that runs one pull request's writing unit
2. **The Review Instruction**: to a review session, one per pull request, where the review plan's
   shape is `sessions`

A session started from either instruction never asks the developer a question. It reports each
decision it needs to the orchestrating session, which asks the developer and replies with the
answer.

## The Unit Instruction

```text
Run this operation on pull request #<n>: <operation>.
Pull request: #<n> (title; branch; head sha; author; draft or open). Base: <base branch>.
Stack: <independent | position, such as second of four, with the numbers beneath and above it>.

Run the operation with its single-pull-request skill: rebase (pr-rebasing), address
(pr-addressing), fix-ci (pr-fixing-ci), land (pr-landing). Invoke the skill once, on this pull
request alone. Where land is listed, follow references/landing.md after the merge. Pass these flags
through unchanged: <flags>. You may push to another author's pull request only where a --takeover
flag names it.

Never ask the developer a question. Where you need a decision, reply to <orchestrating session
name> with the pull request, the decision and the options with your recommendation, and wait for
its answer.

When the operation is done, reply to <orchestrating session name> with its outcome, the commit that
carries it, and each item left open with why.
```

## The Review Instruction

A review changes no branch, so a review session reviews one pull request and changes nothing else.
Every review session of a request runs at the same time as the others, within the review plan's cap:

```text
Review pull request #<n> alone, now, at its current head. The other reviews of this request run at
the same time in their own sessions: wait for none of them. Your session's name is pr-<n>-review.
Pull request: #<n> (title; branch; head sha; author; draft or open). Base: <base branch>.
Stack: <independent | position, such as second of four, with the numbers beneath and above it>.

Run pr-reviewing on this pull request alone, with these flags: <review flags>, and with
--no-address: the addressing pass of a self-review runs as this pull request's address unit, in a
writer.

Make no change to any pull request but the review you post. You start in a detached worktree at
this pull request's pushed head: stay in it. Never create or enter the worktree of this pull
request's branch. pr-reviewing reads the head without entering it.

The head or the base of this pull request can move while you review it, because a pull request
beneath it is pushed, rebased or merged, or because this one is. Run the check of pr-reviewing's
references/base-change.md at each point that page names, and do what its verdict says.

Never ask the developer a question. Where you need a decision, reply to <orchestrating session
name> with the pull request, the decision and the options with your recommendation, and wait for
its answer.

Report to <orchestrating session name> when the review is done: the review with its link and the
head it covered, and each base-change verdict you acted on.
```

The flags split by the step that reads them. A review receives the review's flags (`--no-comment`,
`--no-address`, `--refute`, `--self`, `--peer`, the checks, the test scopes, the lenses mode and the
severity floor, `--code-review`, a named review event, `--verify`, `--no-verify` and
`--takeover <n>`). The unit instruction and a writer's brief receive `--approve-fixes`, `--admin`,
`--verify`, `--no-verify` and `--takeover <n>` for their own operations. Under an `agents` or a
`pool` plan no review instruction is sent: the orchestrating session runs the reviews itself.

## The Chain

The actions a request names run in this order for each pull request, and an action the request did
not name is skipped. The operation plan holds a writing unit until the units it depends on are done,
as [operation-plan.md](operation-plan.md) sets out:

1. **Rebase**: `pr-rebasing` on the pull request, before any review of it starts, where `rebase` is
   named, each pull request of a stack once the one beneath it is final. The signed-in user's own
   pull request that conflicts with its base is also rebased without being asked, by _The Automatic
   Rebase_ of `.claude/skills/pr-rebasing/SKILL.md`. A pull request another author opened is never
   rebased: the report names it as needing a restack.
2. **Review**: `pr-reviewing` on the one pull request, in a review session or in the orchestrating
   session, at the same time as every other review. On the signed-in user's own pull request the
   self mode runs: it posts the review, and its addressing pass runs as the pull request's `address`
   unit.
3. **Address**: `pr-addressing` on the one pull request, for the signed-in user's own pull requests,
   after the pull request's review.
4. **Fix CI**: `pr-fixing-ci` on the one pull request, which asks before it hands a run to
   `pr-watching-ci`.
5. **Land**: `pr-landing` on the one pull request, for the signed-in user's own pull requests, and
   for another author's only where a `--takeover` flag names it. The step has three further parts:
   - A draft is skipped and reported
   - `pr-landing` runs the address, rebase and CI steps it needs, so naming `address`, `rebase` or
     `fix-ci` beside `land` adds nothing
   - `--approve-fixes` and `--admin` pass on only where the request carries them, and
     `references/landing.md` is followed after each merge

## Why the Units That Push Keep Their Order and the Reviews Do Not

A stack is ordered by its history, so a push to a pull request moves the base of every pull request
above it. The plan therefore starts no writing unit of an upper pull request before every writing
unit of the one beneath it is done. A review pushes nothing and reads a pinned head, so the reviews
of one stack run at the same time as each other and as the writing units beneath them.

An `address` unit waits on its pull request's review, so the review's findings are addressed on the
head the review was posted against. A review whose head or base moves while it runs, because a
writer, its author or another session pushed, follows `pr-reviewing`'s `references/base-change.md`.

## What the Session Never Does

A session that runs a unit instruction and a review session hold three limits, and the
single-pull-request skills and the `pr-writer` hold the same ones:

- **It never pushes to a pull request another author opened**, unless a `--takeover` flag names that
  pull request. A teammate's pull request receives its review as a peer review, and nothing else
  writes to its branch.
- **It never opens a pull request, and it merges only under `land`, through the merge gate of
  `pr-merging`.** A review submits the event `pr-reviewing` derives for that pull request, an
  approval included on a teammate's open one, and the session adds no other approval or request for
  changes.
- **It never starts a session.** The orchestrating session alone starts one, under the `sessions`
  mode.
