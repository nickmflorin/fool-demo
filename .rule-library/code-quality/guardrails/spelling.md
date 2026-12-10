---
description:
  'How a CSpell finding is resolved: rewrite it into real words, add a real word to the project
  dictionary, or suppress it at the narrowest scope - and which suppression form fits where'
paths:
  - 'tooling/cspell/src/dictionaries/*.txt'
  - 'cspell.config.mts'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['spelling:check', 'dictionary:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.guardrails']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/guardrails/spelling.md -->
<!-- cspell:ignore unflushed jewerly absolutizes -->

# Spelling

CSpell checks every file the ignore surface does not exclude, configured once at the repository root
in `cspell.config.mts`; the project vocabulary is `tooling/cspell/src/dictionaries/`, one file per
family, and `yarn dictionary:check` holds every file there sorted, deduplicated and one lowercase
word per line. The full run is kept clean: a change that introduces findings resolves every one
before it lands. When the checker runs is `docs/wiki/practices/workflow/verification-commands.md`.

## Every Finding Takes Exactly One of Four Responses

Decide per word, in this order:

1. **Not a real word: rewrite it.** This is the default response, and it covers a misspelling and
   every coinage beside it; the first question is "can this be written with real words?", never "how
   do I quiet this?"
   - **A coined compound in prose rewrites (`unflushed` becomes "not yet flushed"), a mashed pair
     hyphenates (`booleanish` becomes "boolean-ish"), an invented verb gives way to the one English
     already has (`absolutizes` becomes "resolves against"), and a British spelling becomes the
     American one.**
   - **A finding that is really a grammar defect (a noun verbed, a plural improvised, a suffix
     stacked onto a word that does not take it) is fixed in the grammar.**
   - **The rewrite beats every suppression and every dictionary entry.**
2. **A real word, or a term recognized outside this repository: add it.**
   - **The dictionary holds vocabulary that already exists somewhere other than the line that
     triggered the finding, and nothing else.**
   - **Exactly three things clear the bar: a real English word CSpell's dictionary lacks
     (`dysregulated`, `interruptible`); a technical, vendor or domain term genuinely recognizable in
     real life or in code (`bfcache`, `timestamptz`, a persona name); and the spelling of a name in
     code (a component, a function, a column, an env var), which is never renamed to satisfy the
     checker (`unstub` stays because `unstubAll` exists).**
   - **Write the entry lowercase, one word per line, in sorted position, in `base.txt` or in the
     family file that owns it, below.**

   Two things never clear the bar, whatever the convenience:
   - **A deliberate misspelling never clears the bar.** A dictionary entry accepts the word
     everywhere, permanently, so a quoted asset named `Jewerly` takes a file-scoped ignore instead.
   - **A coinage response 1 could reach never clears the bar.** Where better wording, correct
     grammar or the hyphen the compound wanted removes the word, the dictionary is not the answer,
     and "adding it is quicker" is not a reason. The names-in-code clause covers an identifier's
     spelling wherever that identifier is what is written (a coined word stays whole at every use
     site once `associatable` is a real prop name), never a coinage loose in prose, a test title or
     a comment with no identifier behind it.

3. **Correct in context but not a word, on one line of a code file: use
   `cspell:disable-next-line`.** This covers fixture gibberish, an encoded value and a deliberate
   substring stem.
   - **The directive is written in the file's own comment syntax, on its own line directly above the
     finding, with nothing else in the comment.**
   - **Write no block `cspell:disable` and no file-level disable.**
4. **Correct in context but not a word, recurring through one file: add a top-of-file
   `cspell:ignore <words>` comment.**
   - **The top-of-file `cspell:ignore` comment is also the only suppression form used in markdown at
     all: Prettier's markdown printer strands a next-line directive above a blank line and splits
     the paragraph it guarded, so markdown suppression is always `<!-- cspell:ignore <words> -->` at
     the top of the file.**
   - **The same form covers a line a directive would corrupt (a heredoc fed to `grep -f`, a template
     literal written into generated output).**

- **The tiebreaker between the dictionary and a suppression is recurrence: a term that will appear
  again across the repository belongs in the dictionary; a non-word tied to one file belongs to that
  file.**

```typescript
// Correct: one-line fixture noise, suppressed on its own line in the file's comment syntax.
// cspell:disable-next-line
await service.consolidate('conv-nogap');

// Disallowed: a block disable hides every word between the markers, not the one that needs it.
// cspell:disable
await service.consolidate('conv-nogap');
await service.consolidate('conv-gap');
// cspell:enable
```

```markdown
<!-- Correct: markdown suppression is file-scoped and sits at the top of the file. -->
<!-- cspell:ignore itemid -->

# Prompt Resolution by itemId Implementation Plan

<!-- Disallowed: Prettier strands a next-line directive above a blank line, splitting the paragraph
     it guarded. -->
<!-- cspell:disable-next-line -->

The prompt resolves by itemId.
```

```text
Disallowed: a misspelling added to the dictionary to quiet a finding. It is invisible once merged,
and the checker then accepts the misspelling in every file in the repository.
  base.txt: jewerly
```

```text
Disallowed: a coinage taught to the checker because the sentence was never rewritten. Nothing in
the repository calls this, so no identifier anchors the spelling.
  it('absolutizes a relative portrait path')   + base.txt: absolutizes

Correct: the same claim in words English already has, and no entry to review afterwards.
  it('resolves a relative portrait path against the asset origin')
```

## The Config Is Structural, Never a Word List

- **`cspell.config.mts` carries mechanisms, not vocabulary: `ignoreRegExpList` pattern classes for
  open-ended families (URLs, non-Latin scripts, the value spans of non-English locale keys), locale
  dictionaries scoped to the surfaces that carry translations, and `ignorePaths` for files nobody
  wrote (lockfiles, generated data, hook-frozen migrations).**
- **A per-file `words` override is reserved for a file format that cannot carry a comment (JSON) and
  nothing else.**
- **Word-level suppression otherwise lives in the file that needs it, where its reader can see it.**
- **Vocabulary belonging to one named, externally-owned set takes its own file under
  `tooling/cspell/src/dictionaries/` rather than a `words` array or a scattering through
  `base.txt`.**
- **The file opens with a `#` header (CSpell reads it as a comment) naming the family and citing the
  source it is checked against.**

```typescript
// Correct, in tooling/cspell/src/dictionaries/project-dictionaries.mts: the words and their
// provenance stay in a file whose header can explain them and whose name says which family they
// are, and the root config imports the whole set by the package's name.
export const ProjectDictionaries: readonly DictionaryDefinition[] = [
  { addWords: true, name: 'base', path: join(DictionaryDir, 'base.txt') },
  { name: 'star-names', path: join(DictionaryDir, 'star-names.txt') },
];

// cspell.config.mts
import { ProjectDictionaries } from '@tooling/cspell/dictionaries';

// Disallowed: thirty vendor names in the config, where nothing says what they are, that the set
// is closed, or where to check it.
words: ['achernar', 'algenib' /* ... */],
```

- **A family file earns its place by having a source to cite.**
- **Splitting the general list by topic (`database.txt`, `frontend.txt`) is not done: those sets are
  open-ended and nobody owns them.**

## The Check Runner Is the Detector

- **Every word the check runner reports takes one of the four responses, never a workaround.**
- When the runner checks spelling, and what holds the turn, is the CSpell row of the schedule in
  `docs/wiki/practices/workflow/verification-commands.md`; what each cell costs is
  `docs/wiki/reference/workflows/checks/schedule/tradeoffs.md`.

## CI Blocks on the Lines a Pull Request Changed

On a pull request, CI's `static` job runs the checker over the files the branch changed after
`yarn dictionary:check`, and over the whole repository on a dispatch. It fails the pull request on
an unknown word in a line the branch changed, and on nothing else. The CSpell step carries
`--no-exit-code`, and the step after it hands the report to the annotation publisher with
`--fail-on-changed-lines`. A pre-existing finding in a file the branch never touched fails nothing.

- **A word the branch wrote is resolved before it merges, by the same four responses.**

## Auditing the Dictionary for Dead Weight

- `yarn dictionary:audit` runs the checker over the whole repository with every project dictionary
  emptied and reports any entry matching none of those findings. It never removes one and never
  fails on what it finds: a zero-finding word is not automatically dead, since a word can be kept on
  purpose (a family file's full roster is the example).
- `yarn dictionary:fix` sorts, deduplicates and lowercases in place, and refuses to touch a file
  whose comment or blank lines are not confined to its leading header.
- `yarn spelling:check` runs the checker, `yarn spelling:check:cached` makes a cached repeat pass,
  and `yarn spelling:suggest` prints candidate corrections beside each finding. There is no
  `spelling:fix`: CSpell has no autofix, so choosing among its suggestions is response 1 done by
  hand. Every script is catalogued in `docs/wiki/reference/scripts/spelling.md`.
