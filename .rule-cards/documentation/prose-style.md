<!-- Generated from .rule-library/documentation/prose-style.md by `yarn rules:build` — edit the library file, never this one. Rule body: f8ffb4ba2ab0 -->

# Prose Style

This rule sets how documentation prose is written, wherever it appears. The upstream calls this
repository declined are listed at the end, so nobody "fixes" toward them.

## The Surfaces This Reaches
- **Voice, Precision, AI-Generated Tells and Lists reach a comment or a block unchanged.**
- **Structure, Comparisons, Examples and Links, Placeholders and Naming do not reach a comment or a block, because they are about a document.**
- **Nothing in this rule is a reason to write a block.**

## Voice
- **Write in the active voice.**
- **Write in the present tense, unless describing genuinely future behavior.**
- **Write steps in the imperative: `Run the seed`, not `You will need to run the seed`.**
- **Never write `easy`, `simple`, or `quick`: if it were, the sentence would not need to say so.**
- **Never write filler: `very`, `just`, `really`, `simply`.**
- **Never ask a rhetorical question.**
- **Never write an em dash (the character U+2014), in prose, in a comment or in a docstring.**
- **A clause an em dash would set off is its own sentence, follows a colon, or sits in parentheses or commas.**
- **A table marks an empty cell with a plain hyphen (`-`), never an em dash.**
- **The ban reaches new text and text a change already edits.**

## Precision
- **Earn every detail: cut a number, name, or implementation detail that does not change what the reader does or understands.**
- **What survives is exact, with no weasel words (`significantly`, `many`, `often`, `typically`, `generally`) and no vague quantifiers (`near-zero`, `sub-second`, `most requests`).**
- **Give the figure and where it came from.**
- **Use an imprecise phrase ("minutes rather than seconds", "an order of magnitude") for a figure that would need re-measuring to stay true.**
- **Give the exact figure only where it is stable, where it is the point, or where a command beside it produces it.**
- **The second-read test: every sentence parses in one read at speech pace, naming its subject, its action and the consequence, and one that needs a second pass is rewritten.**

## AI-Generated Tells
- **Never write summary-style transitions recapping the previous paragraph (`With this setup complete, …`).**
- **Never write stop-start fragments splitting one dependent idea into choppy sentences.**
- **Never write spec-sheet voice that reads like a datasheet (`provides`, `is configurable`, `is explicitly labeled`).**
- **Never write cold-open body paragraphs with no antecedent.**
- **Never write personified artifacts performing human-physical actions.**
- **Never write reused template framing not specific to the page (`The question most teams face is whether …`).**

## Structure
- **A heading carries its own subject, in every markdown file the rule trees included: `Caveats when self-hosting`, never a bare `Caveats`.**
- **Every major section opens with the sentence that carries its point.**
- **Acronyms are spelled out on first use: `Content Security Policy (CSP)`.**
- **A paragraph covering two ideas is split.**
- **Every term is defined on first use, with a link to the page that owns it.**

### Headings Carry Structure, and Bold-Lead Paragraphs Do Not
- **Use sub-headings over bold-lead paragraphs.**
- **Content goes between a parent and its first child.**
- **A group heading carries an overview.**

## Lists
- **Three or more list-shaped items become a list, introduced with a colon.**
- **In the bold-term form, the description opens in lowercase.**
- **Put no periods on items that are not full sentences.**

## Comparisons
- **A document shows a comparison as a table or a diagram, never as paragraphs.**
- **A table has one row per item and one column per attribute.**
- **Prose stays right for a single fact, for steps that run in order, and for the reason something is so.**
- **A change that edits a paragraph comparing items converts it**, and a page the change does not touch is never swept, per `docs/wiki/practices/workflow/change-scope.md`.

## Examples and Links
- **Never end a document with a pointer to "the full example file": the document carries what the reader needs (`docs/wiki/practices/documentation/code-examples.md` governs the blocks themselves).**
- **Anchor text names the destination.**
- **A bare URL is never anchor text, and neither is `here` or `link`.**

## Placeholders and Units
- **Text placeholders for a value written into an example (a token, a key, an ID, a secret) are descriptive `snake_case`: `your_access_token_here`, never `<TOKEN>`, `xxx`, `your-token`, or `ABC123`.**
- **Number placeholders count up: `1234567890123`.**
- **Data sizes and durations take a space and the unit's case: `64 KB`, `200 ms`; bare seconds are `30s`.**
- **Counts are numerals: `8 deployments`, not `eight`.**

## File Naming
- **Markdown files are named in hyphen-case.**
- **`README.md` and `index.md` keep their conventional names and are never renamed.**

## Tone by Division
- **A page under `wiki/practices/` is argued: it states the rule and makes the case.**
- **A rule under `.rule-library/` is stated: the requirement, dense by form, per `documentation/rule-library-voice.md`.**
- **A page under `wiki/reference/` is neutral and quotable.**
- **A runbook inside `reference/` is terse and direct, because the reader is mid-task.**
- **Terse means short sentences rather than fragments.**

## What a Tool Backstops and What This Rule Carries
- **Prettier, CSpell and `docs:structure:check` hold wrapping, spelling and section length, so this rule asks for none of them.**
- **This rule carries voice and the tells, which no tool reads.**
- **The markdown scope is `**/\*.md`.** The repository holds no `.mdx` file, and a glob for one would attach to nothing.

## Deliberate House Calls (not adopted from upstream)
- **Prose hard-wraps at 100 (`.prettierrc.yaml` `proseWrap: always`); GitHub-rendered bodies are the one exception (`docs/wiki/practices/workflow/pr-descriptions.md`).**
- **Headings stay Title Case.**
- **The wiki argues in a declarative register, with no mandatory `you`, no required contractions and no sentence-length cap.**
- **Straight quotes and three-dot ellipses stay; curly quotes and non-breaking spaces are grep-hostile in source.**

Full rule: .rule-library/documentation/prose-style.md
