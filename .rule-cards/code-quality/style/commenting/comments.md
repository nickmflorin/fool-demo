<!-- Generated from .rule-library/code-quality/style/commenting/comments.md by `yarn rules:build` — edit the library file, never this one. Rule body: 3f2dba4687cb -->

# Comments and Deferred Work

These govern every comment in every file that can hold one: TypeScript and JavaScript, Python, Go,
YAML, shell, Markdown, and CSS, SCSS and Sass stylesheets. Content being valuable, whether business
context or a non-obvious fact, never earns an inline comment on its own, and naming and extraction
are tried first. The ESLint disable directive, itself written as a comment, is
`docs/wiki/practices/code-quality/guardrails/eslint.md`.

## Comment and Doc
- **In a non-node file (Python, Go, YAML, TOML, Markdown, Dockerfiles, shell and SQL), every comment form the language has is a comment, and this rule governs all of them.**
- **In a node file (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.mts` and `.cts`), `comment` is strictly the informal form, and never JSDoc.**
- **In a stylesheet (`.css`, `.scss` and `.sass`), `comment` is the informal form, and a doc is a form of its own, told apart by its delimiter.**
- **`JSDoc` is canonical, as a mass noun and with a head noun (`a JSDoc block`, `a JSDoc comment`).**
- **`a doc`, `docs`, `code docs`, `code documentation`, `formal documentation` and `doc string` are all correct.**
- **`a JSDoc comment` is the one place `comment` may attach to a doc; the bare word never refers to one.**
- **A Python docstring is documentation on the same reasoning and is not a comment; this rule reaches Python's `#` form and stops there.**

## Why, Never What
- **A comment is justified only to record _why_: a non-obvious constraint, a workaround, or a rationale the surrounding text cannot express.**
- **Step narration (`# Step 1`, `// First,`, `// Now we…`) and change-context comments (`// Added for onboarding`, `# Changed per review`) are both disallowed.**

## Extraction Is a Gate, and a Comment in a Node File Is Banned
- **Name it.**
- **Extract and document it.**
- **Comment it only where nothing can be named.**
- **Ask, before deciding whether the explanation is worth making, what would have to be named for the explanation not to be a comment.**
- **The test is whether the explanation describes something that could carry a name (a value, a function, a block of logic or a fragment of markup), never how large that thing is.**
- **An extraction whose block would restate its own name stopped one rung too low.**
- **The gate takes only an explanation that has passed both tests a why is held to (no code in the repository states it, and a reader would get something wrong without it); one that fails either is deleted, never extracted.**
- **Extraction fails in one narrow situation: the explanation is about a relationship between statements that no single name spans, or about an expression whose meaning turns on a type parameter unresolved inside the body.**
- **Two sentences above a line mean the line needs a name, and two paragraphs mean the enclosing function is doing more than one thing and is split.**
- **What earns an extraction is the explanation, never the value: a trivial literal with nothing to explain stays where it is.**
- **In a node file a comment is not written: not `//`, not a non-JSDoc `/* */`.**
- **The list of exemptions does not grow by analogy, and a comment written under one is still held to everything else on this page.**
- **A pragma directive is exempt from the ban.**
- **A type coercion's safety is exempt from the ban, and the extraction is tried first.**
- **A test case's context is exempt from the ban only where it cannot be had from the test's title, fixture or assertions.**
- **For code written into this repository now, by a person or an agent, the rule is absolute: a comment outside the three exemptions is a defect, not a judgment call.**
- **Outside node files a comment remains a last resort rather than a banned form.**

## Nothing That Can Go Stale Without a Code Change
- **A comment never carries information whose correctness is owned outside the file.**
- **What a comment says is why the code is shaped the way it is _today_.**

## A Comment Is Only as Specific as Its Point
- **A comment states a fact only as specifically as its purpose needs.**
- **A specific that is the comment's point stays, and a tool produces or checks it.**

## A Comment Describes What Its Code Owns
- **A comment records a distant fact only where changing that fact would force this code to change too.**
- **Where a default needs documenting and this file does not own it, move the default rather than describe it.**

## Every Term Resolves Where It Sits
- **Every noun in a comment resolves against the lines beside it, or the comment has failed however true it is.**
- **Point at each noun and name what it refers to on screen.**
- **Fix both failures by naming the thing the sentence is about, at which point the comment has become a doc.**

## A Comment States Behavior Exactly
- **A comment that is approximately true is worse than none.**
- **Changing described behavior means changing the comment in the same edit.**

## Banners Describe the File's Layout, Which Is Not the Code
- **Never carve a file into visual regions with a comment (a rule of dashes or equals signs, a boxed heading, a label bracketed by hyphens) in source, configuration or test files.**
- **Shorten the function rather than label its end with an end-of-block marker (`} // end if`, `}); // describe`, a label on a closing brace or JSX tag).**
- **A file needing banners to be navigable needs a split, per the 500-line ceiling in `docs/wiki/practices/code-quality/readability.md`.**

## Where a Comment Sits
- **A comment never shares a line with what it describes.**
- **A space always follows the opener, whichever it is (`# `, `// `, `/* `).**

## A Comment Is Prose
- **Write formal English, complete per `docs/wiki/practices/documentation/complete-sentences.md`, each sentence following from the one before it.**
- **Every sentence of a comment opens on a capital letter, not only the first.**
- **A sentence that would open on a lowercase reference (an identifier, a path, a package name, a flag) opens instead on a noun phrase naming what the reference is, with the reference inside it.**

## Deferred Work Leaves the Source
- **Never write a TODO, FIXME or XXX comment, in any file.**
- **Delete dead code rather than commenting it out.**

## Line Length
- **Comments respect the 100-character limit in every file, packed close to it before wrapping rather than wrapped early.**
- **The one exception is prose GitHub renders, which is never hard-wrapped at all, per `docs/wiki/practices/workflow/pr-descriptions.md`.**

Full rule: .rule-library/code-quality/style/commenting/comments.md
