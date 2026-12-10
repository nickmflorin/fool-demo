---
name: explain
description: >-
  Explains improvement candidates and observations in depth: what exactly was noticed, the evidence
  behind it, and the ways it could be fixed with their effects. Use when the developer says "explain
  that", "what exactly did you notice", "tell me more about the observation", "what are my options
  for this", or invokes /improve:explain. It changes nothing unless the developer asks to keep the
  options it proposes.
argument-hint: '[session [id] | focus <id> | <ids...> | all]'
allowed-tools:
  Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *), Read, Bash(git log *), Bash(git diff *)
---

# Explain

This skill makes a finding understandable before it is decided. It is read-only: it never records a
decision, never promotes a candidate, and never edits a ledger file. The command line tool is
`node "${CLAUDE_PLUGIN_ROOT}/bin/improve"`.

## Choosing the set

- One or more observation ids or candidate keys.
- `focus <id>`: every open observation of that area.
- `session [<id>]`: the candidates of this session, or of the named one. This is the default.
- `all`: every unhandled candidate in every session file, every open observation and every
  observation in `findings`.

## Steps

1. Build the set with `improve candidate list --json` and `improve list --status all --json`, and
   read each item in full with `improve show <id>` for an observation.
2. For each item, write a section with these parts, in this order:
   - **What was noticed.** The title and the description restated plainly, then the specifics: every
     measurement and path in `details` with its unit, the focus area, and where it was seen (branch,
     pull request, session).
   - **How often and since when.** The sightings count, the first and last sighting dates, and
     whether the numbers changed between sightings. For a candidate that matches an existing
     observation, say which one and how many sightings it has.
   - **Where it stands.** The derived status, any disposition and resolution, and any tracking
     already recorded.
   - **Why it matters.** The cost of leaving it as it is, stated from the evidence and not from
     opinion, and whether that cost grows or stays fixed.
   - **Ways to fix it.** Each recorded option with its summary, the paths it touches and whether it
     was recommended. For each, say what it changes for the people working on the repository, what
     it adds in complexity, and what stays broken if it is declined. Mark the recommended option and
     give the reason.
3. Check the evidence before relying on it. If a path in `details` exists, read the part that
   matters. If the recorded options are missing, thin, or no longer fit what the repository now
   looks like, investigate with read-only commands and propose the options yourself, labelled as
   proposed in this explanation and not recorded.
4. Say plainly what you could not verify and what you inferred.
5. Close with the next step for each item: `/improve:handle <id>` to decide it, or a different
   disposition if the explanation shows it is not worth keeping. If you proposed options that the
   ledger lacks, ask once whether to record them with `improve edit <id> --options '<json>'`, and
   record them only if the developer says yes.

Keep each item to what a reader needs to decide: specifics first, then options. Do not repeat the
ledger's raw YAML.
