---
description:
  'When a comment earns its place, what it may contain and where deferred work goes instead, in
  every file type with a comment syntax — and the ban on comments in a node file outside three
  exemptions'
paths:
  - '**/*.<js-ts>'
  - '**/*.<yaml>'
  - '**/*.md'
  - '**/*.sh'
select:
  acts: ['fence', 'design-document']
  exclude: ['<generated-file>']
  anticipates:
    - '**/*.py'
    - '**/*.toml'
    - '**/*.sql'
    - '**/Dockerfile'
    - '<folder-group>/**/*.<stylesheet>'
  text: ['comment']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'tool'
    by: ['eslint:jsdoc/informative-docs', 'eslint:@stylistic/max-len']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.comments', 'documentation.truth']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/comments.md -->

# Comments and Deferred Work

These govern every comment in every file that can hold one: TypeScript and JavaScript, Python, Go,
YAML, shell, Markdown, and CSS, SCSS and Sass stylesheets. Content being valuable, whether business
context or a non-obvious fact, never earns an inline comment on its own, and naming and extraction
are tried first. The ESLint disable directive, itself written as a comment, is
`docs/wiki/practices/code-quality/guardrails/eslint.md`.

## Comment and Doc

The word `comment` splits on the file type, and this vocabulary binds every rule, wiki page and
review comment in this repository.

- **In a non-node file (Python, Go, YAML, TOML, Markdown, Dockerfiles, shell and SQL), every comment
  form the language has is a comment, and this rule governs all of them.**
- **In a node file (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.mts` and `.cts`), `comment` is
  strictly the informal form, and never JSDoc.**

| In a node file          | Means                                                     |
| ----------------------- | --------------------------------------------------------- |
| A **comment**           | `//`, or a `/* */` block that is not JSDoc. Nothing else. |
| **JSDoc**, or **a doc** | A `/** */` block attached to a declaration                |

```typescript
// A comment. The line form, attached to nothing, ignored by the compiler.

/* A comment. The block form, in the bare-block shape, and still attached to nothing. */

/**
 * Not a comment. This is a doc: it annotates the declaration beneath it, and the editor surfaces it
 * at every use of that name.
 */
export const ReminderDispatchRatePerSecond = 10;
```

- **In a stylesheet (`.css`, `.scss` and `.sass`), `comment` is the informal form, and a doc is a
  form of its own, told apart by its delimiter.** The delimiters are tabled in
  `docs/wiki/practices/code-quality/style/commenting/stylesheets/format.md`. A doc sits above the
  file, a rule set, an at-rule or a Sass member; a comment sits above one declaration or an import.

```css
/**
 * Not a comment. This is a doc: it says what the anonymous rule set beneath it is.
 */
:root {
  /* A comment. The bare-block shape, above one declaration, carrying a why and nothing else. */
  --alpha-muted: 0.3;
}
```

A doc is held to `docs/wiki/practices/code-quality/style/commenting/jsdoc/index.md` in a node file
and to `docs/wiki/practices/code-quality/style/commenting/stylesheets/index.md` in a stylesheet, not
to this rule, and nothing here reaches a doc. The clauses a doc shares with a comment are stated for
a doc beside the rest of its rules:

- A statement no more specific than its point:
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`, with the argument in
  `docs/wiki/practices/documentation/durable-statements.md`.
- Nothing that goes stale and behavior stated exactly:
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`, and
  `docs/wiki/practices/code-quality/style/commenting/stylesheets/content.md` for a stylesheet doc.
- The 100-character limit: `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`, and
  `docs/wiki/practices/code-quality/style/commenting/stylesheets/format.md` for a stylesheet doc.

- **`JSDoc` is canonical, as a mass noun and with a head noun (`a JSDoc block`,
  `a JSDoc comment`).**
- **`a doc`, `docs`, `code docs`, `code documentation`, `formal documentation` and `doc string` are
  all correct.**
- **`a JSDoc comment` is the one place `comment` may attach to a doc; the bare word never refers to
  one.**

```text
Correct: the artifact is named, so a reader knows which set of rules applies.
  The block is a doc, so it is held to the applications threshold.
  Delete the comment above the filter and put a doc on the constant instead.

Disallowed: `comment` used for a doc in a node file, which collapses the two rule sets.
  The comment on the interface should say what null means.
  Add a comment above the exported function describing what it does.
```

- **A Python docstring is documentation on the same reasoning and is not a comment; this rule
  reaches Python's `#` form and stops there.** No page states a docstring convention, which is a gap
  and not permission to treat one as a comment.

## Why, Never What

- **A comment is justified only to record _why_: a non-obvious constraint, a workaround, or a
  rationale the surrounding text cannot express.**

```typescript
// Disallowed: narrates what the next line plainly shows.
// Loop over the items.
```

```yaml
# Disallowed: narrates what the step plainly shows, and dates itself the moment the step moves.
# Step 2 — now install the dependencies.
- run: yarn install --immutable
```

```yaml
# Correct: the constraint is real, invisible in the command, and stays true until the code changes.
# The setting `enableConstraintsChecks` in .yarnrc.yml runs `yarn constraints` as part of every
# install, which is why the cache is never allowed to skip this step.
- run: yarn install --immutable
```

- **Step narration (`# Step 1`, `// First,`, `// Now we…`) and change-context comments
  (`// Added for onboarding`, `# Changed per review`) are both disallowed.**

## Extraction Is a Gate, and a Comment in a Node File Is Banned

A genuine why is still not automatically a comment. Three rungs, each reached only because the one
above it failed:

1. **Name it.** Where a name carries the meaning without becoming laborious to read, that is the end
   of it, with no declaration, no block and no comment. `jsdoc/informative-docs` reports, at
   `error`, a block that restates the name it sits above.
2. **Extract and document it.** Where a name cannot carry the meaning (a constraint, a reason, a
   fact from outside the code), the explanation moves onto a declaration and becomes a doc. A
   literal becomes a constant, logic becomes a function, markup becomes a component, and one class
   inside a `className` is decided on its own terms; the four targets are the pages under
   `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/`.
3. **Comment it only where nothing can be named.**

- **Ask, before deciding whether the explanation is worth making, what would have to be named for
  the explanation not to be a comment.**
- **The test is whether the explanation describes something that could carry a name (a value, a
  function, a block of logic or a fragment of markup), never how large that thing is.**
- **An extraction whose block would restate its own name stopped one rung too low.** The repair is a
  better name with no block.
- **The gate takes only an explanation that has passed both tests a why is held to (no code in the
  repository states it, and a reader would get something wrong without it); one that fails either is
  deleted, never extracted.**

- **Extraction fails in one narrow situation: the explanation is about a relationship between
  statements that no single name spans, or about an expression whose meaning turns on a type
  parameter unresolved inside the body.** Everything else has somewhere to go, including a literal
  sitting inside markup.
- **Two sentences above a line mean the line needs a name, and two paragraphs mean the enclosing
  function is doing more than one thing and is split.**
- **What earns an extraction is the explanation, never the value: a trivial literal with nothing to
  explain stays where it is.**
- **In a node file a comment is not written: not `//`, not a non-JSDoc `/* */`.** Three exemptions
  follow.
- **The list of exemptions does not grow by analogy, and a comment written under one is still held
  to everything else on this page.**

- **A pragma directive is exempt from the ban.** This is a machine-readable instruction in comment
  syntax (an ESLint directive, a coverage pragma, a `cspell:` directive), read by a tool. The forms
  are `docs/wiki/practices/code-quality/guardrails/escape-hatches.md`, and a `cspell:` directive's
  is `docs/wiki/practices/code-quality/guardrails/spelling.md`.
- **A type coercion's safety is exempt from the ban, and the extraction is tried first.** The
  coercion sits inside an expression and the type parameter it turns on is unresolved inside the
  body.

  ```typescript
  // Preferred: the coercion becomes a named function, and the explanation becomes a doc on it.
  /**
   * Narrows the non-strict parse result to the branch of {@link ParsedUnitlessSize} that `O`
   * selects.
   *
   * A caller opting out of strict parsing is asking for the absent answer rather than an error,
   * which is a distinction the conditional type expresses and the compiler cannot check from inside
   * a body where `O` is still unresolved.
   */
  const asNonStrictSize = <O extends { strict?: boolean }>(): ParsedUnitlessSize<O> =>
    null as ParsedUnitlessSize<O>;
  ```

  ```typescript
  // Disallowed: the explanation stays a comment although the coercion could move into a named
  // function, as above, and carry it as a doc.
  // A caller opting out of strict parsing is asking for the absent answer rather than an error.
  return null as ParsedUnitlessSize<O>;
  ```

  The inline form survives only where the helper would have to be handed the locals one by one and
  its signature would restate the body. Its `--` form, a `Safe type coercion -- <reason>` comment on
  the coercion, is the inline `parseUnitlessSize` example in
  `docs/wiki/practices/code-quality/typescript/type-coercion.md`, which also owns when a coercion is
  legitimate at all.

- **A test case's context is exempt from the ban only where it cannot be had from the test's title,
  fixture or assertions.** This is a comment documenting the **case** (what state the fixture
  represents, what real condition it stands in for), never the code exercising it, and it is held to
  the strictest bar of the three. **Try the extraction first**: a fixture value whose choice carries
  the context becomes a named constant with a doc, and the title carries the condition the case
  stands in for.

  ```typescript
  // Disallowed: narrates the arrangement, which the three lines beneath it already show.
  it('drops a moment whose speaker left the room', () => {
    // Build a sitting with two speakers and remove one of them.
    /* ... */
  });
  ```

  ```typescript
  // Preferred: the value's choice is the constraint, so the constant carries it as a doc and every
  // case using the value meets it.
  /**
   * Defines the delay between a participant's last frame and the departure the capture agent
   * stamps.
   *
   * The agent stamps a departure 400 ms after the last frame, so a fixture inside that window is
   * the case operators hit and a wider gap tests nothing.
   */
  const DepartureStampDelayMs = 400;
  ```

  A spec file admits no comment, and `docs/wiki/practices/code-quality/testing/comments.md` fixes
  what a doc may sit on there. The inline form survives only outside a spec, in a shared fixture
  module whose arrangement no single name spans.

- **For code written into this repository now, by a person or an agent, the rule is absolute: a
  comment outside the three exemptions is a defect, not a judgment call.** How a review treats one
  on code arriving on a pull request is `docs/wiki/practices/workflow/code-review.md`, under _A
  Comment in a Node File Is Flagged, Never Blocked_.
- **Outside node files a comment remains a last resort rather than a banned form.** The gate is
  argued in `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`.

## Nothing That Can Go Stale Without a Code Change

- **A comment never carries information whose correctness is owned outside the file.** A tracker or
  spec reference is `docs/wiki/practices/code-quality/external-references.md`; the rest is
  historical context of every kind: the bug it fixed, the incident that motivated it, what the code
  replaced, who asked for it, when it landed. Comparative phrasing such as "a flatter version of the
  previous config" fails the same test.
- **What a comment says is why the code is shaped the way it is _today_.**

## A Comment Is Only as Specific as Its Point

- **A comment states a fact only as specifically as its purpose needs.** A count, an enumeration, a
  version, a line number, a figure or a word such as "currently" that nothing generates or checks is
  replaced with the general statement.
- **A specific that is the comment's point stays, and a tool produces or checks it.**
- The specifics, the test and the argument are
  `docs/wiki/practices/documentation/durable-statements.md`.

```yaml
# Disallowed: the count goes false the day a fourth job restores the cache.
# The three jobs below restore this cache, so its key has to match theirs.
- uses: actions/cache@v4

# Correct: the comment names what every restoring job shares, which no added job makes false.
# Every job that restores this cache derives the same key, so a change to the key reaches all of
# them.
- uses: actions/cache@v4
```

## A Comment Describes What Its Code Owns

A comment that is accurate can still describe a part of the system this file does not own: a default
applied by a caller, a timeout configured in the deployment, a limit a provider enforces. The test
is **coupling**: if the distant fact changed, would this code have to change too?

- **A comment records a distant fact only where changing that fact would force this code to change
  too.**

```yaml
# Disallowed: the timeout is configured in the deployment manifest, so changing it there makes this
# line wrong with nothing in this file edited.
# The job is given 30 minutes before the runner kills it.
- run: yarn seed:larder
```

```yaml
# Correct: the step is shaped around the constraint, so the coupling is real and invisible without
# the sentence.
# The provider rejects a token older than 60 minutes, so a seed that outruns it fails on resume
# rather than at the start, which is why the batch size is capped rather than the timeout raised.
- run: yarn seed:larder --batch 200
```

- **Where a default needs documenting and this file does not own it, move the default rather than
  describe it.** In a node file a member that owns its default states it with `@default`.

## Every Term Resolves Where It Sits

- **Every noun in a comment resolves against the lines beside it, or the comment has failed however
  true it is.**
- **Point at each noun and name what it refers to on screen.**
- **Fix both failures by naming the thing the sentence is about, at which point the comment has
  become a doc.** A noun resolving only in another file is the first failure; a noun resolving to
  two things is the second.

```typescript
/* Disallowed: the sentence could be about the header, the padding or the channel factor. */
// Leave room for the header.
const buffer = new Uint8Array(sampleRate * durationSeconds * channels * 2 + 44);
```

```typescript
/* Correct: the term is named, and what was a comment is now a doc on the constant. */
/**
 * Defines the size of the RIFF header a WAV file carries ahead of its sample data, in bytes.
 */
const WavHeaderBytes = 44;

const buffer = new Uint8Array(sampleBytes + WavHeaderBytes);
```

## A Comment States Behavior Exactly

- **A comment that is approximately true is worse than none.** Imprecision is the wrong verb, a
  condition stated as an outcome or an error path left out.

```typescript
/* Disallowed: it resolves only if the room is already closed, and otherwise waits a fixed timeout
   and rejects. */
// Resolves once the room has closed.
```

```typescript
/* Correct: the two outcomes and the condition separating them are stated. */
// Resolves immediately when the room is already closed, and otherwise rejects after the timeout
// without waiting for a close that may still arrive.
```

- **Changing described behavior means changing the comment in the same edit.** A comment left behind
  is a defect that change introduced. Nothing lints a comment's precision, or whether it still
  matches the behavior it describes; a review is its only checker.

## Banners Describe the File's Layout, Which Is Not the Code

- **Never carve a file into visual regions with a comment (a rule of dashes or equals signs, a boxed
  heading, a label bracketed by hyphens) in source, configuration or test files.**

```typescript
// Disallowed: a boxed heading that copies what `@ObjectType` and the exported name already state.
/* ---------------------------------------------------------------------------
   Response / read-model types (ObjectType -- never used as input).
   --------------------------------------------------------------------------- */

@ObjectType()
export class ArticleGql {
  @Field() cookbookId!: string;
}
```

```yaml
# Disallowed: each labels a region instead of the entry beneath it.
# ---- Jobs ----
# --- CACHE CONFIGURATION ---
# ============ HELPERS ============
```

- **Shorten the function rather than label its end with an end-of-block marker (`} // end if`,
  `}); // describe`, a label on a closing brace or JSX tag).**
- **A file needing banners to be navigable needs a split, per the 500-line ceiling in
  `docs/wiki/practices/code-quality/readability.md`.**

Nothing enforces the ban on banners and end-of-block markers: no rule in the shared configuration
reads comment content.

## Where a Comment Sits

- **A comment never shares a line with what it describes.** It sits on its own line, directly above
  it, unless a tool reads it from a fixed position, which it then keeps: the hex value trailing a
  colour token, per `docs/wiki/practices/code-quality/style/commenting/stylesheets/format.md`.
- **A space always follows the opener, whichever it is (`# `, `// `, `/* `).**

The multi-line block shape JavaScript and TypeScript use, deliberately the opposite of a JSDoc
block, is `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`.

## A Comment Is Prose

- **Write formal English, complete per `docs/wiki/practices/documentation/complete-sentences.md`,
  each sentence following from the one before it.** A comment assembled from three or four true
  observations with nothing connecting them is a set of notes.

```yaml
# Disallowed: three disconnected statements; the reason the step exists is left unstated.
# The cache is keyed on the lockfile. Constraints run during install. CI reuses the same key.
- run: yarn install --immutable
```

```yaml
# Correct: one thought carried through two sentences, the second depending on the first.
# The setting `enableConstraintsChecks` in .yarnrc.yml runs `yarn constraints` as part of every
# install, so a cache hit that skipped this step would also skip the only check that enforces the
# catalog.
- run: yarn install --immutable
```

- **Every sentence of a comment opens on a capital letter, not only the first.**
- **A sentence that would open on a lowercase reference (an identifier, a path, a package name, a
  flag) opens instead on a noun phrase naming what the reference is, with the reference inside it.**

```yaml
# Disallowed: the sentence opens on a lowercase flag.
# `--immutable` fails the install where the lockfile would change, so CI resolves no new version.
- run: yarn install --immutable
```

```yaml
# Correct: the sentence opens on a noun phrase that names the flag.
# The flag `--immutable` fails the install where the lockfile would change, so CI resolves no new
# version.
- run: yarn install --immutable
```

Paragraph shape (two to four sentences, a break where a second thought starts) is fixed in
`docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` and binds a comment the same
way.

## Deferred Work Leaves the Source

- **Never write a TODO, FIXME or XXX comment, in any file.** Deferred work is tracked in GitHub
  issues; when work cannot be completed now, surface it and prompt for an issue.
- **Delete dead code rather than commenting it out.** A commented-out workflow step or configuration
  block is the same defect.

## Line Length

- **Comments respect the 100-character limit in every file, packed close to it before wrapping
  rather than wrapped early.** No formatter wraps a comment (not Prettier in a `.ts` file, and not
  in a `.yml` one), so this is a manual edit made while writing it, and again when preparing a pull
  request.
- **The one exception is prose GitHub renders, which is never hard-wrapped at all, per
  `docs/wiki/practices/workflow/pr-descriptions.md`.**
