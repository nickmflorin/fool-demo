# Review Focus Areas

This page states what an automated review sweeps, what it holds each item to, and what it reads
first.

A rule states what an author does, for every file its globs reach. A focus area is written for the
review itself, about one subject: what to enumerate in a diff, which rules to read each item
against, what to raise that no rule lists, and which external document to have in hand before
judging.

## A Focus Area Is an Authority

What authority a focus area carries in a review, and how its findings are rated, is
`docs/wiki/practices/workflow/code-review.md`, under "Severity Is Consequence; Authority Is
Posture".

- A focus area lives in this directory with no `select.acts`, no `hold` entry, and a `review` entry
  in `enforcement` whose `reviewers` name the reviews that apply it, so it loads on no operation.
  **This directory is what makes it a lens**, and `yarn rules:check` requires the directory and the
  empty operations to agree.
- Nothing links a lens into `.claude/rules/`, so no session attaches it on read.
- A lens naming `copilot` gets a mirror carrying `excludeAgent: 'cloud-agent'`, so Copilot's review
  reads it and Copilot's cloud agent does not.
- A focus area carries its authority from the commit that lands it on `main`, so a file added here
  is reviewed as a change to what every review requires.
- Loading on no operation alone does not make a lens. A rule elsewhere in the library selects no act
  to say it reaches reviews and nothing else (`.rule-library/workflow/code-review.md` does), and it
  stays a rule with its argued page in `docs/wiki/practices/`.

## The File Format

One subject per file, named in hyphen-case. Frontmatter answers **when** the area applies, **what it
is** in one line, and **what to read**; the body answers **what to watch for**. `select` names no
act, the `review` entry in `enforcement` names the reviews that apply the area, and `description` is
required as on every library file.

```markdown
---
description: 'Every added effect enumerated and ruled on, one at a time'
paths:
  - '**/*.tsx'
select: {}
enforcement:
  - type: 'review'
    reviewers:
      - 'claude'
      - 'copilot'
    classifications:
      - 'correctness.react'
sources:
  - url: https://react.dev/learn/you-might-not-need-an-effect
    look-for: which effect bodies belong in render, in an event handler, or in a key
---

# Effects Are Swept, Not Read in Passing

Enumerate every added effect and rule on each one explicitly, rather than judging them as they come
up.
```

### `paths`

The same glob grammar the rule trees use, matched by the same matcher. An area applies as soon as
**one** changed file matches one glob.

**A lens with no `paths` key is an error**, and `yarn rules:check` reports the omission. Here an
absent `paths` does not mean always-on, as it does for a rule. An area that applies everywhere says
so, sparingly, because an always-on area is paid for by every review of every pull request:

```yaml
paths:
  - '**/*'
```

### `select.content`

Optional. A list of regular-expression sources naming the constructs the area reviews. Where a lens
declares `select.content` and the review passes its diff, the lens loads only where a changed file
its `paths` match adds a line matching one of the patterns, so a lens is not paid for on a diff that
carries nothing it reviews:

```yaml
select:
  content:
    - '\bawait\b'
    - '\bPromise\.'
```

- **`paths` stays the first filter**, and `select.content` narrows it. A lens with no
  `select.content` loads on `paths` alone, and so does every lens when the bundler is given no diff.
- **A pattern errs toward loading.** It names every construct the area rules on, since a lens left
  out of a review is a check no one ran.
- **Every pattern compiles**, the key appears only on a lens, and each item is a single-quoted
  string in a block list, which `yarn rules:check` holds.

### `on`

The `on` key is optional. It is a non-empty list on the review entry that names the kinds of changed
file a lens is applied to, drawn from `production` and `tests`, each named once. Where
`select.content` narrows a lens by the lines a changed file adds, `on` narrows it by the kind of the
changed file:

- **No `on`**: the lens is applied to both kinds.
- **`on: ['production']`**: the main review applies the lens, and a test file never selects it.
- **`on: ['tests']`**: only the test reviewer applies the lens, to the test files the lenses read.

```yaml
enforcement:
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing']
```

- **The key is quoted**, since a YAML 1.1 parser reads a bare `on` as a boolean.

### `severity` and `grounded-in`

An area may bound the rungs its findings land on, per path, with a `severity` list on its review
entry. Bands are matched in order and **the last match wins**, so the narrow band goes below the
broad one:

```yaml
enforcement:
  - type: 'review'
    reviewers:
      - 'claude'
    classifications:
      - 'correctness.typing'
    severity:
      - when:
          - '**/*.ts'
          - '**/*.tsx'
        min: 'fix'
        max: 'blocking'
      - when:
          - '**/*.test.ts'
          - '**/*.spec.ts'
        min: 'fix'
        max: 'fix'
    grounded-in:
      - 'docs/wiki/practices/code-quality/typescript/type-coercion.md'
```

- `min` and `max` take the ladder's closed vocabulary and nothing else: `blocking`, `fix`, `nit`.
- `grounded-in` is optional and names the rules the area applies, so a finding cites the rule beside
  the area. Every path it names has to exist, which `skills:pr-reviewing:check` holds.
- **A band bounds the rungs; it never decides that a finding exists.** "Not worth raising at all" is
  not a rung: it is the reachable-harm test in `docs/wiki/practices/workflow/code-review.md`, and an
  area that carves out cases which produce no finding says so in its body. A floor of `fix` means
  _findings of this kind_ start there, not that every match is a finding.

### `sources`

Optional. Each entry names a URL and what the reviewer is looking for in it. The review fetches
these when the area matches.

```yaml
sources:
  - url: https://react.dev/reference/react/useEffect
    look-for: the cases the reference lists as belonging outside an effect
```

- **`look-for` is required and is not a summary.** It says what question the page answers.
- **`when` is optional** and states the condition in the diff that makes the page worth reading; the
  reviewer evaluates it before fetching. A source with no `when` is fetched whenever its area
  matches, which suits the one or two pages an area's whole subject rests on. Add `when` as soon as
  an area carries more than about two sources.
- **A `url` must be on the ledger.** `docs/wiki/reference/external-sources.md` names one authority
  per domain, and a `url` it does not name belongs in the ledger first.
- **A source attempted and unreadable is reported in the review**, never silently skipped. A source
  whose `when` did not hold was never attempted and is not reported as unreachable.

```yaml
sources:
  - url: https://react.dev/learn/manipulating-the-dom-with-refs
    look-for: which DOM manipulations the docs treat as safe, and when a ref is the wrong reach
    when: the diff attaches a ref to an element, or reads `.current` as a DOM node
```

## How It Is Loaded

`tooling/agents/src/rules/scripts/bundle/exec.mts --focus` selects the matching areas, every library
file under `review-focus/`, from a changed-file list, in the same three modes the repository corpus
uses. Given `--diff <file>`, a unified diff of the change, it also applies each lens's `content`.
The `pr-reviewing` skill runs it at Step 1a, alongside the rule corpus, with the pull request's
diff.

```bash
gh pr diff <n> --name-only | node tooling/agents/src/rules/scripts/bundle/exec.mts --focus --list -
gh pr diff <n> --name-only | node tooling/agents/src/rules/scripts/bundle/exec.mts --focus --manifest -
gh pr diff <n> --name-only | node tooling/agents/src/rules/scripts/bundle/exec.mts --focus --chunk 1 -
```

## When a Focus Area Should Become a Rule

- **The trigger**: the area states something an **author** should know while writing, rather than
  what a reviewer enumerates, or it has produced the same finding across several pull requests. A
  focus area reaches no session that is writing code.
- **A principle moves, the sweep stays**: the principle goes to the rule tree and the area keeps the
  sweep and cites it.
- **A whole file is promoted** where the area has nothing review-specific left. Moving the file out
  of `review-focus/` to the stem its subject takes is the promotion, and its page in
  `docs/wiki/practices/` is written in the same change; `yarn rules:scaffold add` writes every face
  of a new rule at once.
- **What it declares after** follows the operations it governs: `read` and `design-document` in
  `select.acts`, with a symlink in `.claude/rules/`; `design-document` alone where a fixer or a
  reminder is the consumer; no act where it applies to reviews alone. Its `review` entry keeps the
  reviewers it named as a lens.
- **Never leave both copies**, which are two sources for one subject.
