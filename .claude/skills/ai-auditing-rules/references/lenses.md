# The Audit Lenses

A lens reads the corpus for one relation between items, or for one cost of one item, and reports
each instance without editing. The `ai-auditing-rules` skill sends this file to every agent, and the
agent runs the lenses its brief names. Each lens is a section below with the same fields, so a lens
is added by writing a section and a row in the registry, and the skill and the agent change nowhere
else.

## The Registry

The registered lenses and the relation each one reads:

| Lens       | Relation it reads                                                                        |
| ---------- | ---------------------------------------------------------------------------------------- |
| Conflict   | Two items require incompatible things, so following one breaks the other                 |
| Redundancy | Two items require the same thing, so a change to one leaves the other outdated           |
| Condensing | A passage of a library rule argues or restates, so it costs tokens and binds nothing     |
| Drift      | A practices page and its library rule disagree on a requirement the pin cannot catch     |
| Loading    | A rule reaches a context whose write or act it cannot govern, so the context pays for it |
| Cards      | A rule's requirements card omits a requirement the rule states, or bolds one it does not |

## What a Lens Declares

Every lens section declares four fields. The fields are what an agent needs to report a finding in
the shape the skill collects:

1. **Unit**: what the lens compares, and what one finding relates
2. **Kinds**: the names a finding of this lens can take
3. **Judging**: how the agent decides a pair is a finding
4. **Owner and resolution**: what the agent proposes the developer decide

## Judging Rules Every Lens Shares

These hold for every lens, and they are what keeps a report short enough to decide from:

1. **A tension a careful reading resolves is left out.** Two statements that differ in wording and
   agree in effect are not a finding.
2. **A labelled verdict is a requirement, and nothing else in a fenced block is.** A `Correct`,
   `Preferred` or `Justified` example states what the section requires, and a `Disallowed` one
   states what it forbids. An unlabelled block, a command shown for illustration and the text of a
   rule quoted in order to ban it state no requirement of the item holding them.
3. **A sentence that names another item as the owner and defers to it is a cross-reference.** It is
   never one half of a finding.
4. **The operation is a session act.** Two statements conflict when both govern the same act, such
   as committing or running a formatter, whatever files each names.
5. **Attachment decides the cost.** An item with no `paths` and the `read` operation is loaded into
   every session. Report that beside any finding it is part of, since a conflict or a repeat between
   always-loaded items is met by every session. The loading lens measures that cost rather than
   inferring it, from the evidence tables its brief names.
6. **Every passage is quoted verbatim with its path and line range.** A paraphrase is not a
   quotation, and a finding without two quoted passages is not reported.
7. **Tier comes from the path.** A `.local.`-marked file and `CLAUDE.local.md` are local, every
   other item is committed, and a committed item outranks a local one.

## The Conflict Lens

The conflict lens finds statements that cannot both be followed.

### Unit

The unit is a pair of items, taken from the primary set against every other item in the batch. A
finding relates one passage from each, and a pair can yield several findings.

### Kinds

A conflict finding takes one of three kinds:

1. **Conflict**: two statements require incompatible things of the same act
2. **Always-loaded contradiction**: a rule contradicts the root `CLAUDE.md`, which every session
   carries
3. **Page disagreement**: a practices page and the library rule it argues state different
   requirements, which counts even though one is meant to restate the other

### Judging

A pair is a conflict when a session cannot follow both passages. The usual shapes are one statement
requiring what another forbids, two examples marked correct that differ on the same point, and a
procedure that does what a rule forbids. A rule that narrows another and says so is not a conflict.
The agent reads the passages around a match, since whether two statements disagree turns on the
sentences around the matched line.

### Owner and Resolution

The agent states the two statements and proposes the one that survives, by this order:

| The pair                          | Proposed resolution                                                         |
| --------------------------------- | --------------------------------------------------------------------------- |
| A committed item and a local item | The committed item wins, and the local item is updated or deleted           |
| Two committed items               | The developer picks the statement that survives, with the agent's lean      |
| A rule and `CLAUDE.md`            | The developer picks, and a change to `CLAUDE.md` is named as such           |
| A page and its rule               | The rule is the claim the corpus enforces, so the page is the one corrected |

## The Redundancy Lens

The redundancy lens finds a requirement stated in more than one place without being derived from
one.

### Unit

The unit is a requirement, and a finding relates two or more passages that carry it. The test is
whether a change to the requirement would force an edit to every passage.

### Kinds

A redundancy finding takes one of two kinds:

1. **Redundancy**: the same requirement is stated twice with nothing marking one as the owner
2. **Acknowledged redundancy**: a passage states that it repeats another on purpose, as a page
   arguing its rule does, and the repeat still costs tokens or invites drift

### Judging

A pair is redundant when each passage would have to change if the requirement did. These are not
redundancy:

- **A rule and its practices page**: the page argues the rule by design, and the parity check holds
  them together. They become a finding only where their requirements differ, which is the conflict
  lens's page disagreement.
- **A summary that names its owner**: an index line or a bullet pointing at the full rule states
  nothing the rule does not, unless it adds a requirement.
- **A shared term**: two rules using the same word for different acts.

### Owner and Resolution

The agent proposes the item that owns the requirement, which is the one whose subject the
requirement is, or the one with the wider attachment where the subjects are equal. The other passage
becomes a pointer to the owner or is deleted. Where the two passages sit in different tiers, a local
passage that repeats a committed one is deleted as already ported.

## The Condensing Lens

The condensing lens finds text in a library rule that a session does not need in order to act
correctly. It reads one library rule at a time, against its practices page, and it is the finding
list the `ai-trimming-rules` skill takes its targets from.

### Unit

The unit is one passage of a library rule, so a finding names one item and quotes one passage. The
practices page and the rules named as owners are read as evidence and are not reported on. This is
the one-item form of a lens, so the finding's quoting rule is one passage with its path and line
range, and the files column names the rule alone.

### Kinds

A condensing finding takes one of three kinds:

1. **Argument**: a passage that only persuades, such as history, an alternative considered, the cost
   of getting the rule wrong, or reasoning a reader needs to agree with the rule and not to follow
   it. It moves to the practices page, and the finding says whether the page already carries it
2. **Restatement**: a passage that repeats something stated elsewhere, either a lint rule the
   frontmatter's `enforced-by` names and the configuration enables at `error` in every workspace the
   rule's `paths` reach, another rule's requirement, or the boilerplate a rule ends with
3. **Form**: a paragraph holding requirements that the library register would state as list items or
   a table, with no condition or reason that a single item cannot carry

### Judging

A passage is a finding when deleting it, or moving it, would leave every requirement, scope,
exception and example pair of the rule intact. The agent applies the pruning test to each passage:
would removing it cause a session to make a mistake. These are not findings:

- **A requirement**: a statement a session must do or never do, with its limiting words
- **A reason that changes an edge case**: where a session would decide a case wrongly without it,
  the reason stays in the library
- **A labelled example**: a `Correct`, `Preferred` or `Justified` form with its `Disallowed` pair,
  which states a requirement under the shared judging rules
- **The content of an `<!-- only: claude -->` region**, which only an agent can act on

A restatement of a lint rule is a finding only after the agent reads the rule's enabled level in the
configuration for the workspaces the `paths` reach, and a lint rule that is off or at a warning
leaves the passage a requirement. The agent states the tokens the passage costs as bytes divided by
four, so the report ranks findings by what each saves.

### Owner and Resolution

The agent names where the passage goes. An argument moves to the practices page under the heading it
belongs to, and a restatement is deleted with a pointer to the item that owns it where a reader
needs one. A form finding names the list or table the requirements become. The resolution is carried
out by `ai-trimming-rules`, and the lens proposes it and edits nothing.

## The Drift Lens

The drift lens finds a practices page and its library rule that no longer state the same
requirements. The `Rule-sync` pin on a page fails when the rule changes and the page is not
re-pinned, so this lens reads the cases the pin cannot catch.

### Unit

The unit is a library rule paired with the practices page at the same path, and a finding relates
one passage from each, or one passage and the absence of its counterpart. An `index.md` argues no
rule and is not read.

### Kinds

A drift finding takes one of three kinds:

1. **Argument without a requirement**: the page argues a requirement the rule no longer states, as
   after an edit to the page that went beyond the rule
2. **Requirement without an argument**: the rule states a requirement the page omits, which
   condensing makes likelier because a cut is safe only where the page carries what was cut
3. **Pin reset without reconciliation**: the pin matches the rule's current body while the page
   still argues a version of the rule that differs from it

### Judging

A pair is drift when a requirement appears in one and is absent from or different in the other, read
by what each states and not by its wording. A page that argues at more length than its rule is not
drift, and neither is a difference in form, such as the rule using a list where the page uses a
paragraph. These are the page disagreement of the conflict lens when the two states differ on what
they require, and the agent reports such a pair under the conflict lens when that lens is also run
and under this one otherwise. The agent compares the requirement, scope, exception and example
verdicts of the rule against the page, and reports the first pin finding by comparing the page's
text with the rule body the pin names.

### Owner and Resolution

The rule is the claim the corpus enforces, so the page is corrected toward it unless the page holds
the intended requirement, and the agent says which it judges. A requirement that only the page
states is put to the developer as a choice between adding it to the rule and deleting it from the
page. The resolution goes through `ai-modifying-rule-skill`.

## The Loading Lens

The loading lens finds a rule that reaches a Claude context whose work could not break it: loaded at
session start, attached on a read, or held on a write, where the context performs no act and writes
no construct the rule governs. It reads one rule at a time against the evidence tables the skill's
measure step wrote, and it is the one lens whose findings change frontmatter, gates and hooks rather
than rule text.

### Unit

The unit is one rule with its rows in the evidence tables, so a finding names one item and quotes
one passage: the frontmatter or the gate it proposes to change. A family batch reads its rules
together, because a split or a shared detector can serve several, and a finding may name each rule
it changes in the files column.

### Kinds

A loading finding takes one of six kinds:

1. **Misattached**: the rule is loaded or held for an operation it does not govern, such as a rule
   about pull request replies held on an ordinary file write
2. **Act-bound always-on**: the rule loads in every session and binds only at an act the evidence
   shows most sessions never perform, such as committing or dispatching an agent
3. **Gateless with a construct**: the rule holds every write to a file it governs, and binds only
   where the written text carries a construct a detector can see
4. **Broad detector**: the rule's gate fires on most writes it reaches, because its detector matches
   text the rule does not govern
5. **Split by construct**: the rule is held whole where only one construct section binds the write
6. **Split by act**: an always-on rule mixes text every session needs with text that binds only at
   an act

### Judging

A rule is a finding only where the change keeps it loaded for every write and act it governs. The
agent states, for each finding, the write or act the change would stop loading the rule for, and
judges whether the rule governs it; a finding whose risk it cannot bound is not reported. For a
gate, the agent proposes the detector as a JSON object the replay reads,
`{"id", "stem", "pattern", "flags"?, "pathPattern"?, "writeIsCreate"?}`, where `stem` is the rule's
library path without `.md`, and the skill's replay, not the agent, supplies the before and after.
The agent measures nothing: every count it cites comes from the evidence tables or a replay.

A proposed detector carries a no-miss argument: why no write the rule governs, every Disallowed
example in the rule included, can fail to match it, derived from the construct rather than from the
recorded writes. A detector with no such argument is not proposed, and the finding is a split
instead.

Given the writes a replayed detector would stop holding, the agent judges each against the rule's
requirements, and returns an amended detector for every write the rule governs, or says that the gap
cannot be closed by text and the rule should split instead. A sample with no governed write prices
the detector and never stands in for its no-miss argument.

### Owner and Resolution

The agent names the tier. A small finding changes a value the machinery already reads (a frontmatter
field, a hook string, a local file) and goes through `ai-modifying-rule-skill`, or
`ai-trimming-rules` for a frontmatter rescope. A structural finding adds a detector to the gate or
splits the rule, and goes through a gate change with its spec or through `ai-modifying-rule-skill`.
An architectural finding needs a mechanism the repository lacks, and is put to the developer as a
proposal with its effect on developers, users and complexity and the cost of not doing it.

## The Cards Lens

The cards lens finds a library rule whose requirements card does not carry what a writer must
satisfy. A card is generated from the rule's lead, its headings and its bold-led list items, so the
bold lead of each item is what the write gate hands a writer in place of the rule. The lens reads
the cases the generator cannot judge, where the rule states a requirement in a form the card drops
or bolds a sentence that binds nothing.

### Unit

The unit is one library rule that holds writes, paired with its card file under `.rule-cards/`. A
finding names the rule and quotes one passage of the rule, or one passage of the rule and one line
of the card.

### Kinds

A cards finding takes one of four kinds:

1. **Requirement missing from the card**: the rule states a requirement, in a paragraph, a table row
   or a list item with no bold lead, and the card has no line for it
2. **Non-requirement carried**: the card carries a bold-led item that states background, an example
   or a cross-reference, so a writer reads text that binds nothing
3. **No list form**: the rule states its requirements as prose with no list item, so the card is
   thin and holds the write for the whole rule
4. **Lead that cannot stand alone**: a bold lead is a fragment that means nothing without the text
   after it, so the card line cannot be followed

### Judging

A requirement is a statement a write can break: a thing to do, never do, or do in a form. The agent
reads the rule in full, lists its requirements, and checks each against the card line by line.

- A rule whose every requirement has a bold-led line, and whose bold-led lines are all requirements,
  is not a finding.
- A bold lead is judged by whether a writer who read only the lead and the footer could comply. A
  lead that needs its explanation to be followed is kind 4.
- A requirement that lives in a labelled `Correct` or `Disallowed` example is carried by a bold-led
  item stating it, or by a lead sentence, and never by the example alone.
- Where one requirement is spread across a section's paragraphs, the agent proposes the bold lead
  that states it once and leaves the paragraphs as its argument.

Each finding is classed as **form-only** where bolding or restructuring changes no requirement, or
**meaning-touching** where the agent cannot make the card complete without changing what the rule
requires. A finding the agent cannot class is reported as meaning-touching.

### Owner and Resolution

The rule is edited to fit the card contract: every requirement is a list item that opens with a bold
lead sentence, and nothing else is bold-led. A form-only finding is applied through
`ai-modifying-rule-skill`, and the rule's requirements are verified unchanged against its base text.
A meaning-touching finding is put to the developer with the proposed text.

## Adding a Lens

A new lens is added by writing a section here with the four fields, giving it a row in the registry,
and adding its name to the skill's argument hint. Its report rows use the same columns as every
other lens, so a lens whose unit is one item rather than a pair names that item in the files column
and leaves the quoting rule at one passage.
