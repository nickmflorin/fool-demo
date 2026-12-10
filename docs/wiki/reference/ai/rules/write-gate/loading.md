# Write Gate Loading Modes

This page describes the three ways a write-only rule loads, as held, gated or advisory, and what
releases a hold. How a write is judged, from the hook's first read to its decision, is
[The Write Gate](./index.md).

## Three Ways a Write-Only Rule Loads

The rule decides which way it loads, and the agent does not. A rule's frontmatter and its entry in
the gate table fix the way, so two agents writing the same file meet the same rules. Three ways
exist:

1. **Held**: the write waits until the rule has been read
2. **Gated**: the write waits only if the part of the file it changes carries the construct the rule
   is about
3. **Advisory**: the write never waits, and the rule is listed until it has been read

### Held

A rule with a blocking `hold` entry and no entry in
`tooling/monorepo/src/model/rules/selection/gates/` holds every write its `paths` select, with two
exceptions:

- **A write that changes only the constructs of an exclusive gate** is not held on it
- **A write that changes no comment** is not held on a rule scoped to prose alone

A held write is denied until the rule is released. The hold has five parts, each a subsection below:

1. **What releases a hold**: a full read of the rule or its card file, a delivered card or a
   preloaded bundle
2. **What a denial carries**: the held rules' cards within a size budget, and for a subagent the
   cards of later writes
3. **What stays held despite a card**: a thin card and a stale card
4. **The context a release reaches**: only the agent that made it
5. **How a requirements card releases a hold**: the digest comparison every card goes through

#### What Releases a Hold

Four things release a held rule:

1. **A full read of the rule**: a `Read` with no offset and no limit, in the writing context
2. **A full read of its card file**: a `Read` of the file the rule's requirements card is kept in
3. **A complete card delivered in a denial**: once the model is shown to have received the card
4. **A preloaded bundle**: a marker in the agent's own transcript, as
   [A Preloaded Card Bundle](#a-preloaded-card-bundle) describes

A retry before any of these is denied again.

A card releases the rule in the main thread and in a subagent alike, each for itself alone, while
its body digest still matches the rule's current one.

A card that a denial carries is recorded as pending against the denied call's tool-use id and the
rule body's digest. Each later denial that carries the card adds a record, and the gate keeps the
latest `PendingCardLimit` of them for each rule and context, a count in
`tooling/agents/src/rules/reads/read-sentinels.mts`. The card releases the rule only where, for any
one call recorded under the rule's current digest, the writing context's own transcript shows all of
the following:

1. **The result**: the transcript holds the denied call's result.
2. **The text**: that result holds the card's exact text.
3. **The receipt**: a line after the result shows that the model went on, which is either a model
   request or an assistant message other than the one that made the denied call.

A later turn alone does not show that the card arrived, because Claude Code can cut or replace a
denial, so the gate also reads the card's text out of the result. For the receipt, Claude Code logs
the request that carries a result before the model starts answering. It writes the transcript
asynchronously, so the request line is what releases the writes of an answer that is still
unwritten. Parallel writes of one message stay held together, since the model has not read a denial
while the message's other calls run.

#### What a Denial Carries

A denial that holds a write on rules carries their requirements cards, taken from their card files.
A thin card is carried too, and its rule is also listed for a full read. Three things decide what
else the denial's text holds:

1. **The size budget**: the cards that fit, and what happens to one that does not
2. **A card already in the conversation**: a held rule listed without its card's text
3. **Cards carried ahead**: the cards a subagent gets before a later write needs them

##### The Size Budget of a Denial

The gate composes the whole text of a card-carrying denial to fit `DenialByteBudget`, a count of
bytes in `tooling/monorepo/src/config/write-gate.mts`. The budget keeps the denial under the length
past which Claude Code cuts a hook's blocking output, keeping only its start and its end.

The held rules' cards fill the budget first. A held card that does not fit is not carried, and the
denial lists the rule by its card file, beside its full-rule path. The card file is read in full
before the write, and where that file is stale the full rule is read instead. Where the composed
text is still over the budget, the gate drops the cards carried ahead first, and then held cards
from the last one back.

##### A Card Already in the Conversation

The write calls of one assistant message are hooked one after another, so a later call's hook can
run after an earlier call's denial exists and before the model has read it. A held rule is listed
without its card's text where one of its pending records meets all of these:

- **Another call**: the record names a call other than the one being judged.
- **The same card**: the record's digest is the rule's current one.
- **In the transcript**: the transcript already holds that call's result, with the card's exact text
  in it.

The denial lists such a rule under a paragraph saying that its card is already in the conversation.
The write is still denied, and the release still waits on the proof for one of the recorded calls.
In every other case, a card that fits the budget is carried in full, so a call hooked before any
earlier result reaches the transcript carries the card again.

##### Cards Carried Ahead

A subagent reads a file before it edits it, and each denial replays its whole context. A
card-carrying denial to a subagent therefore also carries cards under the heading
`WRITE CARDS AHEAD`. They belong to the rules that a whole-file write to each file the subagent has
read would be held on, so that a later write to one of those files is not denied for them.

The cards ahead take the room that the held cards leave, up to `AheadByteBudget` in the same config
file. They leave out advisory rules, the rules the current write is held on, rules the subagent has
read or been carded for, and cards already in the conversation. Each one releases a later write as a
held rule's card does.

The gate stops offering a read file once every rule ahead for it was carried or its card is already
in the conversation. A denial that finds any card it would carry already in the conversation carries
none ahead, so a round of calls gets one section of them. The main thread's reads are not logged, so
its denials carry no cards ahead, and a notice that holds nothing carries none either.

#### What Stays Held Despite a Card

A delivered card does not always release its rule, and two kinds of card leave it held:

- **A thin card** stays held, except for a small edit, as
  [A Small Edit Releases a Thin Card](#a-small-edit-releases-a-thin-card) describes
- **A card rendered before the rule was last edited** stays held: the rule is held again and its new
  card is delivered

#### The Context a Release Reaches

A read releases only the agent that made it, and a subagent's own reads release only its own writes.

A subagent sent to read a rule releases nothing for the agent that sent it, since the sending call
returns at launch.

When a write is held on rules whose read is recorded for another agent or session, the denial's
header counts them. A hold that looks like a defect therefore says that the rules must be read in
the context that writes.

#### How a Requirements Card Releases a Hold

Three routes put a card in a context, and each ends in a `.carded` sentinel that holds the digest of
the rule body the card was cut from. The denial route records a pending card first, and records the
sentinel only on the proof that [What Releases a Hold](#what-releases-a-hold) sets out. The decision
then compares the digest with the rule's current one, so a rule edited after its card was delivered
is held again and its new card is delivered:

```text
 a held rule
      │
      ├──▶ a denial carries its card ──▶ .carded-pending ──▶ the transcript shows the result
      │                                                      with the card's text, and then
      │                                                      a receipt
      ├──▶ a full Read of its card file, which names the body digest in its header
      └──▶ a preloaded bundle: at an agent's first gate call the hook reads the agent's own
           transcript for `rule-card <stem> <digest>` lines and the card text after each
                │
                ▼
        .carded sentinel, per rule and per context, holding the body digest
                │
                ▼
        does the digest equal the rule's current one?
           │ no                                   │ yes
           ▼                                      ▼
   held again, new card delivered         is the card complete?
                                              │ yes                │ no
                                              ▼                    ▼
                                           released       is the write a small edit?
                                                              │ yes          │ no
                                                              ▼              ▼
                                                           released    held, read in full
```

Two branches of the diagram need more than a line: the bundle route, and the small edit that
releases a thin card.

##### A Preloaded Card Bundle

A bundle is a generated skill holding the cards of rules for one kind of file or work.
`tooling/monorepo/src/config/rule-bundle-kinds.mts` declares the kinds, `typescript`, `spec`,
`prose` and `session`, each with the paths of its files and the rules it names in `stems`. A bundle
holds two groups of rules:

- **The rules held on every tracked file of its kind**: each meets all five conditions below, and a
  kind that declares no paths has none.
- **The rules its kind names in `stems`**: each needs a complete card and has to attach on a file,
  on read or on create, which may leave it a rule that no write is held on, and the five conditions
  do not bind it.

The five conditions for the first group are these:

1. It holds writes to an existing file
2. It has a complete card
3. It declares no warning hold and no `binds.contexts`
4. It has no gate
5. Its `paths` match every tracked file of the kind

An agent definition preloads a bundle through its `skills:` list, as the `prose-writer` definition
preloads the `prose` bundle. Claude Code puts the skill's text in the agent's context at start
without a `Read`, so the read recorder never sees it.

The preload is written into the agent's own transcript instead, which the hook finds beside the main
transcript. A marker releases its rule for the agent where its digest matches the rule's current
card and the text that follows it is that card's whole text, so a bundle cut short releases only the
cards it delivered. An unreadable transcript releases nothing, and the agent gets the denial with
cards.

`yarn rules:build` writes the bundles, and `yarn rules:build:check` fails a stale bundle, a stray
one, and a bundle no committed agent definition lists. It also fails a bundle that leaves out a stem
its kind names in `stems`, which a rebuild does not fix: the name or the rule has to change.

##### A Small Edit Releases a Thin Card

A write is small when it is an `Edit` or `MultiEdit` of an existing file that changes at most the
lines and the characters `SmallEditLimits` sets in `tooling/monorepo/src/config/rules.mts`, counting
a `replace_all` edit once for each occurrence. A created file and a `Write` are never small, because
their whole text is new.

The size gate only loosens a hold: it never holds a write that a card would release.

### Gated

A rule with an entry in `tooling/monorepo/src/model/rules/selection/gates/` holds a write only where
the part of the file the write changes carries the construct the entry's pattern finds, such as a
`useState` call or a class list.

The gate cuts the file as the write leaves it into whole units, and the part is every unit the
change overlaps:

| File            | Unit                                                                 |
| --------------- | -------------------------------------------------------------------- |
| A script        | A top-level statement, with the comments and JSDoc blocks leading it |
| A markdown page | A block between blank lines, with a fenced block counted as one      |
| Any other kind  | The whole file                                                       |

Because a unit is whole, a line changed inside a JSDoc block brings the block and the declaration
beneath it, and the gate classifies the block as it would in the full file. Rewording the last
statement's block below holds the JSDoc rules for a constant, and neither the interfaces rule nor
the import rules, whose constructs sit in statements the edit leaves alone:

```diff
 import { readFileSync } from 'node:fs';

 interface Shape {
   readonly id: string;
 }

 /**
- * Defines the retry limit.
+ * Defines the retry ceiling.
  */
 const RetryCeiling = 3;
```

Two cases are judged on the whole file instead:

- **A write that creates the file**, since every unit is new.
- **A gate listed in `WholeFileRules`** in `selection/gates/gates.mts`, whose construct can span
  statements. The environment-variables gate is one, since an import of `process` at the top of a
  file stands for a read anywhere below it, and the async-concurrency gate another, since an edit
  that adds only a module-scope binding above a top-level `await` carries none of its tokens in the
  statements it touches.

A rule about the parts of a `package.json` is gated on the top-level keys the write changes, read
from the file before and after. A script-path edit holds the scripts rules and not the dependency
rules, and a write whose changed keys cannot be told holds them all.

The patterns over-match on purpose, because a pattern that misses a write its rule governs is a
silent skip, and one that matches a write it does not govern costs one read per session. A gated
rule the text does not exercise is counted once per session and holds nothing.

A rule whose `select.text` names only `jsdoc`, `comment` or both, gated or not, holds an `Edit` or a
`MultiEdit` of a script or a stylesheet only where the write adds, removes or changes a comment or a
JSDoc block, judged by the diff of the file's non-directive comments that `PROSE DEFERRED` uses.
Where every comment is left as it was, the rule is counted once and holds nothing. The exception is
a gate whose construct is a declaration, `ProseDeclarationGates` in `selection/gates/gates.mts`: the
component leaf and the class-list extraction rule still hold a write that exercises them and adds a
top-level declaration, as a new component without a block does. A `Write`, and a write that creates
the file, are still held on every such rule.

#### Exclusive Gates

A gate is exclusive where its construct is a kind of top-level statement the gate can recognize
alone. `tooling/monorepo/src/model/rules/selection/gates/` lists the exclusive gates with the test
each applies to a statement, and two are exclusive: the gates for relative imports and for tooling
layers, whose construct is an import or a re-export that names a module. A side-effect import such
as `import './app.mts';` does not make a write exclusive, since its place decides when its module
runs, and the tooling-layers detector still finds one.

A write whose whole change falls inside such statements, in the file before the write and in the
file after it, is held on the gated rules its text exercises and on no rule without a gate. A
comment changed between the statements, a statement of any other kind in the changed stretch, and a
deleted statement of another kind each make the write an ordinary one. A `Write` that creates a file
of only re-exports is judged the same way. The rules without a gate are counted once and hold
nothing, as an unexercised gated rule is.

### Advisory

A rule that declares a warning hold holds nothing. The gate lists it, with its `when` line, once per
file it governs in each context until it has been read, and the stop mode raises it once if the main
context wrote a file it governed and never read it. A subagent has no stop mode of its own, so its
listing is recorded only to keep it from repeating. The listing reaches the agent beside the write
and not before it, so the stop mode is what enforces the rule. `yarn rules:governing <files>` prints
the same line after the path, so a change as a whole is judged once before the first write.
