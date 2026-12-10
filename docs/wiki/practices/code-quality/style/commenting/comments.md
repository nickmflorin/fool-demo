<!-- Rule-sync: 3f2dba4687cb -->

# Comments and Deferred Work

> Inaccurate comments are far worse than no comments at all. They delude and mislead. They set
> expectations that will never be fulfilled. They lay down old rules that need not, or should not,
> be followed any longer.
>
> Robert C. Martin, _Clean Code: A Handbook of Agile Software Craftsmanship_ (Prentice Hall, 2008)

This page sets when a comment earns its place, what it may contain, and where work that cannot be
done now is recorded, in every file type that has a comment syntax.

**Comment** is used on this page in the sense [Commenting](./index.md) fixes, which turns on whether
a file is a node file: one the TypeScript and JavaScript toolchain compiles, such as a `.ts` or an
`.mjs` file. In a non-node file a comment is every comment form the language has. In a node file it
is the informal form alone: `//`, and a `/* */` block that is not JSDoc. A JSDoc block is a doc
rather than a comment, held to [JSDoc](./jsdoc/index.md) instead of to this page. A stylesheet
splits the same way: `/* */` in CSS and `//` in SCSS are comments, and a guttered `/** */` or a
`///` is a doc, held to [Stylesheets](./stylesheets/index.md). Nothing on this page reaches a doc.
The clauses a doc shares with a comment, because their subject is prose in a source file rather than
the comment form (nothing that goes stale without a code change, the requirement that a description
of behavior be exactly true, a statement no more specific than its point, and the 100-character
limit), are stated for a doc beside the rest of its rules: the first two in
[What a Block Says](./jsdoc/content.md) and in
[What a Stylesheet Doc Says](./stylesheets/content.md), and the limit in [Format](./jsdoc/format.md)
and in the stylesheet [Format](./stylesheets/format.md). Stating them there keeps this page off a
write whose only prose is a doc.

## Content

A comment is a **failure**, not a courtesy. Every one of them records a place where the code did not
manage to say what it meant, and the discipline on this page follows from taking that literally
rather than as a figure of speech. The framing is not this repository's invention, and it is worth
reading in the words of the author it comes from:

> The proper use of comments is to compensate for our failure to express ourself in code. Note that
> I used the word _failure_. I meant it.
>
> Robert C. Martin, _Clean Code: A Handbook of Agile Software Craftsmanship_ (Prentice Hall, 2008),
> p. 54

That framing settles arguments the rules below would otherwise keep having one at a time. A comment
is not neutral, and it is not a kindness to whoever reads next, which is why content being genuinely
valuable never earns one on its own, and why extraction is applied before the question of whether
the explanation is worth making rather than after.

The default is therefore not "comment less" but "make the comment unnecessary". A comment describing
what something does is evidence that a name is missing, or that the thing it describes is doing too
much.

The real argument, and the reason nothing on this page is language-specific, is that prose beside
code has no mechanism keeping it true: nothing fails when the code changes and the comment does not.
That is as true of a YAML workflow step as of a TypeScript function, and a stale comment in a CI
file is arguably worse, because far fewer people read it.

The argument cuts the other way too: a comment is never favored merely because what it carries is
business context or non-obvious information. Good content does not earn inline placement. Content
stays inline only when both hold: it genuinely is non-obvious or business-level, and neither a named
extraction nor better naming can carry it. Extraction and naming are always tried first, and the
inline comment is what remains when they cannot.

The same argument decides what a comment may contain. Anything whose correctness is owned outside
the file (a ticket number, an incident, what the code used to be) has no mechanism keeping it true
either, and it goes stale without anyone touching the file.

### What Belongs Here

This page sets when a comment is justified, what it may contain, where it sits, and where deferred
work goes instead, for TypeScript, JavaScript, Python, Go, YAML, shell, CSS, SCSS and anything else
with a comment syntax.

### What Does Not

Five neighboring subjects have pages of their own:

- **Code documentation in TypeScript and JavaScript**, meaning JSDoc, the shape it takes and the
  declarations that earn one: [JSDoc](./jsdoc/index.md)
- **Code documentation in a stylesheet**: [Stylesheets](./stylesheets/index.md)
- **The terminology separating a comment from a doc**: [Commenting](./index.md)
- **How a Markdown page is structured and cross-referenced**:
  [documentation/](../../../documentation/index.md)
- **The ESLint disable directive**: [ESLint](../../guardrails/eslint.md)

## Why, Never What

A comment is justified only to record _why_: a non-obvious constraint, a workaround, or a rationale
the surrounding text cannot express.

```typescript
// Disallowed: narrates what the next line plainly shows.
// Loop over the items.
```

The same defect appears in a workflow, where it is more common and less often caught:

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

Step narration (`# Step 1`, `// First,`, `// Now we…`) and change-context comments
(`// Added for onboarding`, `# Changed per review`) are both disallowed. They describe the writing
of the file rather than the file, and the second goes stale the moment a second change lands.

## Extraction Is a Gate, Not an Alternative

A genuine "why" is still not automatically an inline comment. Where the language offers somewhere
better to put it (a named, documented declaration), that is where it goes; in TypeScript and
JavaScript that move is the subject of [Extraction](./jsdoc/extraction/index.md).

Extraction is worth stating as a **gate** rather than as an alternative, because as an alternative
it invites a judgment call made by an author who has just decided the explanation is worth making,
the moment they are least able to weigh it. As a gate it asks a question with a checkable answer:
**what would I have to name for this not to be a comment?** A value, a class list, a threshold, an
expression or a block of logic has a name available, and naming it moves the explanation onto a
declaration where every reader of that value meets it rather than only the reader who scrolls past
this line.

The gate stands above three rungs, each reached only because the one above it failed:

1. **Name it**: where a name carries the meaning without becoming laborious to read, that is the end
   of it, with no declaration, no block and no comment
2. **Extract and document it**: where a name cannot carry the meaning, the explanation moves onto a
   declaration and becomes a doc
3. **Comment it**: only where nothing can be named

The gate takes only an explanation that has already passed both tests a why is held to: no code in
the repository states it, and a reader would get something wrong without it. An explanation that
fails either is deleted, never extracted, because a constant or a component created to carry trivia
is the comment's defect with a declaration added.

Extraction fails in one narrow situation, and the narrowness is the point: the explanation is about
a **relationship between statements** that no single name spans, or about an expression whose
meaning turns on a type parameter unresolved inside the body. Those are real, and they are rare.
Everything else has somewhere to go, including a literal sitting inside markup, which is the case
missed most often.

The practical consequence is that an inline comment is what **remains** after extraction has been
attempted and failed. Reaching for one first, and asking afterwards whether it was justified,
inverts the order and is how a codebase accumulates prose nobody can act on.

A long explanation is a design signal. Logic that needs a detailed explanation to be understood in
place is too complex to be sitting in place: two sentences above a line means the line needs a name,
and two paragraphs means the enclosing function is doing more than one thing, so the fix is the
split. The best outcome is that nothing gets written at all. What earns an extraction is the
explanation and never the value, because extraction for its own sake produces a file of single-use
constants that reads worse than the expressions they replaced, and a constant or a component created
to carry trivia is the comment's defect with a declaration added.

**In a node file the remainder is smaller, and it is a closed list.** Everything on this page binds
there unchanged, but the last-resort disposition hardens into a prohibition: a `.ts`, `.tsx`, `.js`,
`.jsx`, `.mjs`, `.cjs`, `.mts` or `.cts` file has JSDoc and a declaration to hang it on, so a
comment is written only for a pragma directive (a machine-readable instruction to a tool, such as an
ESLint directive), a type coercion's safety, or a test case's context.
[Extraction](./jsdoc/extraction/index.md) states the three and shows what replaces everything else.
Of the narrow situation in which extraction fails, the type-parameter half survives in those files
as the second exemption, once moving the coercion into a named function has been tried, because that
move gives the explanation a declaration surfaced at every call site, which an inline comment on the
coercion is not. The relationship between statements survives only outside those files, where no doc
form exists to move the explanation onto, and in a spec file the third exemption's bar is never met:
[Comments in a Spec File](../../testing/comments.md) admits no comment there, and fixes where the
constraint a comment was reaching for goes instead.

The ban applies in two postures. Code written into this repository now, by a person or an agent, is
held to it absolutely: a comment outside the three exemptions is a defect, not a judgment call. How
a review treats one on code arriving on a pull request is
[Code Review](../../../workflow/code-review.md), under _A Comment in a Node File Is Flagged, Never
Blocked_. The difference is who pays for the fix: a session writing the code can make the extraction
as it writes, and a reviewer asking for one on someone else's change is asking for a rewrite the
change did not set out to make.

## Nothing That Can Go Stale Without a Code Change

Change-context comments are one instance of a wider ban. A comment must never carry information
whose correctness is owned by something outside the file. A PR, issue or ticket number and a spec or
review reference are [External References](../../external-references.md), which bans them from every
surface, comments included. The rest is historical context of every kind: the bug it fixed, the
incident that motivated it, what the code replaced, who asked for it, when it landed. Comparative
phrasing such as "a flatter version of the previous config" fails the same test, and is wrong once
the thing it compares against is gone.

None of that information is lost by leaving it out. It lives in commit messages, pull request bodies
and the tracker, and `git blame` connects any line to all three. What a comment cannot get from
`git blame` is why the code is shaped the way it is _today_, which is the one thing it should say.

## A Comment Is Only as Specific as Its Point

A comment can be present-tense, owned by its file and still go false with nothing in it edited,
because it counted or listed something the next ordinary change adds to. A comment states a fact
only as specifically as its purpose needs: a count, an enumeration, a version, a line number, a
figure or a word such as "currently" that nothing generates or checks becomes the general statement,
unless the specific is the comment's point, in which case a tool holds it. The argument, which
reaches pages and blocks as well as comments, is
[Durable Statements](../../../documentation/durable-statements.md).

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

The staleness ban in _Nothing That Can Go Stale Without a Code Change_ is organized by what a
comment is _about_. There is a second axis, and a comment can fail on it while passing every test of
that ban: it can be technical, present-tense and accurate, and still describe a part of the system
this file does not own.

The recurring shape is a comment documenting a value set somewhere else: a default applied by a
caller, a timeout configured in the deployment, a limit a provider enforces and this file merely
receives. Nothing here changes when that value does, so nothing reports the drift, and the comment
is wrong from the next deploy onward with the code around it untouched.

Mentioning another system is not banned, and the difference matters because a comment recording a
dependency and a comment copying a value look identical on the page. What separates them is
**coupling**: if the distant fact changed, would this code have to change too? Where the answer is
yes, the comment records a dependency the code already carries and cannot express, which is the one
thing a comment is for. Where the answer is no, the comment is a copy.

```yaml
# Disallowed: the timeout is configured in the deployment manifest. Change it there and this line is
# wrong, with nothing in this file edited and nothing reporting it.
# The job is given 30 minutes before the runner kills it.
- run: yarn seed:larder
```

```yaml
# Correct: the constraint is one this step is shaped around — exceed it and the step starts failing
# — so the coupling is real and invisible without the sentence.
# The provider rejects a token older than 60 minutes, so a seed that outruns it fails on resume
# rather than at the start, which is why the batch size is capped rather than the timeout raised.
- run: yarn seed:larder --batch 200
```

Where a default needs documenting and this file does not own it, the fix is to move the default
rather than to describe it. In a node file that move is [Extraction](./jsdoc/extraction/index.md),
and a member that owns its default states it with `@default`, a fact the file now owns.

## Every Term Resolves Where It Sits

A comment that survives the gate still has to land. The reader has the comment and the lines beside
it and nothing else, so every noun in it resolves against those lines or the comment has failed,
however true it is.

Two failures leave a noun unresolved, and they look different on the page. The first is a comment
whose meaning the author had and did not write down, recognizable because answering "what does this
mean?" needs another file open. The second is a comment whose referent is ambiguous: it explains a
term in an expression that has several, and does not say which.

```typescript
/* Disallowed: which part of the expression is the sentence about — the header, the padding, or the
   channel factor? A reader has to guess, and two of the three guesses are wrong. */
// Leave room for the header.
const buffer = new Uint8Array(sampleRate * durationSeconds * channels * 2 + 44);
```

```typescript
/* Correct: the term is named, so the sentence has exactly one subject and the expression reads
   without it — and what was a comment is now a doc on the constant. */
/**
 * Defines the size of the RIFF header a WAV file carries ahead of its sample data, in bytes.
 */
const WavHeaderBytes = 44;

const buffer = new Uint8Array(sampleBytes + WavHeaderBytes);
```

The check is mechanical and worth running on a comment that has already passed everything else:
**point at each noun in the sentence and name what it refers to on screen.** A noun resolving only
in another file is the first failure; a noun resolving to two things is the second. Both are fixed
by the same move: name the thing the sentence is about, at which point the comment has become a doc
on a declaration. That move is the extraction gate arriving from the other direction.

## A Comment States Behavior Exactly

A comment that is approximately true is worse than no comment, because it is believed. This
repository is strict about which comments survive, and strictness has a consequence: a reader who
finds one assumes it earned its place and reads it instead of the code. That is the whole return on
the discipline, and an imprecise sentence spends it.

Imprecision in a comment is not vagueness. It is a sentence close enough to read as correct and
different enough to act on wrongly: the wrong verb, a condition stated as an outcome, an error path
left out.

```typescript
/* Disallowed: it does not resolve when the room closes. It resolves if the room is already closed,
   and otherwise waits a fixed timeout and rejects. A caller reading this awaits it in a hot path.
   */
// Resolves once the room has closed.
```

```typescript
/* Correct: the two outcomes and the condition separating them are all stated, so a caller can see
   the timeout without opening the body. */
// Resolves immediately when the room is already closed, and otherwise rejects after the timeout
// without waiting for a close that may still arrive.
```

The obligation follows the code. A comment describing behavior is part of the thing it sits on, so
changing that behavior means changing the comment in the same edit. A comment left behind by a
change is a defect that change introduced rather than one it inherited.

Nothing lints a comment's precision, and a review is the only checker it has:
[Code Review](../../../workflow/code-review.md) carries it as the fourth thing a comment is read
for, after whether it exists, what it says and how it says it.

## Banners Describe the File's Layout, Which Is Not the Code

A comment that carves a file into visual regions (a rule of dashes or equals signs, a boxed heading,
a label bracketed by hyphens) is disallowed, in source, configuration and test files alike. Two
kinds of comment are already banned above for describing something other than the code: step
narration describes the writing of the code, and change context describes its history. A banner is
the third, and what it describes is the file's layout.

```typescript
// Disallowed: a boxed heading labeling the declarations beneath it, a second copy of what
// `@ObjectType` and the exported name already state.
/* ---------------------------------------------------------------------------
   Response / read-model types (ObjectType -- never used as input).
   --------------------------------------------------------------------------- */

@ObjectType()
export class ArticleGql {
  @Field() cookbookId!: string;
}
```

```typescript
// Correct: `@ObjectType` and the exported name already say this is a read-model type, so the banner
// was a second copy of what the declaration states.
@ObjectType()
export class ArticleGql {
  @Field() cookbookId!: string;
}
```

The **end-of-block marker** is the same defect in its smallest form: `} // end if`,
`}); // describe`, a label on a closing brace or on a closing JSX tag. It describes the file's
layout rather than the code, and wanting one is a signal the function has grown past the point where
its own structure is visible, which is a reason to shorten the function rather than to label its
end.

The one-line forms are the same defect at a smaller scale, and they are at least as common in
configuration as in source:

```yaml
# Disallowed: each labels a region instead of the entry beneath it.
# ---- Jobs ----
# --- CACHE CONFIGURATION ---
# ============ HELPERS ============
```

The argument is the one running through this page. A banner labels a region whose contents the
filename, the keys and the declarations already name, so it duplicates information the file carries,
and nothing keeps the duplicate true. Move a declaration out of the region and the label above it
describes a set it no longer contains; no compiler, test or linter reads the label, so nothing
reports the drift.

What a banner compensates for is length. A file that needs one to be navigable has grown past the
point where its seams are visible, and the answer is to split it along those seams. The 500-line
ceiling in [Readability](../../readability.md) exists to force that split before a divider starts to
look necessary.

Nothing enforces this. `@stylistic/spaced-comment` in
`tooling/eslint/src/configs/base/stylistic.mjs` lists `'*'`, `'-'` and `'~'` among its exceptions,
so a dash rule passes lint cleanly, and no rule in the shared configuration reads comment content at
all. In a YAML file `yml/spaced-comment` in `tooling/eslint/src/configs/base/yml.mjs` lints the
space after the opener and nothing more, so a banner's content goes unchecked there too.

The convention governs new and modified code. The TypeScript files still carrying a banner are one
search away:

```bash
# Files carrying a rule of three or more divider characters inside a comment.
git grep -lE '(//|/\*)[ \t]*[-=*_~#]{3,}' -- '*.ts' '*.tsx'
```

Clearing the existing banners is not the work: delete the banners in a region already being edited,
and leave the rest to the change that touches them.

## Where a Comment Sits

A comment never shares a line with what it describes; it sits on its own line directly above it. A
space follows the opener, whichever the syntax uses (`# `, `// `, `/* `).

The one exception is a comment a tool reads from a fixed position, which keeps that position: the
hex value trailing a colour token, which [Format](./stylesheets/format.md) keeps at the end of the
declaration's line. The hex is data a tool parses rather than prose for a reader, so moving it above
the declaration would break the tool that reads it and buy the reader nothing.

The multi-line block shape that JavaScript and TypeScript use, and why it is deliberately the
opposite of a JSDoc block, are in [Format](./jsdoc/format.md).

## A Comment Is Prose

Write formal English, in sentences
[Complete Sentences](../../../documentation/complete-sentences.md) holds complete, and write them as
**prose**, each sentence following from the one before it. The failure this exists to catch is a
comment assembled from three or four true observations with nothing connecting them, which reads as
a set of notes rather than as an explanation, and which leaves the reader to work out which fact was
the point.

```yaml
# Disallowed: three disconnected statements. Each is true, none leads anywhere, and the reason the
# step exists is left for the reader to assemble.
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

Every sentence of a comment opens on a capital letter, and the requirement reaches each sentence,
not only the first. A sentence that would open on a lowercase reference (an identifier, a path, a
package name, a flag) opens instead on a noun phrase naming what the reference is, with the
reference inside it. The two words the noun phrase costs tell a reader who does not know the
reference what kind of thing it is, and keep the comment reading as prose rather than as a label
followed by a note. [What a Block Says](./jsdoc/content.md) holds a JSDoc block to the same opening.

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

The shape of a paragraph (how many sentences it runs, and where a break goes when a second thought
starts) is owned by [What a Block Says](./jsdoc/content.md), together with the ordering rule that
decides what each paragraph carries. It reads there as a rule about docs; it is the same rule, and a
comment is held to it wherever one is still written.

## Deferred Work Leaves the Source

No TODO, FIXME or XXX comments, in any file. Deferred work is tracked in GitHub issues.

A TODO in source is invisible to planning: it does not appear in a backlog, nobody is assigned to
it, and it outlives the context that motivated it. The reader who finds it two years on cannot tell
whether it still matters. Surface the work and raise an issue instead.

Delete dead code rather than commenting it out. Git history is the archive, and it is a better one:
commented-out code is indistinguishable from code someone intended to restore next week. A
commented-out workflow step or configuration block is the same defect, and tends to survive longer,
because nothing compiles it and nothing tests it.

## Line Length

Comments respect the 100-character limit in every file, packed close to it before wrapping rather
than wrapped early. No formatter wraps a comment (not Prettier in a `.ts` file, and not in a `.yml`
one), so this is a manual edit made while writing it, and again when preparing a pull request.

The one exception is prose GitHub renders rather than a file carrying it, which is never
hard-wrapped at all: [PR Descriptions](../../../workflow/pr-descriptions.md) governs pull request,
issue and review bodies, where an author-inserted break is a rendering defect rather than
formatting.
