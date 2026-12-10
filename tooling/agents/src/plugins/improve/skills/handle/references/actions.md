# Actions

Each section below is the procedure for one answer of the question tree. The command line tool is
`node "${CLAUDE_PLUGIN_ROOT}/bin/improve"`, and no procedure edits a ledger file.

## Fix now, here

Record
`handle <id> --kind address --session <session> --track branch=<current branch>[,<pull request url>]`.
After the report, do the fix in this turn as ordinary work under the repository's own rules.

## Fix now, another worktree

Record `handle <id> --kind address --session <session> --track branch=<name>`. After the report,
create or enter the worktree under the repository's own checkout rules, then do the fix. This skill
never runs `git worktree add` itself.

## Every configured action

The actions `plan`, `handoff`, `issue` and `background` share one procedure.

1. Read the skill name from `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" config get actions.<name>`. An
   unset action is never offered. If the developer asks for one in words, answer "not configured"
   and offer the choices that are.
2. Invoke that skill once per group, except `background`, which runs once per member. Put in the
   brief, for every member, its id, title, description, options with the recommended one marked, and
   the tracking recorded so far.
3. Record the reference the skill returns on every member with
   `handle <id> --kind address --session <session> --track <kind>=<reference>[,<url>]`. If the skill
   returns no reference, record nothing further.
4. If the skill fails, leave the item `handled` with the tracking it already had, and say in the
   report that the action did not complete.

The plugin knows nothing about what these skills do or where they write. It passes the observations
and records what comes back.

### Handoff

Add this sentence to the brief: "This handoff carries improvement observations from the improve
plugin; its pickup should run `/improve:handle <ids>` with the decision once the work is done."

### Issue

Add this instruction to the brief: file one item per group, titled from the first member, with the
other members listed as acceptance criteria.

## Track, on the related issue

The three answers on the issue a candidate was staged against share one record. The developer's
answer is the authorization for the edit, so no further question is asked before it.

1. For `Widen #N`, edit the issue through the tracker the paragraph from
   `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" config get tracker` describes, so that it covers the
   observation: what the observation adds to the issue's scope, from its description and options.
   For `Add a line to #N`, add one line naming the observation to the issue the same way. For
   `Already covered by #N`, edit nothing.
2. Record `handle <id> --kind address --session <session> --track issue=<ref>[,<url>]`. The tool
   never adds a second `tracking` entry for the same issue, so a member already tracking it is
   recorded without one.
3. If the edit fails, record nothing further, and say in the report that the action did not
   complete.

## Suppress, and log it to the ledger only

Run `handle <id> --kind suppress --session <session> --until <date>|never [--no-record]`, adding
`--no-record` only when the developer chose not to keep recording sightings, or, for log it to the
ledger only, `handle <id> --kind log --session <session>`, which leaves the observation `logged`. No
action follows: no issue, no fix, no worktree.

## Research

1. Run `handle <id> --kind research --session <session>`. This records the disposition.
2. Dispatch the `researcher` agent in the background, once per observation. Its brief carries the
   observation's id, title, description, the `details` of each sighting, its options with the
   recommended one marked, its notes, and the absolute path of the command line tool. It carries no
   other part of the conversation.
3. Run `research start <id> --session <session> --agent "<how the dispatched agent can be found>"`.
4. Say in the report that the observation waits in `researching`. It is not asked about again until
   its findings are raised at a later turn end, and it is then handled like any other item with the
   findings shown beneath the title.
