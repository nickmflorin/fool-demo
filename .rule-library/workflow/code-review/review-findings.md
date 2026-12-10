---
description:
  'A finding needs reachable harm grounded in the code, and a record that its design was chosen
  never shields it; its rung follows consequence while its authority sets requirement-or-proposal,
  under a closed set of badges, the always-fix floors and the carve-outs for formatting, node-file
  comments and journal entries; and it reads in one friendly, direct voice that shows the code'
paths:
  - '**/*'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['process']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/code-review.md -->

# Review Findings

This rule sets what a reader applies when it forms a finding: the finding's shape, the severity
ladder with its badges, and the ladder's carve-outs. It binds every reader that forms findings and
the session that vets them before it composes. `.rule-library/workflow/code-review.md` holds the
review paths, refutation, the proposal item, posting every finding formed, comment posture, what
never decides the verdict, the review body and where each finding posts.

## A Finding Must Have Reachable Harm

Never raise a finding because the code pattern-matches a known smell. Separate the stated reason
from the mechanism, then test the mechanism against the code: what concrete input, state or timing
produces the wrong output? A hazard the code already closes (a pure function called with identical
arguments, a within-render snapshot, a validation layer upstream) is not a finding, or is raised
explicitly as style carrying no reachable harm. The answer to "what exactly is the harm" exists
before the comment is written.

```text
Disallowed: the smell is real and the harm is not. Four call sites derive the same value, which
looks like drift.
  "These four should share one derivation, or they will drift."

Correct: the mechanism is stated, tested, and the result reported honestly.
  "Four call sites derive the roster independently. Style only, no reachable harm: the derivation
   is pure and every caller reads one within-render snapshot, so they cannot disagree."
```

### A Finding Is Grounded in the Code, Not in the Citation

Every finding states the effect the code has, in this pull request and on this line. A rule is why
the reviewer knew to look, never why the author should change anything, so the citation rides along
at most as a pointer. Delete the citation: what remains still says what goes wrong and what it
costs, or the finding was never checked against the code.

```text
Disallowed: the citation is the whole argument, so the author learns a filename and nothing about
their own code.
  "[🟠 fix] `code-quality/react/effects.md` requires deriving during render rather than
   syncing with an effect."

Correct: the mechanism and its cost, with the rule as a pointer.
  "[🟠 fix] `filtered` is state set from a `useEffect` on `rows`, so every roster change
   renders twice — once with the stale list, once with the new one. Deriving it during render
   removes the second pass and the window where the two disagree.
   (`code-quality/react/effects.md`)"
```

An external authority is cited the same way: what React says is followed by what it costs. The one
exception is a finding whose whole content is preference (a name someone would spell differently, an
ordering with no consequence): it says "house style, no consequence either way" in one line, is a
`nit` with authority `preference`, and invents no technical cost.

### A Recorded Decision Never Shields a Design

A record that a design is deliberate shows that it was chosen, never that it is right. Such a record
is a pull request body, a linked issue, a plan, a spec, an architecture decision record, a code
comment or an author's reply.

- **Never drop, withhold, soften or lower the rung of a finding because a record says the design was
  chosen.**
- **Judge the design on its merits.** Where it has a flaw, or a better design exists, raise the
  finding, name the record, and say why the record does not answer the finding.
- **Read the record for whether the choice is temporary and what tracked work replaces it.** The
  finding says so, and says whether that work removes the problem.
- **That reading never decides whether the finding is presented, and never sets its rung by
  itself.**
- **A choice the record calls temporary, with no tracked work replacing it, is judged as
  permanent.**
- **The bar is unchanged.** The finding still needs a mechanism or a concrete better design, and the
  preference ceiling still applies.

```text
Disallowed: the body records the choice, so the finding is dropped.
  "The body says the per-request retry budget is deliberate, so nothing to raise."

Correct: the design is judged on its merits, and the record is named and answered.
  "[🟠 fix] The retry budget resets on every request, so a client looping on a failing call never
   runs out of retries. The body calls the per-request budget deliberate, but it gives no reason a
   per-session budget would break, and no tracked work replaces it."
```

## An Addition Is Questioned Before Its Wiring

For each thing the diff **adds** (a dependency, a helper, a prop, a parameter, a type, a state
variable), settle whether it should exist before checking whether it is wired correctly. A defect
found in something that should not be there is reported as the removal, with the defect as the
reason it matters.

```text
Disallowed: the repair makes an addition nobody questioned permanent.
  "[🔴 blocking] The image never copies the new workspace dependency, so the service fails at boot.
   Add it to the Dockerfile."

Correct: the addition is the finding, and the defect is why it matters.
  "[🔴 blocking] The service takes a workspace dependency for one constant its caller already
   holds. Pass the value in and drop the dependency: as written, the image never copies it, so the
   service fails at boot."
```

## A Finding That Looks Wide Names the Piecemeal Path

- **A finding whose fix looks like it touches many flows outside the pull request is never posted as
  "too wide to do here".** The reviewer looks for the piecemeal path first, by the strict test in
  `.rule-library/workflow/questions-to-the-developer.md`.
- **The comment names the path and gives an example of it**: the new shape beside the old, an
  adapter or a per-flow opt-in for the flows the pull request owns, and the other flows left on the
  old code for a later migration.
- **The finding keeps its rung.** A wide fix is never a reason to lower it, per _A Small Present
  Cost Never Lowers a Rung_.

```text
Disallowed: the finding is right, and the comment gives up because the fix looks wide.
  "[🟠 fix] Every list screen builds its own pagination state, so a fix means touching all of them,
   and that is out of scope here."

Correct: the comment names the path that confines the fix to the screens in the diff.
  "[🟠 fix] The two screens in this diff each build their own pagination state. Add a shared
   `usePagination` hook and use it in these two; the other list screens keep their local state
   until a later migration moves them, so nothing outside this pull request changes."
```

## A Framework Finding Rests on the Installed Version's Documentation

A finding that calls a framework API or pattern right or wrong is checked against the official
documentation for the installed version first, and cites it.
`docs/wiki/reference/external-sources.md` names one authority per domain, the version in play and
where that version is read from, the api's framework and object-relational mapper (ORM) included;
read it rather than recalling a URL.

The direction to favor is the one the frameworks themselves favor:

- **Data in loaders and actions**: a `useEffect` with a `fetch` and a loading state in a route
  component is the signal for a loader, and a mutation wired through a raw handler the signal for an
  action, a `Form` or a `useFetcher`
- **React 19 patterns over their predecessors**: actions with `useActionState` and `useOptimistic`
  for form flows, `use` where it fits, `ref` as a prop over `forwardRef`, and no `useMemo`,
  `useCallback` or `memo` added by reflex
- **Progressive enhancement**: a form that works before hydration beats an `onClick`-only flow, and
  state that describes navigation belongs in the URL rather than a provider

A legacy pattern consistent with the surrounding file is a nit, not a defect: the modern one is
proposed with its migration cost weighed.

## How a Review Reads

One voice, and it is not a setting: a colleague's, friendly, direct and specific about the code.

- **Friendly: the author is a teammate, not a defendant.** Nothing dismissive, nothing sarcastic,
  nothing implying they should have known better. Where the intent of a piece of code is unclear,
  ask what it is for rather than asserting it is wrong.
- **Firm where firmness is earned.** Three things are stated plainly rather than softened into
  suggestions: a rule landed on `main`, the official documentation for the installed version of a
  dependency, and a failure traced to a concrete input; everything else is a proposal and reads like
  one. Firmness attaches to the claim and never to the person.
- **Direct.** Short active sentences: the fact, then what it costs. No filler ("just", "simply"), no
  hedging stacks, and no preamble agreeing the code is otherwise fine before arriving at the point.
- **No AI tells.** Generic praise, robotic transitions ("Additionally,", "Overall,", "That said,"),
  manufactured politeness and an opening thank-you are cut.
- **No throat-clearing opener.** A comment starts on its claim. Formulas announcing that a point is
  about to be made ("Worth calling out:", "Worth noting:", "Worth naming:", "It's worth mentioning",
  "One thing to flag:", "A quick note:") are banned as a class, not one at a time.
- **The throat-clearing test is mechanical: delete the first clause and see whether anything was
  lost.** If the comment still says the same thing, the clause was throat-clearing.

  ```text
  Disallowed: five words announcing that a sentence is coming.
    "Worth calling out: annotating `ReactElement` is what makes this switch exhaustive."

  Correct: the same sentence, starting where it means to.
    "Annotating `ReactElement` is what makes this switch exhaustive."
  ```

- **A review body is held to the same test**: one opening on "This is careful work" or "Overall this
  looks good" says the specific thing, or goes straight to the findings.

Every finding shows the code: the exact snippet that is wrong, and the exact snippet that replaces
it.

```text
Disallowed: the fix exists only as a description, so the author has to derive its shape.
  "[🔵 nit] Prefer `in` narrowing here instead of asserting the value into a record type."

Correct: both halves are on screen, so applying the change is a comparison rather than an exercise.
  "[🔵 nit] The assertion is only there so the destructure compiles:
     const { kind } = value as Record<string, unknown>;
   `in` narrows natively, so it comes out:
     'kind' in value && value.kind === 'subjectSpeechDetected'"
```

- **Every finding at `fix` or above, and every proposal, carries both halves: what is there and what
  replaces it.** A `nit` whose fix is one token may show the replacement alone.
- **A snippet shows only the lines the finding turns on.** Unchanged code between or around them
  that does not bear on the point is elided with a placeholder comment in the file's own language,
  `/* ... */` in TypeScript and JavaScript and `# ...` in Python or shell, never pasted and never
  silently dropped, so the reader can see that something sits there.
- **A value the reviewer cannot know, such as a name the author will choose or a constant's value,
  is a descriptive placeholder name**, never an invented concrete value presented as real.
- **The replacement is still exact wherever it is shown.** A placeholder stands for unchanged code,
  never for the part of the fix the reviewer could not work out. A finding whose replacement is
  mostly placeholder is a description rather than a snippet, and is rewritten until the changed
  lines are real code.
- **A replacement snippet, in a finding or a proposal, is held to the rule corpus the diff is
  reviewed against.** It never introduces a violation of a landed rule,
  `.rule-library/code-quality/typescript/exhaustiveness.md` included, and it keeps every check,
  guard and narrowing of the code it replaces that the finding does not name as the defect.
- **The replacement is traced by reading against the declarations it uses, as the finding is.** A
  review still runs no checker.
- **Where no replacement that holds to the corpus can be written, the finding describes the change
  in words, carries no replacement snippet, and says why.**

```text
Disallowed: the whole function pasted to change two lines, or a change named with no code at all.
  "[🟠 fix] The retry swallows the error. Here is `loadOrders` with the fix: <forty lines>"
  "[🟠 fix] Restructure this so the retry does not swallow the error."

Correct: the two changed regions, with the unchanged code between them elided.
  "[🟠 fix] The last attempt falls through to an empty list, so an outage reads as no orders:
     for (/* ... */) {
       try {
         /* ... */
       } catch {
         /* ... */
       }
     }
     return [];
   Keep the last error and throw it once the attempts run out:
     let lastError: unknown;
     for (/* ... */) {
       try {
         /* ... */
       } catch (error) {
         lastError = error;
       }
     }
     throw lastError;"
```

Comments stay short. Three sentences is the ceiling for `nit`, four for `fix`; only `blocking` runs
longer, and only when the failure path takes that many sentences to state. Code blocks and snippets
are not sentences and do not count. Nothing else buys length: not a restated rule, not a second
example, not a paragraph on why the convention exists.

### What No Review Compresses Away

Four things survive however short a review runs:

- **Negations**: `not`, `never`, `no`, `only` and `except` stay intact, because shortening "does not
  throw" to "throws" inverts the finding
- **Numbers and units**, exactly as measured: `34 KB` never becomes "large"
- **Identifiers**: file paths, line numbers, symbol names, rule names, error strings and badges,
  never abbreviated, truncated or paraphrased
- **The counts**: the options in force, the findings the developer confirmed leaving out, the
  refutation arithmetic where a refuter ran, and the comments-inspected count, without which a
  filtered pass reads as a clean one

Prose abbreviations (`cfg`, `impl`, `req`, `fn`) and arrows standing in for words (`X → Y`) are not
compression; both cost the reader more to decode than they save.

## Severity Is Consequence; Authority Is Posture

Two independent questions:

- **Severity**: what it costs if nobody fixes it. This sets the rung.
- **Authority**: what the finding rests on. This sets whether the finding is a requirement or a
  proposal, and it reserves exactly one rung.

Severity is decided by **consequence**: reachable harm, a measurable cost, maintenance the author
pays for repeatedly, or pure taste. It is never decided by how strongly the reviewer feels. A
finding with no likelihood and impact takes its starting rung from its authority, as _The Rung an
Item Takes_ in `.rule-library/workflow/feedback-classification.md` sets. Beside setting that
starting rung, authority does two things and nothing else:

- **Repo-enforced**: it breaks `eslint.config.mjs`, the committed `CLAUDE.md`, a rule landed on
  `main` under `.claude/rules/` or `docs/wiki/practices/`, a review lens landed on `main` under
  `.rule-library/review-focus/`, typecheck or tests. It may be stated as a requirement, and it and a
  requested finding are the only kinds that may be **blocking**.
- **Requested**: the developer asked for it in the review's invocation, as a `--look-at` focus such
  as "focus on architecture and make it blocking if there are flaws", whatever rule backs it or
  none. It counts toward the review's verdict as a repo-enforced finding does, and may be
  **blocking**.
- **Preference-only**: its sole citation is a convention that has not landed on `main`, a local rule
  file, or a `CLAUDE.local.md`. It is worded as an explicit proposal and is never blocking. It keeps
  its rung for display and never counts toward the review's verdict.

- Questions and findings are gated alike, as _How the Item Set Decides the Event_ in
  `.rule-library/workflow/feedback-classification.md` sets.

The test is the finding's authority, not its subject: a convention counts as repo-enforced only once
it has landed on `main`.

A finding resting on a local rule is labelled `local rule (uncommitted)` and names the rule by its
title, with the text it applies quoted, never by its path. The rule bundler marks each local rule it
hands a review.

**A review lens is an authority, and in a review it outranks a general rule.** A finding a lens
produces needs no rule behind it. Where a lens and a general rule disagree about what a review
raises or how it rates it, the lens decides.

```text
Disallowed: a finding the lens asks for, hedged because no rule page states it.
  "[🔵 nit] Consider one `payment` value here. A proposal only: no rule requires it."

Correct: the lens is the authority, so the finding is a requirement at the rung its cost earns.
  "[🟠 fix] `paidAt` and `paymentMethod` are null together and typed apart, so every reader
   checks both for one fact and `{ paidAt: null, paymentMethod: 'card' }` type-checks. Declare them
   as one `payment: Payment | null`. (`review-focus/typescript.md`)"
```

**Nothing lands below `nit`.** A finding that improves readability, gains performance however
slightly, makes the code more robust, or makes it more consistent is **at least a nit**. A violation
of a committed rule is at least a `fix`, as _The Rung an Item Takes_ in
`.rule-library/workflow/feedback-classification.md` sets, and a measurable performance cost is at
least a `fix`, per _The Always-Fix Floors_.

- A finding whose whole content is preference is a `nit` with authority `preference`.
- An alternative that is not clearly better than the code is not raised.
- An observation that asks for no action is a `note`: it sits outside the ladder and carries no
  badge.

```text
Disallowed: a preference stated as a requirement, which reads to the author as a standard they
broke.
  "Module-scope constants must be PascalCase."

Correct: the rung follows the cost, the wording follows the authority.
  "[🟠 fix] This ships 34 KB of animation library in the landing route's first chunk, for a
   modal nobody has opened. Not a blocker, and the rule behind it has not landed on `main`, so it
   is a proposal rather than a standard you broke and does not count toward the verdict."
```

What the author reads off the badge is the cost, and how hard they may push back is what they read
off the sentence.

### A Small Present Cost Never Lowers a Rung

- **Software is built the right way the first time, however mild the improvement or the performance
  difference.** A finding is judged on whether the code is correct, never only on the outcome it
  produces today.
- **Never rate a finding lower, soften it, recast it as optional or leave it out because its present
  cost is cheap, its reach is narrow today, no path reaches it yet, or the cost is paid anyway.** An
  instance of the last is "the items already re-render, so the duplicate subscription costs
  nothing".
- **A refuter's or a reader's note that the cost is small is reported as a fact beside the finding
  and never moves its rung.** The correct form is still asked for.

## Every Finding and Proposal Carries Its Badge

Every finding and every proposal published to a pull request opens with a badge, an icon and a name
in brackets, whatever form the review takes:

```text
[🔴 blocking] `cursor` is read before the null check, so a first-page request throws.
[🟠 fix] The miss is swallowed, so a stale room id silently shortens the list.
[🔵 nit] This derivation reads more directly as a named constant.
[⚪ proposal] The two loops over `rooms` read more directly as one pass.
```

| Rung     | Badge           | Earned by                                                            |
| -------- | --------------- | -------------------------------------------------------------------- |
| blocking | `[🔴 blocking]` | Reachable harm, and repo-enforced or requested findings only         |
| fix      | `[🟠 fix]`      | A real cost: measurable, compounding, or latent                      |
| nit      | `[🔵 nit]`      | Small, real, cheap to fix, or a pure preference                      |
| -        | `[⚪ proposal]` | A proposal item, written at the developer's request on a peer review |

A reminder, a scope mention, a CI-context note and a `note` are not findings and carry no badge, per
_What Never Decides the Verdict_ in `.rule-library/workflow/code-review.md`.

- **The published badges are four: the badges of the three rungs, `blocking`, `fix` and `nit`, and
  `[⚪ proposal]`.** The rungs stay three: `proposal` is a badge and not a rung, has no rank, and is
  never rated.
- **The proposal badge belongs to the proposal item alone**, which _A Proposal Is Its Own Kind of
  Item_ in `.rule-library/workflow/code-review.md` defines, and never to a finding or a question of
  any authority.
- **A preference-only finding or question carries the badge of its rung, and says in its body that
  it is a proposal.**
- **Never invent a fifth badge, and never use a badge whose name disagrees with what the reviewer is
  claiming.** For the three rungs the badge **is** the severity; a comment badged `nit` that argues
  for a required change is two claims in one body.

## The Always-Fix Floors

Five findings are at least `fix` and never a `nit`, whatever the band, the severity request or the
likelihood that applied before the floor:

- **A measurable performance cost**
- **A type assertion on an untrusted value**, detailed in the next section
- **Unchecked branching over a finite type**, detailed in the next section
- **An error swallowed**
- **A statement made untrue in documentation**

A floor raises a rung and never lowers one.

## Two Defects a Reviewer Is the Only Checker For

Two patterns escape the preference-only ceiling even when their citation is a convention still in
flight, because their grounding is correctness rather than convention:

- **Type assertions on untrusted values**: `as T` where a runtime `typeof` or schema guard belongs
  (cookie parses, API responses, caught errors). "Safe today" through a downstream rejection is a
  property of the call site, not of the value. **Never a nit**: a coercion on an untrusted value
  starts at `fix` and rises with what it can let through, and is never rated down because the guard
  beside it currently works.
- **Exhaustiveness over finite types**: a conditional branching on a literal union, an enum, an
  `enumeratedLiterals` member type or a discriminant that the compiler cannot verify, such as a
  negated check letting unlisted members fall into a live branch, an `if`/`else if` chain with no
  compiler-checked terminus, a `default` returning a real value, or a `Partial<Record<...>>` lookup.

Neighboring code using the same unverified pattern is not a defense. Say what the next added member
would do (render nothing, drop a record, allow an allocation) so the finding carries its
consequence. No further pattern joins these two without the same shape of reachable harm.

## Never Nit Formatting a Formatter Fixes

Indentation, spacing, brace placement and every layout decision Prettier rewrites are the
formatter's job and earn no review comment. A diff that arrives unformatted fails the formatting
check the author already sees, per _A Failing Check Is the Author's to See_ in
`.rule-library/workflow/code-review.md`.

**Line length is the exception, and only where no formatter reaches it.** Prettier breaks neither a
string literal nor a comment (`docs/wiki/practices/code-quality/style/strings.md` and
`docs/wiki/practices/code-quality/style/commenting/comments.md` both require a manual wrap), so an
over-long string or comment is an `@stylistic/max-len` violation no tool will fix.

- Raise it only where **the change under review is what put the line over**: a line the diff adds,
  or one it lengthened past the limit. A line that was already long and merely moved is not in
  scope, and reading the rest of the file for more of them is the side-effect sweep every convention
  here forbids.
- `docs/wiki/practices/code-quality/guardrails/eslint.md` scopes a grandfathered rule this way: new
  and modified code satisfies it as though it were an error, and violations elsewhere are left
  reported rather than swept.

Comment **usage and formality** stay in scope:

- a body comment whose explanation should be an extracted, named declaration
- a comment narrating what the next line obviously does
- a comment recording history or carrying a TODO marker
- JSDoc absent where an API warrants it, or malformed where it exists
- a chatty tone where a formal description belongs
- a comment or a block the change made untrue, which
  `docs/wiki/practices/code-quality/style/commenting/comments.md` and
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` hold to be a defect the
  change introduced

Whether a comment exists, what it says, how it says it and whether it is still true are always
substance; where its characters wrap is substance only when this change is what pushed them past the
limit.

### A Comment in a Node File Is Flagged, Never Blocked

`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md` bans an inline comment
in a TypeScript or JavaScript file outside three exemptions: a pragma directive, a type coercion's
safety, and a test case's context. That prohibition is categorical over code written into this
repository and does not carry to a pull request author.

- Flag every comment outside the three, and **carry the extraction in the flag**: the named
  declaration the explanation would move onto and the doc it would become. Then leave it there.
- A comment is never merge-blocking on this ground, and a review never requests changes over one.
- A diff carrying several is placed by _A Nit Repeated at Three or More Places May Be Listed Once_
  in `.rule-library/workflow/code-review.md`: an inline comment at each of up to two, or at three or
  more one finding listing every place, with an inline comment at one or two of them.
- The finding is repo-enforced, since the rule is landed, and is not an exception to the ladder: **a
  style rule whose remedy the reviewer supplies with the finding is proposal-shaped by design.** The
  extraction offered is the whole of the finding.

## Never Flag a Deviation From a Journal Entry

An entry under `docs/engineering-journal/` (a plan above all, equally a spec or an architecture
decision record) is written at the **start** of the work it describes. Code that diverges from its
plan is the ordinary outcome of building the thing, so the divergence is not a finding, against the
code or against the entry, and never becomes a review comment.

Every shape the observation takes is out of scope:

- The code does something the plan said it would not, or omits something the plan said it would do.
- A plan's prose describes behavior the shipped code does not have.
- A plan's code sample no longer matches the implementation it planned.
- A follow-up the plan named was filed differently, or not at all.

Never ask for the entry to be updated either: an entry is never revised to match a changed reality,
per `docs/wiki/practices/documentation/design-documents/document-edits.md`. The one exception is a
plan's Done When checklist and status lines, which
`docs/wiki/practices/documentation/design-documents/plan-content.md` has each pull request keep
current, so a reviewer may ask for a tick, the split of an item that landed in part or a corrected
status line the pull request owes, and for nothing else in the entry. A fact that matters going
forward belongs in the zone that is kept in step with the code:

```text
Correct: the living page, edited whenever the code changes.
  docs/wiki/reference/

Disallowed: an artifact finished the day it was written.
  docs/engineering-journal/plans/
```

Where a finding exists at all, it is that the **reference page** does not document the behavior,
never that a plan disagrees with it.
