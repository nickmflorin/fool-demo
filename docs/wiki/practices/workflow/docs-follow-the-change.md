<!-- Rule-sync: 66fbb94d0f00 -->

# Docs Follow the Change

<!-- illustrative-paths: docs/assets docs/business docs/protocols -->

A change that makes documentation false corrects that documentation in the same change, and a stale
page it does not correct is put to the developer as a question rather than mentioned in passing.

## Content

A rename lands in one diff and goes stale in many pages. The code compiles, the suites pass, and the
wiki, a package's `CLAUDE.md`, a rule and a README go on naming a symbol that no longer exists. The
next reader trusts the page over the code, because the page is what they opened, and the defect
surfaces as a wrong turn somewhere nobody connects to the rename.

### What Belongs Here

This page sets what a change searches for, where it searches, what it does with what it finds, and
what it does with what it cannot correct.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a correction is worded, changing what is false and leaving what is true**:
  [Agent Behavior](./agent-behavior.md)
- **What a change may add, rather than correct, in a held reference directory, one where new
  documentation is written only when a request asks for it**:
  [Reference Scope](../documentation/reference-scope.md)
- **What a pull request body says about documentation left unwritten**:
  [PR Descriptions](./pr-descriptions.md)

## The Search Is by Name, Because No Check Is

`yarn docs:paths:check` fails on a repository path a page names that no longer exists, and
`yarn docs:links:check` on a relative link that resolves to nothing. Both are mechanical, and both
stop at paths. A renamed type, an enum member that went away, a script whose meaning changed and a
function that now returns something else are prose to every check the repository runs, so the only
search that finds them is the one run for the name itself.

Before a change is reported done, search for every name it renamed, removed, moved or changed the
meaning of — a symbol, a type, an enum member, a file path, a script, a rule path — and correct each
statement the search finds false.

## The Search Covers Every Documentation Surface

Documentation in this repository lives in several places, and the search reaches each of them:

- **The wiki**: `docs/wiki/`
- **Agent instructions**: every `CLAUDE.md`, the rule library and `.claude/skills/`
- **READMEs and package docs**: every README and the `docs/` folder of any package
- **Protocols and assets**: `docs/protocols/` and `docs/assets/`

A search that stops at the wiki finds the pages written for humans and misses the ones agents load
into every session, which are the pages a stale name does the most damage in.

```bash
# Correct: one search per altered name, across every documentation surface.
git grep -n 'SessionStatus' -- docs/wiki docs/protocols docs/assets \
  .rule-library .claude/skills '*/docs/*.md' '*CLAUDE.md' '*README.md'
git grep -n 'endSession' -- docs/wiki docs/protocols docs/assets \
  .rule-library .claude/skills '*/docs/*.md' '*CLAUDE.md' '*README.md'

# Disallowed: the wiki alone, so a package CLAUDE.md, a skill or a README naming the old symbol
# stays false and nothing reports it.
git grep -n 'SessionStatus' -- docs/wiki
git grep -n 'endSession' -- docs/wiki
```

`docs/engineering-journal/` is exempt. Its artifacts record a decision at the moment it was made and
are superseded rather than updated, so a name that has since changed is a historical fact there
rather than a defect. `docs/business/` is out of scope, because it holds patents, investor material
and finance policy rather than anything about the software.

A protocol and an asset age differently from a wiki page. A protocol is reissued at a new version
rather than edited, and an asset is regenerated or re-exported, so a stale name found in either is
not corrected in place. It goes to the developer as a question, per
[What Is Not Corrected Is Asked, Never Mentioned](#what-is-not-corrected-is-asked-never-mentioned).

## The Correction Changes What Is False

The correction is the one [Agent Behavior](./agent-behavior.md) describes: the statements the change
made false are changed, and every true one stands. In a held reference directory that correction is
all a change makes unasked, per [Reference Scope](../documentation/reference-scope.md); a section
describing what the change introduced waits for a request.

## What Is Not Corrected Is Asked, Never Mentioned

Some stale statements cannot be corrected in the change: a page needing net-new content a held
directory does not admit unasked, a protocol or an asset naming the old name, a page outside this
checkout, a correction that needs a decision. Each goes to the developer as a question, one per
page, stating what the page says, what the change made it, and what fixing it would touch.

A sentence in a report is not that question. "The sessions page may still mention `SessionStatus`"
reads as a decision already taken, buried in a report the developer is skimming for the thing they
asked for, and three weeks later nobody can tell whether the page was considered and left or simply
missed. A question gets an answer either way.

```text
Disallowed: a passing sentence in a long report, which reads as a decision already made.
  "The sessions reference page may still mention SessionStatus; the docs were not checked."

Correct: the search ran, the false statements were corrected, and what remains is a question.
  "The sessions reference page has no section on endSession's new return value, and the page sits
   in a held directory. Add a section, or leave it?"
```

"The docs were not checked" is never how a report ends: the search is part of the change, not a
follow-up to it.

Where the developer declines, the pull request body names what was left undocumented, as
[PR Descriptions](./pr-descriptions.md) already requires, so the decision is on the record for the
reviewer as well.
