<!-- Rule-sync: 938144df055e -->

# Verification Commands

<!-- illustrative-paths: packages/agents/pricebook packages/e2e packages/importers -->

This page sets which checks run on whose initiative: the compiler, the linter and the test suites
run when the developer asks for them, and Prettier runs on the files that were touched.

## Content

An agent that runs `yarn typecheck` after every edit feels diligent and is expensive. The check
takes minutes in this repository (it builds a type program in every workspace in turn) and it runs
against a tree that is still mid-change, so most of what it reports is noise from work that has not
landed yet.

The information is also arriving anyway, from three directions:

- **The developer** runs these commands.
- **CI** runs them on every push.
- **This repository** runs them at its git boundaries: `.husky/pre-commit` runs the `at-commit`
  cells of `checks.config.mts` over the staged files (Prettier, the program-free ESLint fixer,
  CSpell and the JSDoc check, plus the api structure validator where the change touches it), and
  `.husky/pre-push` runs the `at-push` cells, which by default hold only the typecheck, run at a
  push to a ready pull request, so the suites arrive from CI unless a machine turns them on in its
  `checks.config.local.mts`.

CI's run on every push is what makes the mid-task run optional, and therefore the developer's call.

The rule can be misread as a lowered bar, so the inverse is worth stating plainly: not running a
checker does not license writing code that would fail one. It moves the verification earlier, into
the writing, rather than removing it.

### What Belongs Here

This page sets which commands require an explicit request, which may be run freely, what an explicit
request covers, what a claim that the work passes has to name, and the confirmation a change to what
the checkers enforce takes.

### What Does Not

Two neighboring subjects have pages of their own:

- **What each check enforces**: the rule the check holds, on that rule's own page
- **The repository's command surface**:
  [Monorepo → Scripts](../../reference/monorepo/structure/scripts.md)

## Never on Your Own Initiative

The compiler, the linter and the test suites never run on the agent's own initiative, whether the
run would happen after a single edit, as a check before reporting, or as a final pass once the work
is otherwise complete:

| Category   | Commands                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------ |
| TypeScript | `yarn typecheck`, `yarn workspace <name> typecheck`, any direct `tsc`                            |
| ESLint     | `yarn lint`, `yarn workspace <name> lint`, `eslint`, `eslint --fix`                              |
| Tests      | `yarn test`, `yarn test:cov`, a workspace-scoped run, or a run narrowed to one suite or one file |
| CSpell     | `yarn exec cspell lint` at any scope, and `yarn dictionary:check`                                |

The suites outside the yarn toolchain are covered on the same terms: the Python suites in
`packages/agents/pricebook` and `packages/importers`, and the Playwright specs in `packages/e2e`.
The check runner runs the changed-file cspell check itself at wrap-up, so resolving what it reports
is not an initiative run. The discipline for what each finding becomes is
[Spelling](../code-quality/guardrails/spelling.md).

An explicit request covers only the request it was made in. Being asked to run the tests once does
not establish standing permission to run them at the end of the next task. And the list is a
statement about categories, not an enumeration to be read narrowly: a validation script added
tomorrow is a checker, and falls under the same default rather than outside it.

The check runner sits outside this rule for a reason worth stating, because it runs exactly the
checkers the rule forbids. `tooling/agents/src/checks/hooks/check-runner/hook.mts` runs Prettier on
each edited file and, at `Stop`, ESLint's fixer and the spelling sweep over the changed set, on the
per-machine schedule [Check Schedule](../../reference/workflows/checks/schedule/index.md) describes.
That is the repository running a checker, not the agent running one: nobody decided to spend the
time, the schedule did, and it was set by the machine's owner. What the runner rewrites is reported
in the transcript, and what it cannot rewrite is handed back with the turn held. Resolving that is
not an initiative run, so neither pass needs a carve-out from the commands the table lists.

A hook that **denies** a call until a run is made belongs to the same category, and the distinction
is worth stating because a request and a report look identical in the transcript.
`tooling/agents/src/skills/local-verifying/hooks/local-verifying-gate/hook.mts` compares a push
against the tree the last local-verifying run recorded. Under `LOCAL_VERIFYING_GATE_MODE=deny` it
blocks the push and names the local-verifying skill as what clears it, and an agent reading that and
running the skill has not taken initiative: the machine's owner chose to be held until the tree is
verified, in a hook they configured, at a moment they chose. A denial fires at the boundary where
the information stops being free, because after the push the same answer costs a CI run, a red check
and a second push.

Under `warn`, the default, the same gate is a report and never a request. `warn` is the default
because a deliberate work-in-progress push is the common case and a hook cannot see the intent, and
a report that a session answers with a run defeats that reasoning outright. So the push goes
through, and no checker runs on the strength of the warning. The developer who wants the run asks
for the local-verifying skill by name. What the prohibition is about is the agent deciding on its
own that now would be a good time to run the linter. Answering a warning with a run is exactly that
decision, with the hook's text as its excuse.

## The Local Verification Setting for Each Action

Two pull request actions can start a local verification on their own: answering a review's feedback
on a pull request (`addressing-feedback`, a self-review's included) and fixing a pull request's
failing checks (`fixing-ci`). Whether one does is its key under `verification.localVerification` in
the check config, which the committed `checks.config.mts` sets and a machine overrides in its own
`checks.config.local.mts`. The setting is keyed by the action rather than by a skill because skills
call other skills: `pr-self-reviewing` answers its own findings through `pr-addressing`, so a key
per skill would give one action two values that could disagree. A skill doing the action reads the
resolved value with `yarn workspace @tooling/agents local-verifying start-policy <action>`, and each
value settles whose decision a run is:

| Value | What the skill does                               | Whose decision a run is              |
| ----- | ------------------------------------------------- | ------------------------------------ |
| `run` | Starts the verification                           | The repository's, declared in config |
| `ask` | Asks the developer before any checker runs        | The developer's, when it would run   |
| `off` | Runs no checker on its own initiative, and pushes | Nobody's, so nothing runs            |

Invoking one of the skills is never itself the request, and nothing turns on who invoked a skill or
how the session reached it. A request to address a review or to fix CI asks for the fixes and the
push, not for a verification, so what starts one is the developer's own words naming verification,
`pr-self-reviewing`'s `--verify`, or the action's `run` setting, and what stops one is the
developer's own words declining it or `pr-self-reviewing`'s `--no-verify`. Every skill that starts a
verification for either action decides in one order, and a request that carries both is put to the
developer once:

1. **A request not to verify**: skips the verification whatever the setting, so it outranks `run`,
   and the skill pushes. `pr-self-reviewing`'s `--no-verify` is that request as a flag: it skips the
   skill's own verification step and touches no git hook, unlike git's `--no-verify`, which _A
   Failed Check Is Never a Reason to Skip the Checks_ covers.
2. **A request to verify**: verifies whatever the setting
3. **Neither**: the action's setting decides, by the table above

A `run` value counts where an invocation does not because it is declared: a line in the check
config, read the same way by every session, on the same footing as the cells the check runner runs
at a commit or a push. The agent that reads it and runs the check has decided nothing, where an
invocation would leave the agent to decide what the invocation implied. Being config, the setting is
not a request carried over either, so the rule that an explicit request covers only the request it
was made in stays true of every request made in words.

The default lives in config rather than in skill prose because in prose it moved twice in a month,
each time through a sentence edited in a skill that changed whether every session verified, and
nothing showed when. In the check config it is one visible line, and a machine overrides it in a
file it owns. A developer who wants no checker they did not ask for sets the action to `off` on
their machine, and the skill then pushes with no checker run.

A per-run skip exists beside the setting because a machine-wide setting is the wrong tool for one
invocation. A developer about to verify by hand, or who knows the change is prose, would otherwise
have to edit their config for one push and remember to put it back. The order makes the config the
default and the developer's word the override in both directions: a request to verify outranks
`off`, a request not to verify outranks `run`, and the setting decides only where the developer said
neither.

## A Requested Run Happens Once, After the Work Is Done

_Never on Your Own Initiative_ settles _whether_ a checker runs. This section settles _how often_,
and the answer is the fewest times the work allows: once, when every change the check would judge
has been written. It covers every run the agent makes (the compiler, the linter, a suite, coverage,
the Prettier check, the repository validators, and the `local-verifying` skill), whoever asked for
it.

A check is information about a finished tree. Run against a tree still mid-change, it reports on
work that has not landed yet, and the run after the next edit supersedes it anyway. Four shapes
waste a run, and each is ruled out:

- **Between steps**: work that lands as several commits is checked once, after the last commit,
  never after each one. A per-commit run pays for every intermediate tree and answers a question
  nobody asked.
- **Inside parallel subagents**: a subagent writes, converts or researches, and runs no checker. The
  session that dispatched the work runs the checks once, after every subagent has finished, over the
  combined result. Subagents that each run their own suites repeat overlapping work at the same
  moment, oversubscribe the machine they share, and judge a tree the others are still rewriting, so
  every result is stale before it prints. A brief handed to a subagent says so and never grants it a
  run. Two agents are the exceptions. The `local-verifier` agent runs the local-verifying skill's
  loop for the session that dispatched it, alone and once every writing agent has reported, so none
  of the overlap above arises: it is the session's own run, moved to a model whose rate suits work
  that is mostly reading a log and applying a fixer, and it hands every fix needing judgment back.
  The `test-failure-triage` agent may run the one failing spec file it was handed, alone, to
  reproduce the failure, because a diagnosis that never saw the failure happen is a guess about it.
  A single spec file is seconds rather than a suite's minutes, judges only the file the agent was
  sent to read, and is refused by the agent's `test-triage-commands` hook in any other shape. The
  `test-writer` agent writes specs and runs nothing, so its work is checked by the session that
  dispatched it, like any other subagent's.
- **To see whether one fix worked**: fix everything a run reported, then run again once, scoped to
  what the fixes invalidated. A fix-and-rerun loop per finding multiplies the cost of the run by the
  number of findings. Two runs are exceptions, and each has its own item below.
- **The local-verifying loop**: the
  [local-verifying skill](../../reference/ai/skills/local-verifying.md)'s loop is bounded rather
  than open-ended, since it re-runs only what its fixes left stale, cheapest tier first and the
  typecheck last, so a round spent on a failing suite never pays for a compile the next fix makes
  stale again. It stops to ask before a failure two different fixes did not move, and before a
  warranted fan-out past three workspaces wherever the developer has not answered that question in
  config, as _The Developer's Answer Can Be Standing_ sets out. `next` also refuses three things,
  because a check that keeps coming back stale is a fix loop chasing its own edits, and nothing but
  a person can tell that from progress:
  - An expensive check (a suite, typecheck, build, bundle or broad lint) on its fourth run, unless
    it is a suite whose last run covered only the specs the change reaches
  - An expensive check's repeat after a run past 120 seconds
  - Everything, once the window passes 20 minutes

  `continue <check id>` and `continue --time` lift those refusals.

- **The direct run of fixed specs**: the skill has the session fix a round of spec-only failures
  itself and run the fixed spec files once, directly, before the verifier is resumed. A resumed
  verifier replays its whole context on every call, so one spec run that confirms the fixes costs
  less than a resume per round. The resumed verifier's own `run` is what records the result.

- **For prose**: a change confined to comments, JSDoc blocks or documentation pages runs no
  typecheck, suite or type-aware lint, however many files it spans. None of those checkers reads a
  word of prose, so a clean run says nothing about the change. The one way prose reaches the code is
  a block closed early by a `*/` inside it, a glob in an example being the usual culprit, and the
  `Stop` pass's ESLint already parses every changed file and fails on it. The prose is held to the
  validators that do read it, such as `rules:check`, `docs:paths:check` and `docs:links:check`, and
  to nothing else.

A request, a skill that authorizes checks, an action's `run` setting, or a plan that delegates the
work settles whether the checks run, never when. When is always once the work is done.

```text
Disallowed: nine subagents, each told to run its own workspace's test:cov, typecheck and
eslint:changed until clean, against a tree the other eight are still rewriting.

Correct: the subagents convert and write; the dispatching session runs each affected workspace's
checks once, after the last subagent reports, and fixes what they find in one pass.
```

The check runner's per-edit, `Stop` and commit passes are outside this section. They are the
repository's schedule, which _What Runs Without Being Asked_ describes, and not a run the agent
chose.

## What Runs Without Being Asked

The commands that wait for a request read as though nothing checks the work until the developer
asks, and that is not what happens: checkers run on a schedule the repository sets, and knowing
which runs when is what lets the agent leave a whole class of concerns to them. The defaults act on
the work in three moments:

- **After an edit**: Prettier formats the one file, markdown excepted, and nothing else runs
- **At `Stop`**: Prettier formats what ESLint does not own, ESLint fixes what has a fixer, and
  ESLint, CSpell and the JSDoc check report what is left (an unknown word, a block that does not fit
  its declaration's [JSDoc](../code-quality/style/commenting/jsdoc/index.md) leaf), holding the turn
  on it
- **At a commit**: Prettier and ESLint fix and re-stage what they can, and ESLint, CSpell and the
  JSDoc check refuse the commit on a finding

The commit hook's rewrites are the one schedule effect that changes what the agent last read. After
the hook runs, the staged and working-tree state is not the diff the agent saw before the commit. A
diff shown from memory then shows lines the hook already changed, and a claim that something is left
to commit can name a file the hook has already staged. So `git status` and `git diff` are read again
after the hook, before either is reported.

The defaults are declared in `checks.config.mts`, a machine changes a setting in its own
`checks.config.local.mts`, and [Check Schedule](../../reference/workflows/checks/schedule/index.md)
carries every checker's settings and what each posture does to the turn.
[Check Schedule Trade-Offs](../../reference/workflows/checks/schedule/tradeoffs.md) carries what an
invocation costs. ESLint is off after an edit because the program-free tier costs around a second
per file, which is too much to pay on every keystroke of a file still being shaped and cheap to pay
once at `Stop`. The schedule has no moment for the text being written. Nothing runs there, and that
moment is the rule corpus.

## What May Be Run

Prettier may be run, scoped to the files that were changed:

```bash
# Correct: each file is formatted from inside the checkout that holds it.
yarn exec prettier-write your_changed_files_here

# Disallowed: from the main checkout, the root ignore file matches a worktree file and skips it
# while reporting success.
node_modules/.bin/prettier --write --ignore-path ./.prettierignore your_worktree_file_here
```

Formatting each file from inside its own checkout is the whole reason the script exists. Prettier
finds its configuration by walking up from the file, but takes its ignore file from wherever it was
started, and `.prettierignore` lists `.claude/worktrees/`. The plain command run from the main
checkout against a file inside a worktree therefore matches that entry and skips the file while
reporting success, even when the file is named by absolute path, so work that looks formatted
locally fails the formatting check in CI.

Removing the entry is not the fix: the repository-wide `prettier:format` walks the filesystem and
would then rewrite uncommitted work in every worktree.

`yarn format` is not a scoped alternative: it chains `prettier:format` with `eslint:format`, the
full type-aware ESLint fixer across every workspace, so it rewrites files the current work never
touched and the `prefer-narrow-lint` hook denies it outright with the rest of the fix-shaped family.

## A Missing Install Is Repaired, Never Routed Around

A new worktree can arrive with no `node_modules`, and every yarn-run check then fails to start with
`Couldn't find the node_modules state file` instead of failing on the code. The cheap response is to
skip the check and stand in for it: count line widths in place of Prettier, read a file in place of
a typecheck. A stand-in is not a result. It reports the check as done without anything having judged
the code, and CI then judges the work the session called checked.

The repair is a command that takes minutes, which is what it costs to have the check at all. So the
procedure is the same every time: stop where the check failed to start, run `yarn install` in the
checkout the check runs in, resume with the check that stopped and carry on, and never repeat a
check that already passed. A check is reported as not run only if it fails a second time after the
install. By then the install has removed the one cause the agent could repair, and the report names
both the install and the failure that followed it, which the developer needs to tell a broken
checkout from a broken command.

The install needs no request, because it is not a checker. It repairs the environment the requested
checks run in, and asking whether to do it would only hand the developer a decision with one answer.
Installing in the checkout the check runs in, and in no other, keeps the repair inside
`docs/wiki/practices/workflow/worktree-isolation.md`.

The rule reaches the checks a yarn install supplies. A runner outside yarn, such as `go`, `uv` or
`docker`, is not on the path because of a missing install, so an install repairs nothing there and
the check is reported as unavailable.

## A Request Settles Whether, Not Which

Whether a run happens and which command makes it are separate questions, and a request answers only
the first. Being asked to lint settles _whether_ a run happens; it does not license `yarn lint`.

The full-scope scripts are the check-shaped ones (`lint`, `lint:errors`, `lint:root`,
`lint:root:errors`, `eslint`, `eslint:errors`, `eslint:root`, `eslint:root:errors`), the fix-shaped
ones (`format`, `eslint:format`, `eslint:root:format`) and the `yarn workspaces foreach` fan-out.
They are **denied** by `tooling/agents/src/guards/hooks/prefer-narrow-lint/hook.mts`, which names
the narrow replacement in the denial itself:

| Path                                            | Scope                                                 |
| ----------------------------------------------- | ----------------------------------------------------- |
| `mcp__eslint__lint-files`                       | An explicit file list. No yarn, no fan-out.           |
| `yarn workspace <w> eslint:changed`             | The branch's changed set plus the working tree.       |
| `yarn workspace <w> eslint:format:fast <files>` | The fixable, program-free rules over the named files. |
| `yarn workspace <w> eslint:cached`              | Full scope; repeat runs re-lint only what changed.    |

The table is in the order to reach for them. The MCP tool and the fast pass take a file list, and
the fast pass covers the workspace only when given none, so the file-list form is the one to reach
for when a request names the files, and the files that changed are passed rather than `.`.
`eslint:cached` takes no path at all: like every full-scope script it covers the whole workspace,
and it refuses an argument it does not accept, so handing it the changed files fails rather than
narrowing it.

That denial exists for the same reason this page does. A bare `eslint` builds a type-aware program
over everything the workspace owns before reporting anything, which on this repository is minutes of
silence: indistinguishable from a hung session, and long enough that a turn chaining two of them
gets killed with its work unfinished.

Appending `# full-lint-ok` downgrades the denial to a human approval prompt. That is correct only
when the whole-workspace answer is the thing actually being asked for.
[ESLint Configuration Is Shared and Layered](../monorepo/guardrails/eslint.md) has the full
treatment, including why `eslint:cached` degrades on a branch that edits the shared config.

### The MCP Tool Reports Stale Rules After an Edit to the Shared Lint Source

The MCP tool is the wrong path after an edit under `tooling/eslint/src`. Its server is one
long-lived process that loads the shared configuration and the in-repo plugin once, so it goes on
reporting the rules as they stood when it started, until it restarts. With a rule edited to report
on every file, the tool returned no finding for a file where a new process returned one.
`eslint:changed` starts a new process on every run, so it is the path to reach for after such an
edit.

### A Branch That Moved a Root Lint Input Runs the Root Lint, Cached

One case needs neither the token nor the prompt. A root lint input is a root `eslint.config.*`,
anything under `tooling/eslint/`, the root `eslint:root` scripts, or a resolved ESLint or TypeScript
version in `yarn.lock`. CI's `static` job runs `yarn eslint:root` over every file outside the
workspaces, so a branch that moves one of those inputs can fail that job in a file the branch never
opened, and no changed-file lint can stand in for the full run. The full scope is reached through
the cache instead, so a fix loop pays for the whole run once rather than on every iteration:

```bash
# Correct: full scope, and a re-run lints only the files that changed since the last one.
yarn eslint:root:cached --quiet

# Disallowed: the same scope uncached, paid in full on every run of a fix loop.
yarn eslint:root:errors
```

The first cached run after the change lints every root file, which the change requires, and each run
after it re-lints only what changed. On such a branch the hook denies `eslint:root`, `lint:root` and
their `:errors` forms with a reason that names what moved and the cached command, while a
workspace's full lint and the `yarn workspaces foreach` fan-out keep their ordinary denial. The
condition lives in one place, `tooling/monorepo/src/workspaces/root-changes.mts`, which the hook
(through `tooling/agents/src/checks/root-scope.mts`, which supplies its git reads) and the
`local-verifying` skill both read, so the two never disagree about which branch counts.

## How Far a Run Reaches Past the Narrow Set

_A Request Settles Whether, Not Which_ governs which command answers a request. This section governs
how many workspaces it reaches. The narrow set, the workspaces that hold the branch's changed files,
is never in question: a requested run covers it without asking, however many workspaces that is. A
fan-out is a run past it, and a workspace lands on the plan past the narrow set in one of two ways:

1. **Only through the dependency graph**: it depends on a changed shared library, and nothing else
   put it there
2. **Warranted on its own terms**: a root input moved, a shared library's public surface changed, or
   the developer asked for the breadth

### A Workspace Reached Only Through the Graph Runs Its Related Specs, or Is Left to CI

A workspace that depends on a changed shared library lands on the plan through the dependency graph
alone; a consumer that compiles `@ui/base` from source is the usual case. `local-verifying` plans
such a workspace as a `related` check: `vitest related` over the changed library files, so only the
specs whose imports reach them run, with no coverage because nothing in the workspace changed. That
check costs seconds, so the session runs it beside the narrow set without asking, whatever the
count. Where the `related` check would fall back to the whole suite, because a changed source was
deleted or a compiled library's emitted file is missing, the session leaves that workspace to CI and
names it in its report with the reason it was left.

Asking would put a question to the developer whose answer is nearly always the same. A change inside
a shared library that moves no export, signature or type its consumers use gives their compile
nothing new to reject, the library's own suite, which the narrow set runs, is the one that exercises
the change most directly, and the dependent's related specs are the only ones the change can reach.
CI runs every workspace's checks on the pull request in any case, so a dependent left out here is
checked there, and the report naming it keeps that trade visible rather than silent. The question
would cost a turn and buy nothing the report does not already carry.

```text
Disallowed: the dependents are on the plan only through the graph, and the session asks anyway.
  "Tier 3 lists the suites of @ui/base and the four workspaces that compile it from source.
   Run all five, or only @ui/base?"

Correct: the narrow set and the related runs go unasked, and the report names what was left to CI.
  "Ran test:@ui/base, typecheck:@ui/base and the related specs of the four workspaces that compile
   @ui/base from source. Left to CI: cookbook's suite, whose related run fell back to the
   whole suite because the change deleted a source it imports."
```

### A Suite Only a Repository-Wide Change Reaches Is Left to CI

A root manifest change that moves what resolves, or a change to a module every test runner config
imports, puts every workspace's suite within reach. Such a suite is left to CI, whatever the count,
and the session names it in its report. A request that named the breadth, such as
`local-verifying all`, or one that names the suite, runs it.

Running every suite locally costs about as much as the CI run that follows, and the failure it can
find, an upgrade that breaks a spec far from the change, is rare. CI runs every suite in full on the
pull request, so the cost of leaving these out is that such a failure is met there, after the push.
The question a wide run would put to the developer has the same answer each time, so it is not
asked. The rule covers suites alone: a wide typecheck or lint is still a warranted fan-out.

### A Warranted Fan-Out Takes the Developer's Answer

A wider run is warranted on its own terms in three cases: a change to a root input every workspace
reads (anything under `tooling/`, the root manifest or lockfile, a root ESLint or tsconfig input), a
change to a shared library's public surface (a changed or removed export, signature or type its
consumers use), or a request from the developer for the breadth. A warranted run spanning more than
three workspaces never starts on the session's own authority. Under the committed default it is
presented and confirmed before it starts, every time: state which workspaces it covers and roughly
what it costs, name the narrow set, and wait for the answer. There is no size of task, no proximity
to a passing verdict and no urgency that suspends this.

A request that already named the breadth, such as `local-verifying all` or a request naming the
workspaces or suites, is the answer the question would get, so it is not asked again and runs that
breadth whatever the machine's setting. A developer who has given the narrow answer once, in config,
has answered too, as _The Developer's Answer Can Be Standing_ sets out.

The argument is the one this whole page rests on, applied to breadth rather than to frequency.
Deciding when to pay for a checker is the developer's call because the checker costs their time and
their machine; a per-workspace lint or suite across nineteen workspaces is that cost multiplied by
nineteen, and a session that reaches for it unbidden has made the expensive version of the decision
the page already reserved. The narrow paths exist precisely so the question can be answered without
the fan-out, and a session that skips past them has not saved anyone anything.

#### A Skill That Authorizes Checks Does Not Authorize the Fan-Out

Invoking [the local-verifying skill](../../reference/ai/skills/local-verifying.md) is the explicit
request this page requires, and it settles the same thing a request to lint settles: _whether_ a
checker may run. It settles nothing about how wide, and neither does an action's `run` setting,
which names no breadth. A plan that lists nineteen workspaces' lint is a plan, not a licence: the
list is what gets presented, rather than what gets batched into a single run.

The repository-wide validators are the exception, and the one place they run unasked is
`local-verifying`. The schedule's `validators` check runs every one of them, in parallel, and
`local-verifying` always runs it, because selecting them by path costs more than running them and
still misses inputs: a validator reads a README, a lockfile or a Dockerfile that no path trigger
names, however precisely the triggers are written. The developer decided the policy once, in the
schedule, so a local-verifying run never has to ask about it. Outside that skill, a batch of
validators the session chose to run is still a fan-out, presented the same way and naming its cause,
because the question there is how many the session decided to run without being asked, and on the
strength of what. Under the `narrow` setting such a batch is neither run nor asked about, and the
report names it as left.

#### The Ask Names the Edit That Widened It

A count is not a reason. "Nineteen workspaces, four minutes, run them?" gives the developer a price
and no way to tell whether the price is right, so the only answers available are a reflexive yes and
a reflexive no. What makes the question answerable is the cause: which files the session changed,
and why those reach that far. Where no question is put, under the `narrow` setting, the report
carries the same cause beside each workspace it left to CI, for the same reason.

The reach follows from what was touched. A root input (anything under `tooling/`, the root manifest,
the root tsconfig or the lockfile) widens to every workspace, because the shared ESLint and
TypeScript configuration reaches a workspace whether or not its manifest declares the edge. A change
to a shared library's public surface widens to its importers. A change confined to one workspace
widens to nothing, and a plan that says otherwise is worth a second look.

A plan that reaches wider than the edit is the reason this is a requirement rather than a courtesy.
A fan-out nobody can trace back to a specific edit is usually a check invalidated for some unrelated
reason (a stale fingerprint, a build output replaced, a branch switched underneath the session), and
stating the cause out loud is what surfaces it. The developer is the one positioned to say "that
shouldn't have touched nineteen workspaces", and they can only say it if they are told what the
session thinks caused it.

```text
Disallowed: the plan named them, so the session ran all of them.
  "Tier 2 has nineteen lint checks — running them now."

Disallowed: the ask carries the count and the cost, and nothing about what caused either, so
there is no way to judge whether the breadth is real.
  "Tier 2 lists nineteen workspaces' lint, roughly four minutes. Run them?"

Correct: the cause is named, the breadth follows from it, and the narrow set is offered with it.
  "Tier 2 lists nineteen workspaces' lint, roughly four minutes. It is every workspace because
   I edited tooling/eslint/src/configs/base/ignores.mjs, and `tooling` is a root input every
   workspace-scoped check folds in. The two that bear on the change are lint:@tooling/monorepo
   and lint:root. Those two, all nineteen, or neither?"
```

#### The Developer's Answer Can Be Standing

The fan-out question exists so that a wide run never starts on a session's own authority. A
developer who answers it the same way every time, with the narrow set, gains nothing from being
asked and pays a stopped turn for each ask. The check config's `verification.fanOut` setting lets
that developer give the answer once. A skill reads the resolved value with
`yarn workspace @tooling/agents local-verifying fan-out-policy`, which prints one word, as it reads
`start-policy`:

| Value    | Where it is set                                      | What happens to a warranted fan-out                                                                         |
| -------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `ask`    | The committed `checks.config.mts`, the default       | Presented with its cause and the narrow set, and confirmed before it starts                                 |
| `narrow` | A machine's own gitignored `checks.config.local.mts` | No question is put; the narrow set, the `related` checks and the validators run, and the rest is left to CI |

The narrow answer starts nothing wide, so making it a standing answer keeps what the question
protects: under `narrow`, the session and the `local-verifier` agent (where one of its own fixes
widened the plan, too) run what would have run unasked anyway and stop there. It is the developer's
answer given in advance, in a file they own, rather than a choice a session or a timeout makes for
them. `ask` stays the committed default so that no other machine changes behavior. No value runs the
whole fan-out unasked, because that is the case the question exists to stop.

What the narrow answer gives up is the local signal from the workspaces past the narrow set, which
CI then supplies on the pull request. That trade stays visible only if the report says so, so the
report names each workspace left to CI and the edit that put it on the plan, and the pass is never
recorded or reported as covering more than ran. The setting reaches nothing else: whether a
verification starts is still `verification.localVerification`'s, and the narrow set, the `related`
runs, what is already left to CI and the loop's other stops are the same under either value.

```text
Disallowed: under `narrow`, the pass is reported as covering the whole plan, and nothing says what
was left or why it was on the plan.
  "Tier 2 passes: lint is clean."

Correct: under `narrow`, the narrow set runs, and the report names what was left to CI and the edit
that widened the plan.
  "Ran lint:@tooling/monorepo and lint:root, both clean. Left to CI: the other seventeen
   workspaces' lint, on the plan because I edited tooling/eslint/src/configs/base/ignores.mjs,
   and `tooling` is a root input every workspace-scoped check folds in."
```

## Knowing a Run Passed Means Knowing Which Checker Ran

A passing result is only as wide as the checker that produced it, and two of the checkers on this
page are narrower than they look. Typecheck and the test suites see nothing of a lint-only rule: a
member out of order, an import block unsorted, a union sorted by hand, all compile and all pass, and
the `perfectionist` sorters that report them are errors in the shared configuration, so a round of
typecheck and tests reports a pass on code the build rejects. The `Stop` fixer is what closes that
gap, because the sorters have fixers and the pass runs them; a lint run of the agent's own is not
the answer, per _Never on Your Own Initiative_.

CI has the same shape. The `static` job lints the files outside every workspace through
`eslint:root`, and lints `@tooling/github` through `./.github/actions/lint`. Every other workspace
is linted by a job of its own, `kitchen`, `api`, `ui-base` and the rest running
`./.github/actions/lint` for the workspace it owns, except the tooling workspaces, which the one
`tooling-lint` job lints together, and several small packages, which the one `small-packages` job
lints together. So `static` passing says nothing about whether another workspace's ESLint is clean,
and a red workspace job beside a passing one is a lint failure rather than a flake. Reading the
failure has its own trap. The digest those jobs print carries the check-run vocabulary, where an
**error** is `failure` and a warning is `warning`, so a search for the word `error` in a red log
finds nothing:

```text
27:20    failure  Expected "null" to come before "ReactElement".   perfectionist/sort-union-types
36:5     failure  Expected "included" to come before "subscribed". perfectionist/sort-switch-case
```

### The api Suite Is the Same Gap, Turned Around

A suite is the checker most people would expect to catch a type error, and in the api it is the one
that cannot. `yarn workspace api test` compiles the types away rather than checking them: its Vitest
config compiles each file with SWC, which strips types file by file and builds no program, so it has
nothing to produce a diagnostic from. `services/api/CLAUDE.md` carries the mechanism and the reason
it stays: SWC is what emits the decorator metadata Nest's injection reads, and type-checking the
whole program in every Vitest worker would duplicate a step CI already runs.

The cost of forgetting it is concrete. An incomplete `Record` over an enum, and the guard that read
it, both survived a full passing run at the workspace's 100% coverage bar, and `typecheck` rejected
both in seconds. The coverage bar is not the counterweight it looks like, because coverage measures
which lines executed and not which inputs reached them: a `Record` lookup counts as covered the
moment any member exercises it, and the member the type would have rejected never appears in the
number. A verification round covering the api therefore runs `typecheck` beside the suites, and a
passing suite is never reported as evidence that the types hold.

### Which Checkout, as Well as Which Checker

A question about whether the work passes is a question about this checkout: whether typecheck
passes, whether the suites pass, whether the narrow lint is clean, whether the repository's
validators run. The answer is only as useful as its inventory, so it names the workspaces and the
validators that produced it and, equally, the ones that were not run. A bare "it passes" is a claim
the reader cannot size, and the suites left out of it are exactly where the reader would have
looked.

CI is a separate question, and it is opened only when the request says CI. Answering a question
about the checkout with CI's state substitutes something nobody asked about for something they did.
On a draft pull request there is not even that: every job is gated on `draft == false` and skips,
`ci-success` included, and marking the draft ready fires the run that does the checking. So the
skipped checks on a draft report a run that never happened rather than a verdict on the branch, and
reading them as one inverts what they say.

```text
Disallowed: CI was not the question, and on a draft it has checked nothing to report.
  "Every CI job is skipping, so the branch is unchecked."

Correct: the answer covers this checkout, and names what did not run.
  "Typecheck passes across every workspace, the api and kitchen suites pass, and
   eslint:changed is clean on both. The Go and Python suites were not run."
```

### A Warning Is Judged by Line Number, Not From Memory

Which warnings a change has to clear, and which stay reported, is settled already by
[the ESLint discipline](../code-quality/guardrails/eslint.md). What that contract leaves to practice
is how the split gets established.

It is established by reading the reported line numbers against the range the change added: the diff
is on screen, and the comparison takes seconds. The alternative is to assert from memory that
everything reported is pre-existing, and that assertion is the step that has shipped a warning
sitting on a file the branch itself created. Memory is the wrong instrument here for an ordinary
reason: an author who has spent a session in a file remembers writing it, not which of its lines
survived the last three edits.

## A Failed Check Is Never a Reason to Skip the Checks

`CHECKS=off` is the environment assignment that turns every check cell off for one commit or push,
and it is never a way around a check. A check that failed, refused the operation or ran slowly is
never the reason to set it. The answer to a finding is to fix it, and a finding that is wrong is
raised with the developer rather than bypassed, because a wrong finding is a defect in the checker
that the next commit meets too.

The case against the bypass is that it is total. `CHECKS=off` does not skip the one check that
refused: it skips every check at once, spelling and the JSDoc check included, so whatever a refused
commit would have caught travels on to CI. There a fix costs a round trip (a red job, a reading of
its log, another commit and another push) where the refusal would have cost seconds locally.

Three uses are admitted, and each is one where that cost either does not arise or is a person's
informed choice:

1. **A bulk-sweep skill's own commit step**: during a large mechanical refactor or documentation
   sweep, the commit step of `refactoring-at-scale`, or of `refining-documentation` and the skills
   it runs (`normalizing-comments`, `wrapping-strings`, `rewriting-jsdoc`, `rewriting-prose`). The
   sweep engine verifies the result another way, so the per-commit checks would repeat a verdict
   already reached, over a changeset large enough that repeating it is the expensive part.
2. **A developer who names it**: the developer asks for `CHECKS=off` on one operation, knowing what
   it skips.
3. **The `integration-batch` skill's own commits, pushes and rebases**: the `git commit`, `git push`
   and `git rebase` calls that the steps of `.claude/skills/integration-batch/SKILL.md` run in the
   session that coordinates the batch, and the rebase onto the integration branch and its push that
   a member's session runs under that skill's member instruction
   (`.claude/skills/integration-batch/references/member-instruction.md`). The batch gathers several
   pull requests on one integration branch so that CI runs, and is fixed, once on the integration
   pull request, and that run is the batch's check. A local check on each member it rebases and
   pushes would pay, per operation, for a verdict CI gives over the combined result.

The third use is narrow. The rebase of a member is the same work the coordinating session did under
that use before, now run in the session that holds the member's worktree. The use reaches nothing
else a member session does: the commit of a CI fix or of a feedback fix on a member is
`pr-fixing-ci`'s or `pr-addressing`'s own and runs with every check on, as does any commit, push or
rebase a session makes beside a batch, on the integration branch included. Because `CHECKS=off` also
turns off the commit hook's formatter, a commit made under the third use is preceded by
`yarn exec prettier-write <the files it changed>`.

In an agent session, `tooling/agents/src/checks/hooks/no-verify-guard/hook.mts` denies a
`git commit`, a `git push` or a `git rebase` that runs with `CHECKS=off` unless the command ends
with `# checks-off-ok`. The marker is for the three admitted uses: it records that the bypass is one
of them, and a session that adds it to get a refused commit through has made exactly the move the
section rules out.

`--no-verify` is held to the same principle, and since it skips the whole hook rather than its
checks, it reaches further than `CHECKS=off` does.

```text
Disallowed: the commit was refused on a CSpell finding, so the retry turns every check off.
  CHECKS=off git commit -m 'feat(roster): add the speaker filter' # checks-off-ok

Correct: the finding is fixed, and the commit runs with every check on.
  (correct the misspelling, or add the word to the dictionary it belongs in)
  git commit -m 'feat(roster): add the speaker filter'

Correct: a refining-documentation sweep's own commit step, whose engine verified the batch.
  CHECKS=off git commit -m 'docs: wrap the reference pages' # checks-off-ok

Correct: the integration-batch skill's own push of a member it rebased, which CI on the integration
pull request checks.
  CHECKS=off git push --force-with-lease=feat/speaker-filter:4f2c1ab --force-if-includes -u origin feat/speaker-filter # checks-off-ok
```

## A Local Verification That Breaks Does Not Hold the Push

A session that verifies before a push it was about to make can find that the verification itself
does not work: the local-verifying script errors, a check cannot start, a command is refused, or the
agent running the loop fails. The session still pushes. Work that sits only in a worktree is lost
with the session or the worktree, and a broken verification process says nothing about whether that
work is sound.

A finding a check reports is a different case, and nothing about it changes. A failing test, or a
lint, type, format or spelling finding, is fixed before the push, as everywhere else on this page.

```text
Disallowed: the fixes are committed, the test tier could not start, and the turn ends on a question.
  "Committed 3 fixes; the test tier was refused, so I held the push. Push now or verify first?"

Correct: the work is pushed.
  "Pushed 3 fixes as 4f2c1ab."
```

## This Does Not Lower the Bar

Code still has to satisfy the type checker, the ESLint configuration in `eslint.config.mjs`, the
Prettier configuration in `.prettierrc.yaml`, and the existing tests. Reason about correctness while
writing, rather than deferring it to a command that is not going to run. The developer discovering a
type error at commit time is the outcome this rule is trading against, and it only comes out ahead
if the code was written to pass.

There is one move that lowers the bar in the literal sense, and it is a configuration edit rather
than a piece of code. Adding an ESLint rule, removing one, disabling one, or changing its severity
(in the shared configuration or in a workspace's own) is presented with its evidence and confirmed
before it reaches a commit. The reason is the same one that makes the cost of a run the developer's
call: the edit changes what the repository enforces for every contributor and every future branch,
and being well evidenced does not make it someone else's decision. A rule turned off to clear a
finding is the shape to watch, because it reads in the diff as housekeeping and lands as a standard
quietly withdrawn.

A working-tree experiment made to diagnose a finding needs no permission: flipping a rule to see
what it reports is how the evidence gets gathered. What needs approval is the edit becoming
permanent. Related proposals go in one ask rather than one at a time, so the developer sees the
shape of the change to the configuration rather than a series of individually small ones.

## Satisfying the Bar Is a Procedure

An instruction to reason about correctness, left there, produces an author who writes with more
confidence rather than more accuracy. It becomes usable only once it says which constraints can be
settled at the keyboard and what to consult for the ones that cannot. Two lines divide them: what
each constraint takes as its **input**, and whether a tool on the repository's check schedule
**resolves** it. They sort every constraint into one of four tiers:

1. **Resolved by a Tool, on the Schedule**: a fixer settles it, so nothing about it is reasoned out
   while writing
2. **Decidable From the Text Being Written, by Hand**: the characters themselves settle it, and no
   tool does
3. **Decidable From One Declaration**: reading the one declaration it turns on settles it
4. **Decidable Only by Running the Checker**: nothing short of the checker settles it, so it is left
   to the narrow lint paths and reported as unchecked

### Resolved by a Tool, on the Schedule

Quoting, spacing, member and import ordering, JSDoc tag order and everything else a fixer resolves
sit in this tier. Prettier formats each edited file the moment the tool produces it, and the `Stop`
pass runs ESLint's fixer over the changed set, so reasoning about any of them while writing pays
attention for an outcome the schedule already guarantees. [Write Scope](../write-scope.md) names the
set, and its generated page lists every rule with the moment it is resolved.

### Decidable From the Text Being Written, by Hand

This tier holds every rule [Write Scope](../write-scope.md) says to satisfy while writing (line
length inside a string, a comment or a JSDoc block, and the banned constructs among them), with
naming and a comment's or a JSDoc block's opening and content. Nothing outside the edit is
consulted, and no tool resolves them, so they are satisfied as the characters are written and there
is nothing to defer to. This repository has already sorted its line-length constraints along exactly
this line: [Strings](../code-quality/style/strings.md) and
[Comments and Deferred Work](../code-quality/style/commenting/comments.md) both require the wrap as
a manual edit made while writing. One half is the machine's, the other half is the author's, and the
split is stated rather than left to discipline. The `Stop` pass reports what slipped through and
holds the turn on it, which is a net and never the plan: a turn held on a wrap is a turn that could
have ended.

A comment's or a JSDoc block's opening and content sit in this tier only for a context inside the
prose audience, the main thread, the prose-writer and the page-sweeping agents. The write gate
refuses every other agent a comment or JSDoc write, so a code-writing agent outside the audience
writes no such text and has nothing to satisfy at the keyboard. The tier still binds the text: the
prose-writer satisfies it as it writes, when the `ai-sweeping-doc-debt` sweep hands the declaration
over from the doc-debt ledger.

### Decidable From One Declaration

This is the tier that gets mistaken for the tier below it. Most type errors written in practice are
local (a wrong argument shape, a member that does not exist, a union member left unhandled), and
every one is settled by reading a single declaration. The LSP tool reads it in one call: `hover`
returns a signature, or resolves an alias to its members, and `goToDefinition` opens the declaration
itself.

```text
hover on `RoleType`  ->  (alias) type RoleType = "admin" | "editor" | "viewer"
hover on `getRole`   ->  (method) AccessService.getRole(userId: string, resourceType: string,
                         resourceId: string): Promise<null | RoleType>
```

Reading the declaration before writing the call is what makes the rest of the corpus reachable
without a compiler. [Exhaustiveness](../code-quality/typescript/exhaustiveness.md) asks for a
dispatch covering every member of a union, which is unwritable without knowing what the members are,
and the first hover in the block answers that in under a second, against minutes for the run that
would have reported the omission afterwards.

### Decidable Only by Running the Checker

Three constraints sit in this tier: whether an inference resolves as expected across module
boundaries, `@typescript-eslint/no-unnecessary-condition` (whose answer turns on whether the
governing tsconfig sets `noUncheckedIndexedAccess`, which a workspace may set where the base config
does not), and `reportUnusedDisableDirectives`, which is knowable only after the rule has run.
Reasoning about these is the failure mode the tier exists to name: the answer arrives at the same
confidence as the second and third tiers and is unfounded. Leave them to the narrow lint paths that
_A Request Settles Whether, Not Which_ lists, and say what was not checked instead of implying it
was.

The analogy that makes the four tiers concrete is the developer, who is not doing any of this from
memory either. Nobody typechecks in their head; they read the tooltip, and the squiggle appears in
the file they are in rather than after a fan-out across every package. What this page trades away is
the fan-out, not the checking. The LSP tool exposes no diagnostics operation at all, so it replaces
the lookup and never the checker.
