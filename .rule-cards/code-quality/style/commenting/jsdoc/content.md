<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/content.md by `yarn rules:build` — edit the library file, never this one. Rule body: aa144aeecc5d -->

# What a Block Says

A documentation block carries two things and refuses a third. Which declarations earn one is decided
per leaf of the taxonomy in
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`; the definitions
those leaves cite are the section _Thresholds, Reach and Vantage_ below. The block's shape is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`.

## The Three Terms
- **The what is the declaration's job, stated as one sentence.**
- **The why is context no code in the repository states, such as a business rule, a product decision, an external system's constraint, a specification, a fact about production data, an observed failure.**
- **The how is the mechanism (what the unit holds, what it calls, what happens when it runs, how its pieces relate), and it is never written, at any threshold, on any kind of declaration.**

## The What Opens the Block
- **The opening sentence states the what, in the grammatical form the declaration's vantage fixes below (a function opens on a predicate, a property on a noun phrase).**
- **At every vantage the sentence has a subject the reader can identify.**
- **A caption names a thing and withholds the verb: `The subscriber's journey, newest first.` on a function becomes `Loads the calling subscriber's journey, newest first.`, the noun phrase now the object.**
- **An interrogative opener (`Whether`, `Where`, `What`, `Which`, `When`, `How`) or a pronoun opener (`It`, `This`) leaves the reader without a subject.**
- **`Whether` is a defect only where the vantage wanted a verb.**
- **A caption is a sentence missing a verb its vantage required, never one whose vantage never wanted a verb: `The number of milliseconds before the request is abandoned.` on a member is finished.**

## Thresholds, Reach and Vantage
- **Every leaf of the applications taxonomy states two thresholds, earned separately, and the pair decides both whether a block exists and what it may contain.**

### The What Threshold
- **The what threshold is a trigger, not a level.**
- **A `name-gap` declaration may carry a standalone what where the name and the type leave the meaning open.**
- **A `public-surface` declaration may carry a standalone what because the reader cannot see the body, whatever the name's quality.**
- **A `why-bound` declaration never carries a standalone what: the what exists only to open a block a why has already earned.**
- **A `none` declaration never carries a what, no why qualifies either, and the declaration carries no block.**
- **`public-surface` is the threshold of an exposed whole (a function, a class, a type, a contract's method), and of a script, which is a file run as a command.**
- **`name-gap` is the threshold of a part (a member, a parameter, an enum case) and of a class's own private method or static member; a default applied inside a body is such a gap, and `@default` is where it goes.**
- **`why-bound` is the threshold of a module-local declaration, a component props interface, a class list, a local variable, a constructor, a framework-contract export, a component, and the file.**
- **`none` is the threshold of a method written to satisfy a contract, documented once on the contract.**
- **A permitted what is a ceiling, not an invitation.**

### A Description That Restates the Name Is Deleted
- **The floor under every threshold: a description that only restates what the declaration already says is deleted, not improved, and `jsdoc/informative-docs` reports it at `error`.**

### The Why Threshold Is a Radius
- **The why threshold names the boundary the justification must clear.**
- **It is checked by deletion: remove everything inside the boundary and ask whether the sentence could still be known.**
- **A why at the `declaration` radius must not be derivable from this declaration and its own body, and it may still be about other code in the repository.**
- **A why at the `file` radius must not be derivable from anything in this file, and it may still be about other files and packages.**
- **A why at the `repository` radius must not be derivable from any code in the repository, and it may only be about the world outside it.**
- **Every JSDoc leaf sits at `repository`.**

### Reach
- **Reach is a level of the taxonomy, not a modifier: a leaf whose thresholds vary by reach splits into `exposed` and `internal` children, each stating its own pair.**
- **A declaration that is exported, or a public class member, is `exposed`; a module-local declaration, or a private or protected member, is `internal`.**

### The Opening Follows the Vantage
- **The first sentence says what the declaration is from the position the reader stands in when they meet it.**
- **An agent, which the reader invokes and which does something, opens on a predicate whose subject is the declaration.**
- **A value, which the reader reads a value off, opens on a noun phrase naming what the value is.**
- **A slot, which the reader supplies and which settles something when supplied, opens on a noun phrase naming what supplying it settles.**
- **A definition, which the reader refers to as a shape or a fixed quantity, opens on `Defines`, or on `Describes` for a shape mirroring something outside the code.**
- **The test is mechanical: put the declaration's own name in front of the sentence, with the connector its vantage takes, and see whether it parses.**
- **A property opens on a noun phrase.**
- **Name a role, never a syntactic kind.**
- **Three things are fixed: the vantage, the ban on syntactic classifiers, and the floor that no opening restates the name.**

### The Why Comes From Outside the Code
- **The why on any leaf is held to one test no threshold relaxes: no code anywhere tells you this.**
- **A why comes from one of these, and a sentence that cannot name its source is not a why: a business rule; a product decision; an external system's constraint; a specification; a fact about the data in production; a failure that was observed.**
- **None of these qualifies, however phrased: what the body does, in any register; what a framework mechanism does; what another file does with this declaration; what another package does; what the type already says.**
- **Delete the repository and ask what survives.**
- **Then ask what the reader would get wrong without it.**

### A Block Attaches to the Narrowest Thing It Is About
- **A parent (a component, a class, a function, a file) carries a block only for what nothing inside it can own.**
- **An explanation about one prop or one field belongs on that member, inside the props interface or the type.**
- **An explanation about one value inside the body belongs on a named constant, extracted to carry it.**
- **An explanation about one element in the markup belongs on the component that renders that element.**
- **An explanation about one method's contract belongs on that method, never the class.**
- **An explanation about one parameter belongs on that parameter's `@param`.**
- **An explanation about nothing narrower than the whole belongs on the parent, and only here is the parent's block right.**

### A Block That Rescues a Name Is a Defect
- **When a block is needed to say what a declaration does, the response is a rename.**
- **A floor, not a ceiling: a block that clears its leaf's thresholds is never removed for being unrequested.**
- **Never volunteered: a block is written because the declaration being changed earns one, never because a file looked undocumented.**
- **Unless explicitly requested, never add a file-level block to a file that has managed without one (a script excepted, which requires one), and never add a block to a declaration the change does not touch.**
- **A declaration being added or modified takes the block its leaf earns.**
- **Where an untouched file or declaration genuinely warrants a block, say so and let the developer decide.**

## The Why Carries Only What the Code Cannot Say
- **A sentence a competent reader could derive from the code (the lines in front of them, or any other file in the repository) goes.**
- **Implementation narration is the how wearing the why's clothes: prose restating the mechanism in better English than the code.**
- **A paragraph none of whose sentences survive was narration whatever its subject.**

## The What Line Stands or Falls With the Why
- **Wherever the what does not stand alone, a block is what-plus-why or it is nothing.**
- **When the why fails the test, the whole block goes, opener included: trimming a narrated block back to its opening line is the wrong repair every time.**
- **When the why survives, the what stays even though it is redundant.**

## Nothing That Can Go Stale Without a Code Change
- **A block never carries information whose correctness is owned outside the file, on the terms `docs/wiki/practices/code-quality/style/commenting/comments.md` sets for a comment.**
- **Historical context of every kind is left out: the bug it fixed, the incident that motivated it, what the code replaced, who asked for it, when it landed.**
- **Comparative phrasing, such as "a flatter version of the previous config", fails the same test.**
- **What a block says is what the declaration is and why it is shaped that way _today_.**

## A Block Is Only as Specific as Its Point
- **A block states a fact only as specifically as its purpose needs.**
- **A specific that is the block's point stays: a threshold the code enforces, or an external constant.**

## A Block States Behavior Exactly
- **A block that is approximately true is worse than none: the wrong verb, a condition stated as an outcome, an error path left out.**
- **Changing described behavior means changing the block in the same edit; a block left behind is a defect that change introduced.**

## Ordering and Paragraphs
- **Write formal English, complete per `docs/wiki/practices/documentation/complete-sentences.md`.**
- **The first paragraph always states what the declaration does.**
- **Whatever else the reader needs (business context, a rationale, an edge case) follows in its own paragraph, separated by a blank line and never woven into the opening sentence, each further concern taking a paragraph of its own.**
- **A block is prose, not a list of observations.**
- **A paragraph holds two to four sentences, then a break.**
- **Past four sentences, break; two one-sentence paragraphs in a row want joining unless the ordering rule separated them.**
- **A block earns length by having more to say, never by saying the same thing at greater length.**
- **Four prose habits are banned by name:**
- **The aphorism is banned: a framing sentence that sounds like a thesis and states no fact, such as `Every constraint on a likeness is finally a constraint on what may appear beside it.`**
- **Stacked asides are banned: one parenthetical mid-sentence is fine, and two turn the sentence into a puzzle the reader reassembles.**
- **The inversion is banned: a subordinate clause front-loaded and the subject withheld.**
- **State the purpose as a purpose rather than leaving the reader to work out which sentence was the point.**
- **The literary closer is banned: a final flourish restating what the block already said in better clothes, such as `Order, in the end, is a local matter.`**

### A Discrete Set Inside a Block Is a List or a Table
- **No scattered fragments.**
- **A sentence opens on a capital letter, never on a code reference.**
- **Use a numbered list for a discrete set under one umbrella.**
- **The introducing sentence of a numbered list may be the what itself, where the items are the declaration's purpose.**
- **The bold term of a numbered list item names a case: a frame the component renders in, a state the value takes, a branch the caller can be on.**
- **Items that are not cases take no term: two properties of one behavior are a plain list.**
- **Use a table where the content is two-dimensional or comparative.**
- **A sentence above a table says what it holds, ending in a colon, on the same terms as a list's.**
- **Every line of a table stays within 100 characters, with cell text shortened to fit (brevity over formal sentences inside a cell, as long as the meaning survives) and never the table abandoned and never a table that overflows.**

## A Block Annotates a Declaration
- **It annotates a declaration.**
- **A declaration object is the one literal whose properties are declarations.**
- **Link, do not quote.**
- **Document members on the members.**

## Referencing a Construct With `{@link}`
- **Use `{@link}` liberally, for a concrete construct (a type, an interface, a class, a component, a function, a method, an enum, a constant) whether declared here, imported, or defined in a third-party package.**
- **A primitive or built-in shape (`string`, `number`, an inline object shape) never takes a link.**
- **A noun with no construct behind it is worth a second look: sometimes the thing has no name and should get one, per `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`; where it genuinely has none (the viewport, the reader, the split), plain prose is correct.**
- **The reference does not have to resolve.**

## Citing a Source With `@see`
- **`@see` cites a resolvable construct whose own documentation carries the explanation, with a sentence saying what the reader will find there.**
- **A URL is never cited: a specification or vendor page is an external reference, and the constraint the code answers to is stated in the block.**
- **An argument is written once, on the declaration that owns it.**
- **A documented type is cited, never re-described.**
- **A citation for the declaration is `@see`; a reference inside a sentence is `{@link}`, which the sorter never touches, so `…using the casing {@link FormatNameOptions} selects.` stays in its sentence while `@see {@link FormatNameOptions} for the options available.` lands at the head.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/content.md
