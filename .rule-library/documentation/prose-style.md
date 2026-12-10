---
description:
  'Documentation prose, in markdown and in source comments and JSDoc alike: active voice, precise
  claims, no AI-generated tells, descriptive structure, real placeholders and exact units'
paths:
  - '**/*.md'
  - '**/*.<yaml>'
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<generated-file>']
  anticipates: ['**/*.py']
  text: ['comment', 'jsdoc']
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
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.prose', 'documentation.comments', 'documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/prose-style.md -->

# Prose Style

This rule sets how documentation prose is written, wherever it appears. The upstream calls this
repository declined are listed at the end, so nobody "fixes" toward them.

## The Surfaces This Reaches

The rule reaches every markdown document (wiki pages, rule files, records prose, READMEs) and every
comment and JSDoc block in source. Its sections divide by whether they reach a comment or a block:

| Section                                                          | Reaches a comment or a block   |
| ---------------------------------------------------------------- | ------------------------------ |
| Voice, Precision, AI-Generated Tells, Lists                      | Yes, unchanged                 |
| Structure, Comparisons, Examples and Links, Placeholders, Naming | No, these are about a document |

Whether a block should exist at all is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`, and this rule never
asks it: nothing here is a reason to write a block.

- **Voice, Precision, AI-Generated Tells and Lists reach a comment or a block unchanged.**
- **Structure, Comparisons, Examples and Links, Placeholders and Naming do not reach a comment or a
  block, because they are about a document.**
- **Nothing in this rule is a reason to write a block.**

## Voice

- **Write in the active voice.** To test a sentence, append "by monkeys": if it still parses,
  rewrite it (`the config is read by monkeys` parses; `the loader reads the config` does not).
- **Write in the present tense, unless describing genuinely future behavior.**
- **Write steps in the imperative: `Run the seed`, not `You will need to run the seed`.**
- **Never write `easy`, `simple`, or `quick`: if it were, the sentence would not need to say so.**
- **Never write filler: `very`, `just`, `really`, `simply`.**
- **Never ask a rhetorical question.**
- **Never write an em dash (the character U+2014), in prose, in a comment or in a docstring.**
  - **A clause an em dash would set off is its own sentence, follows a colon, or sits in parentheses
    or commas.**

  ```markdown
  Disallowed: The loader reads the config — every key, including the optional ones — before boot.

  Correct: The loader reads the config before boot, every key included (the optional ones too).
  ```

  - **A table marks an empty cell with a plain hyphen (`-`), never an em dash.**
  - **The ban reaches new text and text a change already edits.** An em dash already on a line a
    change edits converts with that change and is never swept, per
    `docs/wiki/practices/workflow/change-scope.md`.

  <!-- forward-ref: #3231: the em dash sweep over changed markdown lines and source comments -->

  > **Forward reference.** The `jsdoc` check reports an em dash only inside a JSDoc block a change
  > adds or edits, at `Stop`, at a commit and in CI through `yarn jsdoc:changed`. Nothing reports
  > one on a markdown line or in a `//`, `/* */` or `#` comment; a sweep will add that. Until it
  > lands the ban binds there as a convention.

## Precision

- **Earn every detail: cut a number, name, or implementation detail that does not change what the
  reader does or understands.**
- **What survives is exact, with no weasel words (`significantly`, `many`, `often`, `typically`,
  `generally`) and no vague quantifiers (`near-zero`, `sub-second`, `most requests`).**
- **Give the figure and where it came from.**

```markdown
Disallowed: The check is fast and typically adds little overhead.

Correct: The check runs in under a second against the whole rule library, so it fits the pre-commit
hook's budget.
```

The exception is a figure that would need re-measuring to stay true: a timing that moves with the
machine, a count that changes with every ordinary edit, a size that moves with a dependency. There
the imprecise phrase is correct ("minutes rather than seconds", "an order of magnitude"). Give the
exact figure only where it is stable, where it is the point, or where a command beside it produces
it.

- **Use an imprecise phrase ("minutes rather than seconds", "an order of magnitude") for a figure
  that would need re-measuring to stay true.**
- **Give the exact figure only where it is stable, where it is the point, or where a command beside
  it produces it.**
- **The second-read test: every sentence parses in one read at speech pace, naming its subject, its
  action and the consequence, and one that needs a second pass is rewritten.**

Having a subject and a finite verb at all is
`docs/wiki/practices/documentation/complete-sentences.md`.

## AI-Generated Tells

Each of these reads as generated text and is banned:

- **Never write summary-style transitions recapping the previous paragraph
  (`With this setup complete, …`).** Pivot to the next point instead.
- **Never write stop-start fragments splitting one dependent idea into choppy sentences.** A line
  with no subject or no finite verb is `docs/wiki/practices/documentation/complete-sentences.md`'s.
- **Never write spec-sheet voice that reads like a datasheet (`provides`, `is configurable`,
  `is explicitly labeled`).**
- **Never write cold-open body paragraphs with no antecedent.** Carry the prior subject forward.
- **Never write personified artifacts performing human-physical actions.**

  ```markdown
  Disallowed: Hand the browser a URL and it walks the redirect chain.

  Correct: The browser fetches the URL and follows the redirects.
  ```

- **Never write reused template framing not specific to the page
  (`The question most teams face is whether …`).**

## Structure

- **A heading carries its own subject, in every markdown file the rule trees included:
  `Caveats when self-hosting`, never a bare `Caveats`.** The requirement and its argument are
  `docs/wiki/practices/documentation/section-structure.md`'s.
- **Every major section opens with the sentence that carries its point.**
- **Acronyms are spelled out on first use: `Content Security Policy (CSP)`.**
- **A paragraph covering two ideas is split.**
- **Every term is defined on first use, with a link to the page that owns it.**

### Headings Carry Structure, and Bold-Lead Paragraphs Do Not

- **Use sub-headings over bold-lead paragraphs.** A run of paragraphs each opening on a bold phrase
  and a colon (`**Some point:** and then the paragraph`) takes a sub-heading per topic at the next
  level instead. The bold-term form is a list item and never a paragraph opener.
- **Content goes between a parent and its first child.** A heading is never followed directly by a
  sub-heading: the parent states its topic first.

  ```markdown
  <!-- Disallowed: the parent heading carries nothing of its own. -->

  ## Parent Heading

  ### Child Heading

  The child's content.

  <!-- Correct: the parent states its topic before the children divide it. -->

  ## Parent Heading

  The topic, in a paragraph of its own.

  ### Child Heading

  The child's content.
  ```

- **A group heading carries an overview.** A heading that groups sub-headings as the members of a
  set opens with the set shape `docs/wiki/practices/documentation/section-structure.md` declares, in
  a file that rule holds to it. A group heading in the rule trees takes no set shape and is held to
  the bullet above.

Nothing checks the three heading rules of this section.

## Lists

- **Three or more list-shaped items become a list, introduced with a colon.**
- **In the bold-term form, the description opens in lowercase.** The form is
  `- **Term**: description`.
- **Put no periods on items that are not full sentences.**

## Comparisons

- **A document shows a comparison as a table or a diagram, never as paragraphs.** A comparison sets
  two or more items, states, settings or kinds against the same attributes, such as what each does,
  where it is set and who it reaches.
- **A table has one row per item and one column per attribute.** A comparison with a shape
  (branches, or states and the moves between them) is a diagram, per
  `docs/wiki/practices/documentation/diagrams.md`.
- **Prose stays right for a single fact, for steps that run in order, and for the reason something
  is so.** A comparison inside such a paragraph moves into a table beside it, and the paragraph
  keeps the rest.
- **A change that edits a paragraph comparing items converts it**, and a page the change does not
  touch is never swept, per `docs/wiki/practices/workflow/change-scope.md`.

```markdown
Disallowed: three channels compared in a paragraph, so the reader builds the grid themselves.

Email is sent at once and a user can turn it off. Push is sent at once and a user cannot turn it
off. SMS is batched hourly and a user can turn it off.

Correct: the same comparison, one row per channel and one column per attribute.

| Channel | Sent           | A user can turn it off |
| ------- | -------------- | ---------------------- |
| Email   | At once        | Yes                    |
| Push    | At once        | No                     |
| SMS     | Batched hourly | Yes                    |
```

## Examples and Links

- **Never end a document with a pointer to "the full example file": the document carries what the
  reader needs (`docs/wiki/practices/documentation/code-examples.md` governs the blocks
  themselves).**
- **Anchor text names the destination.**
- **A bare URL is never anchor text, and neither is `here` or `link`.**

## Placeholders and Units

- **Text placeholders for a value written into an example (a token, a key, an ID, a secret) are
  descriptive `snake_case`: `your_access_token_here`, never `<TOKEN>`, `xxx`, `your-token`, or
  `ABC123`.** The ban does not reach a command or path template, where `<name>` marks a slot the
  reader fills:

  ```text
  Correct: a command template, where the angle brackets mark a slot for the reader.
    git rebase origin/<base>

  Disallowed: a secret's value written as a bracketed placeholder.
    STRIPE_SECRET_KEY=<TOKEN>
  ```

- **Number placeholders count up: `1234567890123`.**
- **Data sizes and durations take a space and the unit's case: `64 KB`, `200 ms`; bare seconds are
  `30s`.**
- **Counts are numerals: `8 deployments`, not `eight`.**

## File Naming

- **Markdown files are named in hyphen-case.** The full set is
  `docs/wiki/practices/code-quality/code-organization/file-names.md`.

```text
Correct: docs/wiki/practices/documentation/prose-style.md
Disallowed: docs/wiki/practices/documentation/ProseStyle.md, prose_style.md
```

- **`README.md` and `index.md` keep their conventional names and are never renamed.**

## Tone by Division

| Where                        | Register                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `wiki/practices/`            | Argued: it states the rule and makes the case                                     |
| `.rule-library/`             | Stated: the requirement, dense by form, per `documentation/rule-library-voice.md` |
| `wiki/reference/`            | Neutral, quotable                                                                 |
| Runbooks inside `reference/` | Terse and direct, because the reader is mid-task                                  |

- **A page under `wiki/practices/` is argued: it states the rule and makes the case.**
- **A rule under `.rule-library/` is stated: the requirement, dense by form, per
  `documentation/rule-library-voice.md`.**
- **A page under `wiki/reference/` is neutral and quotable.**
- **A runbook inside `reference/` is terse and direct, because the reader is mid-task.**
- **Terse means short sentences rather than fragments.**
  `docs/wiki/practices/documentation/complete-sentences.md` binds a runbook as it binds an argued
  page.

## What a Tool Backstops and What This Rule Carries

| Concern                                         | Held by                               |
| ----------------------------------------------- | ------------------------------------- |
| Line wrapping at 100                            | Prettier, through `proseWrap: always` |
| Spelling                                        | CSpell                                |
| Section length ceilings                         | `yarn docs:structure:check`           |
| Voice, precision, tells, heading and list shape | This rule, and review                 |

- **Prettier, CSpell and `docs:structure:check` hold wrapping, spelling and section length, so this
  rule asks for none of them.**
- **This rule carries voice and the tells, which no tool reads.**
- **The markdown scope is `**/\*.md`.** The repository holds no `.mdx` file, and a glob for one
  would attach to nothing.

## Deliberate House Calls (not adopted from upstream)

These calls are kept against the upstream `vercel-labs/writing-guidelines`, per
`docs/wiki/practices/workflow/rule-precedence.md`:

- **Prose hard-wraps at 100 (`.prettierrc.yaml` `proseWrap: always`); GitHub-rendered bodies are the
  one exception (`docs/wiki/practices/workflow/pr-descriptions.md`).**
- **Headings stay Title Case.**
- **The wiki argues in a declarative register, with no mandatory `you`, no required contractions and
  no sentence-length cap.** Declarative is the default rather than a ban: a document telling a
  reader to perform steps in order writes each step in the imperative and names the reader as `you`
  elsewhere, per `docs/wiki/practices/documentation/complete-sentences.md`.
- **Straight quotes and three-dot ellipses stay; curly quotes and non-breaking spaces are
  grep-hostile in source.**
