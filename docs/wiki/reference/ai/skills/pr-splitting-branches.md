# The `pr-splitting-branches` Skill

`pr-splitting-branches` divides the work on one branch into several, stacked or in parallel. It
proposes the seams, takes the developer's own, checks that no file names a path its branch lacks,
and proves that the stack reproduces the source. It builds every branch in git's object store, so
the source branch is never touched and the write gate, the post-edit checks and the commit hooks
have nothing to run on.

## When to Use It

A request to cut one branch or pull request into several takes this skill:

| The request                                              | Invoke                                       |
| -------------------------------------------------------- | -------------------------------------------- |
| Pull a part of a branch out into its own pull request    | `/pr-splitting-branches`, or "split this PR" |
| Land the shared process changes first, and stack on them | "make a base PR from this branch"            |

It never edits a file, and it moves the source branch, pushes or opens a pull request only when the
developer asks.

## Why It Builds Through the Object Store

A split copies content between branches and tweaks the paths it names. Done in a checkout, each file
written reads the rules that govern it, runs the post-edit checks and, at a commit, the commit
hooks, which is the cost of changing code and not of copying it. Done in git's object store, a
branch is a scratch index, a tree and a commit, so none of those has anything to act on, and no
other checkout is reached: the `worktree-isolation` guard stays in force for a skill that needs no
exemption from it.

## The Pieces

The skill's procedure, its planning agent, its command and the module behind the command each sit in
a place of their own:

| Piece                                               | Path                                                                  |
| --------------------------------------------------- | --------------------------------------------------------------------- |
| The procedure a session follows                     | `.claude/skills/pr-splitting-branches/SKILL.md`                       |
| The agent that proposes the seams, read-only        | `.claude/agents/branch-split-planner.md`                              |
| The command: `classify`, `hunks`, `build`, `verify` | `tooling/agents/src/branch-splitting/scripts/split-branches/exec.mts` |
| The module behind the command                       | `tooling/agents/src/branch-splitting/`                                |

## The Commands

`yarn split:branches` takes a command as its first argument, and each command does one step of a
split:

| Command    | Does                                                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `classify` | Lists every path the source changed from the base with the files its text names that a base holding the chosen paths would lack                                 |
| `build`    | Cuts each branch a manifest lists, in order, and refuses a file that names a path its branch lacks                                                              |
| `hunks`    | Lists the hunks that turn a file as one ref holds it into the file as another holds it, so a branch can take some of them and leave the rest for a later branch |
| `verify`   | Fails where the tree at the top of the stack differs from the source at a path not allowed                                                                      |

A path counts as named when its text contains a repository path that exists in the source and not in
the branch it would join. A path named in neither tree is an example and is ignored. A branch can
rewrite a file's text to name a path that does exist there, or accept a file's references as
written, and a later branch or the source restores the original.
