# Landing Several Pull Requests

This page sets what the `land` action of `pr-managing` adds to landing one pull request, which
`.claude/skills/pr-landing/SKILL.md` owns. The orchestrating session runs `pr-landing` itself on
each pull request of a stream, bottom first, and owns the work of each. It runs the merge gate and
the merge, and every change `pr-landing` makes to a branch (a rebase, a CI fix, an addressing pass)
goes to a `pr-writer` as a writing unit of the operation plan. This page covers the order inside a
stream, the order across streams, the check on the base after each merge, and the report of the
worktrees a run used.

## The Order Inside a Stream

A stack merges one pull request at a time, so each merge changes the base of the pull request above
it. The session handles a merge in this order:

1. Before the pull request merges, the session records its head, since the merge deletes its ref.
2. After the merge, the session confirms that GitHub retargeted the pull request above to the base,
   and sets the base with `mcp__github__update_pull_request` where GitHub did not.
3. A `pr-writer` rebases the pull request above with the merged-parent case of `pr-rebasing` step 3,
   from the head recorded in step 1.
4. The session removes a "Stacked on" line from that pull request's body once its parent is in the
   base.
5. The session runs `pr-landing` on that pull request.

## The Order Across Streams

Streams run in parallel, and streams that touch the same files must not merge in an arbitrary order.
The dispatching session runs the overlap command over the selected pull requests:

```bash
yarn workspace @tooling/agents pr-managing:overlap <numbers>
```

Streams that share no file run in any order. Of two streams that share files, the first of these
that applies merges first:

1. The stream with more changed files
2. The stream the other names in a "Depends on" line
3. The stream with a stack above it

The session runs `pr-landing` on the bottom pull request of the stream that merges second with
`--after <number>`, naming the pull request the first stream merges last. An order the developer
names overrides all three.

## The Base's CI After Each Merge

A merge can turn the base red, so the session checks the base's CI for each squash commit. It runs
the command below in the background:

```bash
yarn workspace @tooling/agents pr-managing:base-ci --sha <squash commit>
```

A run that fails stops the stream before its next rebase or merge, and the session reports the
failure. The merge gate holds every other stream's merges while the base's CI is failing.

## The Worktrees a Run Used

The report of a `land` run names the worktree of each stream that merged, and each commit that
worktree holds which its merged pull request lacked. The run removes no worktree: removal belongs to
`.claude/skills/worktrees-pruning/SKILL.md`, on the developer's word.
