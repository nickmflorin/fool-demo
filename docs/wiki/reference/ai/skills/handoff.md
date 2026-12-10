# Session Handoffs

A session handoff moves unfinished work from one Claude Code session to another. The handoff skills
share it: one writes the handoff, one copies its pickup message to the clipboard, one lists the
handoffs that exist and one picks one up. The handoff is a markdown file in
`.store/.data.local/handoffs/`, so it stays out of git and every checkout on the machine reads the
same copy.

## Sections

1. [The Handoff Lifecycle](#the-handoff-lifecycle): how a handoff moves from one session to the next
2. [The Handoff File](#the-handoff-file): what the file holds and how it is named
3. [Claiming a Pickup](#claiming-a-pickup): how two sessions are kept from taking the same handoff
4. [Writing From a Worktree](#writing-from-a-worktree): why a worktree session writes the file to a
   scratchpad and copies it into the store
5. [A Handoff Written by Code](#a-handoff-written-by-code): how a script writes a handoff through
   the models, with no session writing the file

## The Handoff Lifecycle

A handoff exists from the moment a session writes it until a session picks it up, and the pickup
deletes it. The diagram shows the skills and the file they share, and an arrow points the way the
file moves:

```text
handoff ──writes──▶ handoffs/<slug>.md ──claimed by──▶ pickup-handoff ──deletes it
   │                        │   │
   └──runs──▶ copy-handoff ◀┘   └──▶ list-handoffs reads each front matter
```

The skills are the subjects of this page:

1. **`handoff`**: gathers the branch, worktree and pull request, writes the file, and runs
   `copy-handoff`; where the developer asks for a session to take the handoff, it then starts one in
   the background through the `sessions-starting-background` skill, with the pickup message as its
   prompt
2. **`copy-handoff`**: builds the message that names the handoff for the next session, copies it to
   the clipboard and leaves the file in place; it never copies the file itself
3. **`list-handoffs`**: reads the store alone and reports every handoff newest first, with its slug,
   title, branch, worktree and creation date, a taken one last; it changes nothing
4. **`pickup-handoff`**: takes an optional slug; given one it takes that handoff, and given none it
   runs `list-handoffs` and asks which one. It then claims the file, reads it, checks that the
   branch and worktree it names match, deletes it and continues from its Next list

## The Handoff File

The file is named `<slug>.md`, where the slug is the date and a short kebab-case topic. Its front
matter records the date it was created, the repository, branch, worktree and pull request, and its
body has five sections: Read First, Done, Next, Open Decisions and Gotchas. A handoff links the plan
or the issue it serves and never repeats it.

## Claiming a Pickup

A pickup renames the file to `<slug>.claimed.md` before it reads anything. A rename succeeds for one
session only, so a second session that tries the same handoff finds the file gone and stops. A file
that ends in `.claimed.md` is listed as taken and is never picked up unless the developer names it.

Where the branch or worktree the handoff names does not match the picking session's, the session
asks whether to continue in its own checkout. Where the developer declines, the claim is released by
renaming the file back, so a handoff that cannot be used is not lost.

## Writing From a Worktree

A worktree's `.store/.data.local` is a symlink into the main checkout. The harness refuses `Write`
and `Edit` for a path that resolves outside the worktree, so a session in a worktree writes the
handoff with `Write` to a file in its scratchpad directory and moves it into the store with one `cp`
in a call of its own, because that session's shell refuses a heredoc as too complex to verify. A
session in the main checkout writes it with `Write`. The `copy-handoff` skill follows the same route
for the pickup message, which it copies to the clipboard from a scratchpad file with `pbcopy` on
macOS, or with `wl-copy` or `xclip` elsewhere.

## A Handoff Written by Code

A script writes a handoff through two models in `tooling/monorepo/src/model/handoffs/`. The
`Handoff` model renders the front matter and the sections this page names, and the `HandoffStore`
model places the file in the main checkout's store, whose root the script passes in, so no copy from
a scratchpad is involved and a worktree session needs none. The store takes the first free slug:
where the slug exists as a handoff or as a claimed handoff, it appends a number.

The `pr-reviewing:stop-review` command writes a handoff for a stopped review under the slug
`<date>-review-<pull request>-stopped`, naming the checkout, branch and worktree of the session that
stopped, so a pickup from the same checkout is asked nothing. The
[A Stopped Review](./pr-reviewing/runtime.md#a-stopped-review) section of the `pr-reviewing` runtime
page describes what each section of that handoff holds.
