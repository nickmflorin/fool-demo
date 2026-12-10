<!-- Generated from .rule-library/code-quality/guardrails/spelling.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9a9820ffd42a -->

# Spelling

CSpell checks every file the ignore surface does not exclude, configured once at the repository root
in `cspell.config.mts`; the project vocabulary is `tooling/cspell/src/dictionaries/`, one file per
family, and `yarn dictionary:check` holds every file there sorted, deduplicated and one lowercase
word per line. The full run is kept clean: a change that introduces findings resolves every one
before it lands. When the checker runs is `docs/wiki/practices/workflow/verification-commands.md`.

## Every Finding Takes Exactly One of Four Responses
- **Not a real word: rewrite it.**
- **A coined compound in prose rewrites (`unflushed` becomes "not yet flushed"), a mashed pair hyphenates (`booleanish` becomes "boolean-ish"), an invented verb gives way to the one English already has (`absolutizes` becomes "resolves against"), and a British spelling becomes the American one.**
- **A finding that is really a grammar defect (a noun verbed, a plural improvised, a suffix stacked onto a word that does not take it) is fixed in the grammar.**
- **The rewrite beats every suppression and every dictionary entry.**
- **A real word, or a term recognized outside this repository: add it.**
- **The dictionary holds vocabulary that already exists somewhere other than the line that triggered the finding, and nothing else.**
- **Exactly three things clear the bar: a real English word CSpell's dictionary lacks (`dysregulated`, `interruptible`); a technical, vendor or domain term genuinely recognizable in real life or in code (`bfcache`, `timestamptz`, a persona name); and the spelling of a name in code (a component, a function, a column, an env var), which is never renamed to satisfy the checker (`unstub` stays because `unstubAll` exists).**
- **Write the entry lowercase, one word per line, in sorted position, in `base.txt` or in the family file that owns it, below.**
- **A deliberate misspelling never clears the bar.**
- **A coinage response 1 could reach never clears the bar.**
- **Correct in context but not a word, on one line of a code file: use `cspell:disable-next-line`.**
- **The directive is written in the file's own comment syntax, on its own line directly above the finding, with nothing else in the comment.**
- **Write no block `cspell:disable` and no file-level disable.**
- **Correct in context but not a word, recurring through one file: add a top-of-file `cspell:ignore <words>` comment.**
- **The top-of-file `cspell:ignore` comment is also the only suppression form used in markdown at all: Prettier's markdown printer strands a next-line directive above a blank line and splits the paragraph it guarded, so markdown suppression is always `<!-- cspell:ignore <words> -->` at the top of the file.**
- **The same form covers a line a directive would corrupt (a heredoc fed to `grep -f`, a template literal written into generated output).**
- **The tiebreaker between the dictionary and a suppression is recurrence: a term that will appear again across the repository belongs in the dictionary; a non-word tied to one file belongs to that file.**

## The Config Is Structural, Never a Word List
- **`cspell.config.mts` carries mechanisms, not vocabulary: `ignoreRegExpList` pattern classes for open-ended families (URLs, non-Latin scripts, the value spans of non-English locale keys), locale dictionaries scoped to the surfaces that carry translations, and `ignorePaths` for files nobody wrote (lockfiles, generated data, hook-frozen migrations).**
- **A per-file `words` override is reserved for a file format that cannot carry a comment (JSON) and nothing else.**
- **Word-level suppression otherwise lives in the file that needs it, where its reader can see it.**
- **Vocabulary belonging to one named, externally-owned set takes its own file under `tooling/cspell/src/dictionaries/` rather than a `words` array or a scattering through `base.txt`.**
- **The file opens with a `#` header (CSpell reads it as a comment) naming the family and citing the source it is checked against.**
- **A family file earns its place by having a source to cite.**
- **Splitting the general list by topic (`database.txt`, `frontend.txt`) is not done: those sets are open-ended and nobody owns them.**

## The Check Runner Is the Detector
- **Every word the check runner reports takes one of the four responses, never a workaround.**

## CI Blocks on the Lines a Pull Request Changed
- **A word the branch wrote is resolved before it merges, by the same four responses.**

Full rule: .rule-library/code-quality/guardrails/spelling.md
