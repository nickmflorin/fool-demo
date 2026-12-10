<!-- Generated from .rule-library/workflow/debug-output.md by `yarn rules:build` — edit the library file, never this one. Rule body: 64cbabcf3404 -->

# Debug Output

Never commit a line that exists to inspect a run: a `console.log` of a value, a `debugger`
statement, a `print` in a Python module, a dumped object, a temporary `console.table`.

Output the program means to produce is not debugging output: a `logger.warn` recording a fallback,
or the `console.warn` a `catch` writes where no logger exists, stays.
`docs/wiki/practices/code-quality/error-handling/surfacing.md` governs that output.

## The Request's Scope Does Not Reach It
- **A debug line comes out of the commit whoever wrote it, and the commit report says it was left out.**

## Read the Staged Diff Before Committing
- **Read the staged diff of the paths a commit names for added inspection lines before every commit, as the command below prints it.**

## A Committed Debug Line Is Removed in the Next Commit
- **Once a debug line has been committed, remove it in its own commit and say so.**
- **Never rewrite pushed history to erase a committed debug line.**

Full rule: .rule-library/workflow/debug-output.md
