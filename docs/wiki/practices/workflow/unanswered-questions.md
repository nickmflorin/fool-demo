<!-- Rule-sync: db00f2f36573 -->

# Unanswered Questions

A question that closes with no answer from the developer leaves its item undecided, and the result
is never read as the developer's decision.

## Content

Claude Code can close a question dialog by itself. A developer who sets the question auto-continue
timeout gives every `AskUserQuestion` dialog a wait, after which the dialog closes, the call returns
a result saying that nobody answered, and the session is told to carry on by its own judgment. This
page argues what a session does with that result, and describes how a developer configures the
timeout.

### What Belongs Here

This page sets what a session does when a question closes unanswered, what a locally defined
fallback may and may not choose, and how the timeout and a fallback preference are configured.

### What Does Not

Three neighboring subjects have pages of their own:

- **When a question reaches the developer at all, and its answer set**:
  [Questions to the Developer](./questions-to-the-developer.md)
- **The count of decisions the status line shows**: [Pending Decisions](./pending-decisions.md)
- **Which settings file a session writes**: [Settings Scope](./settings-scope.md)

## The Default for an Unanswered Question

The committed default treats an unanswered question as `Hold for now`: the item stays undecided,
nothing it would decide is started, and the work that does not depend on it continues. The reply
says that the question timed out, and lists the item again at the end of the turn with its context
and the recommended answer.

Holding is the default because the result carries no decision. The harness does not pick the
recommended option when the wait runs out: it submits only what the developer had already selected
and reports that they may be away. A session that then took the recommended option would turn its
own recommendation into the developer's choice, and the rules that make an answer the instruction to
start work would carry that choice straight into code. An unanswered result is therefore not an
answer, and an option the developer did select before the dialog closed still is one.

The item returns in the reply's text and never in a second dialog in the same turn. A dialog asked
again at once meets the same absent developer and the same timer, so it closes the same way and the
turn loops. Text in a reply has no timer, and it is what the developer reads on their return.

```text
Correct: no fallback applies, so the item is held, the rest of the work goes on, and the reply says
what happened.
  "The question about where the retry cleanup goes timed out with no answer, so it is held and
   nothing was started on it. I recommend doing it in this PR."

Disallowed: the recommended option is taken with no fallback defined, and recorded as an answer.
  "Answered: YAML for the fixtures. Started the conversion."
```

A developer who leaves the timeout at its default of `never` sees none of this, because a dialog
then waits until it is answered.

## A Fallback for an Unanswered Question

A developer who sets a timeout usually wants the session to keep moving, and how far it may move
without them is a personal preference. One developer wants the recommended option taken, another
wants every question held, and a third wants a way to mark the questions that must wait. The
committed rule therefore fixes only the default, and leaves the fallback to a local rule, which
binds one machine. A skill may also state the fallback for a prompt of its own, where its author
knows what a safe default for that prompt is.

A choice a fallback takes is recorded as what it is. The reply names it as chosen by timeout, and so
does every record of it, such as a plan's decisions page or a pull request body. A record that said
the developer decided would be false, and a later reader could not tell a considered decision from a
default nobody saw. The developer's later word on the item outranks the choice, and the session then
changes what the choice started.

## What a Timeout Never Decides

A fallback moves ordinary work forward, and some choices are not ordinary. No local rule and no
skill's fallback lets a timeout choose any of the following, and an item that would is held:

- **An action that deletes data**: uncommitted content, a branch, a worktree, a stored record or a
  comment cannot be restored by the developer's later word.
- **An action that reaches outside the repository**: a post, a review, an approval, a merge or a
  filed issue is read by other people before the developer returns.
- **A force-push or another rewrite of pushed history**: it replaces what collaborators hold.
- **A change to migrations, auth or the API contract**: [Change Scope](./change-scope.md) already
  asks for confirmation of these.
- **A naming, a permission or a confirmation another rule requires of the developer**: silence is
  not the developer asking for an approval by name, naming the global settings scope or confirming a
  wide check run.

A commit and a push without force to the session's own branch are outside the list. Both are
reversible, the branch is the session's own, and a fallback that could not reach them would not move
work forward at all.

```text
Disallowed: the question asked whether to submit the review, it timed out, and a fallback posts it.
  "The question timed out, so I took the recommended option and submitted the approval."

Correct: the outward action is held, whatever fallback is defined.
  "The question about submitting the review timed out. The review stays pending, since a timeout
   never submits one. Say which event to submit."
```

## Why the Unanswered-Questions Rule Is Always Loaded

The rule has to be in a session's context at the moment an unanswered result arrives, and that
moment follows no file read and no skill invocation a path could attach on. The harness's own advice
at that moment is to proceed, so a rule that loaded later would lose to it. The rule therefore
declares no `paths` and loads with every session, and it is kept short for that reason.

## Configuring the Question Timeout

The timeout is Claude Code's own setting, and a developer sets it for themselves.

### The `askUserQuestionTimeout` Setting

The setting is `askUserQuestionTimeout`, and the `/config` screen shows it as "Question
auto-continue timeout". It takes one of four values:

| Value   | Effect                                            |
| ------- | ------------------------------------------------- |
| `never` | A dialog waits until it is answered (the default) |
| `60s`   | A dialog closes after a minute with no answer     |
| `5m`    | A dialog closes after five minutes with no answer |
| `10m`   | A dialog closes after ten minutes with no answer  |

Claude Code reads the setting from user or managed settings alone. It ignores the key in a project's
`.claude/settings.json` and `.claude/settings.local.json`, so this repository cannot set it for
anyone, and a developer sets it in `~/.claude/settings.json` or through `/config`:

```json
{
  "askUserQuestionTimeout": "5m"
}
```

A session asked to set it writes that user-level file only where the request names the global scope,
per [Settings Scope](./settings-scope.md).

### Where the Question Timer Does Not Run

The timer covers `AskUserQuestion` dialogs alone, and it does not run everywhere:

- **Permission prompts and plan approval**: neither ever times out.
- **A question in a reply's text**: it has no dialog, so it has no timer.
- **Background sessions, screen reader mode and Remote Control**: the timer never starts.
- **A focused terminal**: the timer pauses while the terminal reports focus.
- **A local session in the desktop app's Code tab**: it ignores the setting, so a question stays
  open for an answer.
- **A cloud session on the web**: a question left idle can still be answered until the session's
  environment expires.

Claude Code's documentation describes the timer for the terminal and says nothing of the VS Code
panel. The
[tools reference](https://code.claude.com/docs/en/tools-reference#question-auto-continue-timeout),
the [settings reference](https://code.claude.com/docs/en/settings-reference#askuserquestiontimeout),
the [desktop page](https://code.claude.com/docs/en/desktop) and the
[web page](https://code.claude.com/docs/en/claude-code-on-the-web) hold the current behavior.

### A Fallback Preference Goes in a Local Rule

A developer who wants something other than the default writes a local rule, through the
`ai-adding-rule` skill, that says what their sessions do with an unanswered question. A local rule
ranks below this one, per [Rule Precedence](./rule-precedence.md), so it chooses the fallback and
never lifts the list under [What a Timeout Never Decides](#what-a-timeout-never-decides).

## What the Rule Costs

The default costs a developer who set a timeout the progress they set it for: an unanswered item
waits for them. A local fallback buys that progress back for the choices a later word can reverse.
The rule also costs every session its text, which is the price of its being present when an
unanswered result arrives.
