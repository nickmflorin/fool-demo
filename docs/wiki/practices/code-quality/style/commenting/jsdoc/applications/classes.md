<!-- Rule-sync: da9cb148c6d0 -->

# Classes (code = `classes`, path = `classes`)

A class with behavior of its own is one whose members include a method the class itself defines: a
service, a repository, a controller, a gateway. A class is met by name long before any member (in a
constructor injection, a module registration or an import), and its members divide into those a
caller reaches and those only the class does. The rule does not reach a test file: a `*.test.*` or
`*.spec.*` file is outside it.

Reach does most of the work on this page, which is why four of its leaves split. A public member is
read by anyone holding an instance, with no body behind the name; a protected or private one is read
by someone already in the class, who can see everything the block might have said.

The thresholds each leaf states (`name-gap`, `public-surface`, `why-bound`, `none`) and the why
radius (`repository`) are defined in [Two Thresholds, Not One](./index.md#two-thresholds-not-one),
reach in [Reach Is a Leaf, Not a Modifier](./index.md#reach-is-a-leaf-not-a-modifier), and the
vantages an opening is written from in
[The Opening Follows the Vantage](./index.md#the-opening-follows-the-vantage).

Two neighboring kinds of class are filed elsewhere:

- **A class whose members are decorated fields and nothing else**, such as an entity, an object type
  or an input type: `record-types|data-shapes`
- **An abstract class that only declares what implementers must provide**:
  `record-types|behavioral-contracts`

## The Class Itself (code = `self`, path = `classes|self`)

- **What**: `public-surface`. A class is met by name at an injection site or an import, with no body
  behind the name, so a sentence naming the one responsibility its methods serve is worth writing.
- **Why**: `repository` (a business invariant its callers must know or a lifetime rule the framework
  does not enforce). How the class maintains an invariant is the body, and a why about one method
  belongs on that method rather than on the class.
- **Reader**: someone meeting the class by name (at an injection site, a module's providers list, an
  import) who has not read the method list
- **Opening**: the **agent** vantage, a predicate naming the responsibility (`Owns`, `Coordinates`,
  `Resolves`, `Schedules`). A class acts, so it takes a verb rather than the `Defines` a shape
  takes, and never the classifier. `A class that owns…` opens on the declaration form the reader is
  looking at, and `Owns…` is the same sentence with three words removed. Two non-verb openings are
  available:
  - Any class may open on `An extension of {@link SomeBase} that…`, because the inheritance is a
    fact about the contract rather than about the syntax.
  - An `Error` subclass may open on `Thrown when…`, or `An {@link Error} that is thrown when…`,
    because an error's contract is the condition that raises it rather than anything it does.
- **Tags**: none. `@property` is disallowed; members are documented on the members.
- **Never**: the method list in prose. A block reciting what the class can do is the same defect as
  a block reciting a type's members, at a larger scale and with more room to hide in.

```typescript
// Disallowed: three sentences recounting the method list, which is directly below and stays correct
// on its own.
/**
 * Handles saved responses. Provides methods to create, list and delete them, and coordinates with
 * the conversation service to resolve the originating session for each one.
 */
@Injectable()
export class SavedResponseService {
  /* ... */
}
```

```typescript
// Correct: one responsibility, plus a term of the subscription that no code states and that no
// single method owns — it governs every read and every delete on the service.
/**
 * Owns the lifecycle of a subscriber's saved responses.
 *
 * A subscriber keeps their saves for the life of the account rather than the life of the
 * subscription, which the plan's terms promise and which no expiry on this service may shorten.
 */
@Injectable()
export class SavedResponseService {
  /* ... */
}
```

## Constructors (code = `constructor`, path = `classes|constructor`)

- **What**: `why-bound`. The parameters are the dependency list and under injection they are typed,
  named and visible, so a sentence naming them restates the signature.
- **Why**: `repository` (a dependency injected in a non-obvious way for a reason outside the code,
  or work done at construction that an outside system's behavior forces)
- **Reader**: someone reading the class, who can see every parameter and its decorator
- **Opening**: the **agent** vantage, `Constructs`, and the sentence names what is particular to
  this constructor, never that it constructs the class.
- **Tags**: none by default. `@param` on an injected dependency restates the parameter's type.
- **Never**: the dependency list in prose, or in `@param` tags.
  `Constructs the service with its repository and the conversation service.` is the parameter list
  restated.

```typescript
// Disallowed: the dependency list restated twice, once in prose and once in a `@param` tag.
@Injectable()
export class TranscriptionService {
  /**
   * Constructs the service with its configuration.
   *
   * @param {ConfigService} config The configuration service.
   */
  constructor(private readonly config: ConfigService) {
    /* ... */
  }
}
```

```typescript
// Correct: the provider's cold start is a fact about a system outside the repository, and what it
// justifies is the timing of construction, which belongs to no single member.
@Injectable()
export class TranscriptionService {
  /**
   * Constructs the service and opens the provider client immediately.
   *
   * The speech provider takes several seconds to answer its first request after an idle period, and
   * an item starting a sitting is who would wait for it if the client opened on first use.
   */
  constructor(private readonly config: ConfigService) {
    /* ... */
  }
}
```

## Methods (code = `methods`, path = `classes|methods`)

The methods a class defines divide by where their promise is made. A method with no counterpart on
an interface or an abstract parent makes its own promise, and is documented here. A method written
to satisfy a contract inherits a promise already documented, and adding a block produces a second
copy. An override that changes what a caller may rely on (a narrower guarantee, an additional side
effect) has a counterpart in name only: it makes a promise of its own, so it is an own method, filed
at `classes|methods|own|exposed`, and its block states only the difference.

### Own Methods (code = `own`, path = `classes|methods|own`)

The why is `repository` at both reaches (a constraint an external system imposes, a fact about the
data, a product decision), and an edge case the body handles is the body rather than a why. Both
take the **agent** vantage: `Loads`, `Records`, `Resolves`, never classified by syntax, since
`A method on this class that resolves…` names what the reader is already looking at and the sentence
improves by starting at `Resolves`. `@param`, `@returns` and `@throws` follow the terms of
`functions|parameters-return`, and neither reach puts the body into prose.

### Exposed Own Methods (code = `exposed`, path = `classes|methods|own|exposed`)

- **What**: `public-surface`. A caller holding an instance has the signature and no body, so a
  sentence saying what the method does is worth writing even where the name is good.
- **Why**: `repository`, as in _Own Methods_
- **Reader**: a caller holding an instance who sees the signature
- **Opening**, **Tags**, **Never**: as in _Own Methods_

### Internal Own Methods (code = `internal`, path = `classes|methods|own|internal`)

- **What**: `name-gap`. A method only the class calls is read with its body beneath the block, so a
  sentence is worth writing only where the name leaves something open: what the method returns or
  settles, or an effect the name does not announce.
- **Why**: `repository`, as in _Own Methods_. A why adds a paragraph after the what and is never
  required for the block to stand.
- **Reader**: someone already in the class, with the body directly beneath the block
- **Opening**, **Tags**, **Never**: as in _Own Methods_

```typescript
// Correct: a public method whose signature does not say what a miss returns.
export class SavedResponseService {
  /**
   * Resolves the conversation a save was taken from, or null when the conversation has since been
   * deleted.
   */
  async resolveOrigin(savedResponseId: string): Promise<Conversation | null> {
    /* ... */
  }
}
```

```typescript
// Disallowed: the same public method with its body in prose, which tells the caller how the lookup
// runs rather than what a miss returns.
export class SavedResponseService {
  /**
   * Loads the save, then queries the conversation repository by the save's `conversationId`.
   */
  async resolveOrigin(savedResponseId: string): Promise<Conversation | null> {
    /* ... */
  }
}
```

```typescript
// Correct: a private method whose name does not say what a miss returns, so the what is worth a
// sentence with no why beside it.
export class SavedResponseService {
  /**
   * Resolves the conversation a save was taken from, or null when it has since been deleted.
   */
  private findOrigin(savedResponseId: string): Promise<Conversation | null> {
    /* ... */
  }
}
```

```typescript
// Disallowed: a private method documented with a what its name already carries.
export class SavedResponseService {
  /**
   * Maps a saved response entity to its summary.
   */
  private toSummary(entity: SavedResponse): SavedResponseSummary {
    /* ... */
  }
}
```

```typescript
// Correct: the same private method, where a why exists.
export class SavedResponseService {
  /**
   * Maps a saved response entity to its summary.
   *
   * The summary card renders the excerpt beside the item's name, where a cut mid-word reads as a
   * typo in the item's own voice.
   */
  private toSummary(entity: SavedResponse): SavedResponseSummary {
    /* ... */
  }
}
```

### Implementing Methods (code = `implementing`, path = `classes|methods|implementing`)

- **What**: `none`. A method written to satisfy an interface or an abstract parent is documented
  once, on the contract, at `record-types|behavioral-contracts|methods`.
- **Why**: does not apply. A method that changes what a caller may rely on is not implementing the
  contract; it is `classes|methods|own|exposed` and carries its why in that leaf.
- **Reader**: the contract's reader. Hover on the implementation surfaces the contract's block.
- **Opening**: does not apply
- **Tags**: none
- **Never**: a copy of the contract's block. Repeating it produces several copies of one
  description, and they drift the first time either is edited.

```typescript
interface ISavedResponseStore {
  /**
   * Loads the calling subscriber's saved responses, newest first.
   */
  loadAll(subscriberId: string): Promise<SavedResponse[]>;
}

// Disallowed: a second copy of the block on `ISavedResponseStore.loadAll`.
export class PostgresSavedResponseStore implements ISavedResponseStore {
  /**
   * Loads the calling subscriber's saved responses, newest first.
   */
  async loadAll(subscriberId: string): Promise<SavedResponse[]> {
    /* ... */
  }
}

// Correct: nothing on the implementation, because the contract carries the block.
export class PostgresSavedResponseStore implements ISavedResponseStore {
  async loadAll(subscriberId: string): Promise<SavedResponse[]> {
    /* ... */
  }
}
```

## Accessors (code = `accessors`, path = `classes|accessors`)

An accessor is a getter or a setter. A caller reads it as a property (`sitting.durationMs`) and the
class writes it as a method with a body. The block is written to the caller.

The why is `repository` at both reaches (the fact about the data that makes the value what it is,
the product rule a setter enforces). Both take the **value** vantage for a getter, since the caller
meets a value whatever the body does to produce it, so `The elapsed time between…` and never
`Returns the elapsed time…`. A setter is a **slot**, because the caller supplies it, and opens on a
noun phrase naming what supplying it settles. Neither reach writes `@returns`, which restates the
property's type, and neither puts the computation into prose in any register: "Subtracts the first
moment's timestamp from the last" is the body, and "unaligned moments are excluded" is the body
summarized.

### Exposed Accessors (code = `exposed`, path = `classes|accessors|exposed`)

- **What**: `name-gap`. An accessor is met as a member, in a list beside its siblings, so it earns a
  sentence only where the name leaves something open: what the value is, or that it is computed
  rather than stored.
- **Why**: `repository`, as in _Accessors_
- **Reader**: a caller reading the value off an instance, who sees a property and cannot see the
  body that computes it
- **Opening**, **Tags**, **Never**: as in _Accessors_

### Internal Accessors (code = `internal`, path = `classes|accessors|internal`)

- **What**: `why-bound`. A private accessor is read by someone who can see what computes it.
- **Why**: `repository`, as in _Accessors_, and it is the whole justification for the block.
- **Reader**: someone already in the class
- **Opening**, **Tags**, **Never**: as in _Accessors_

```typescript
// Correct: that the agent's clock runs ahead of the recording is a fact about the capture hardware,
// and nothing in the body records it.
export class SittingClock {
  /**
   * The elapsed time between the sitting's first and last aligned moments, in milliseconds.
   *
   * An unaligned moment's timestamp is the capture agent's clock, which runs several seconds ahead
   * of the recording's, so it cannot contribute to a duration measured in recording time.
   */
  get durationMs(): number {
    /* ... */
  }
}
```

```typescript
// Disallowed: the computation in prose.
export class SittingClock {
  /**
   * Returns the last aligned moment's timestamp minus the first aligned moment's timestamp.
   */
  get durationMs(): number {
    /* ... */
  }
}
```

## Properties (code = `properties`, path = `classes|properties`)

A property here is a field on a class with behavior, as opposed to a field on a decorated data
shape, which is `record-types|data-shapes|members`.

The why is `repository` at both reaches. Both take the **value** vantage (a noun phrase completing
"this member is") for the ordinary field, which a consumer reads off an instance and never sets.
`Defines the warmup portion of an instance.` is the recurring error: there is no act of supplying
for it to describe. A field a caller is expected to assign is a **slot**, and opens on a noun phrase
naming what assigning it settles.

`@default` is written where the value is assigned somewhere the declaration does not show (a
constructor, a lifecycle hook) and not where the initializer is on the declaration line. Neither
reach restates the name and the type, and neither describes how or when the class assigns the value:
"updated as each batch completes" is the body.

### Exposed Properties (code = `exposed`, path = `classes|properties|exposed`)

- **What**: `name-gap`. A public field is a member met in a list, so it earns a sentence only where
  the name and the type leave something open: the unit, what `null` means, where the value's limit
  comes from.
- **Why**: `repository`, as in _Properties_
- **Reader**: a caller reading the field off an instance, who has the name and the type and cannot
  see where the class assigns it
- **Opening**, **Tags**, **Never**: as in _Properties_

### Internal Properties (code = `internal`, path = `classes|properties|internal`)

- **What**: `why-bound`. A private field is read only inside the class, where every assignment to it
  is visible.
- **Why**: `repository`, as in _Properties_, and it is the whole justification for the block.
- **Reader**: someone already in the class
- **Opening**, **Tags**, **Never**: as in _Properties_

```typescript
// Correct: that the allowance comes from the subscriber's plan is a business rule, which the type
// and the initializer do not carry. The name and the initializer of `alignedCount` leave nothing
// open, so it carries no block.
export class AlignmentJob {
  /**
   * The number of alignment retries this job may still make, drawn from the subscriber plan's
   * allowance rather than a fixed limit.
   */
  retriesRemaining: number;
  alignedCount = 0;
}
```

```typescript
// Disallowed: the first restates the name and the type; the second describes when the class updates
// the value, which is the body.
export class AlignmentJob {
  /**
   * The retries remaining.
   */
  retriesRemaining: number;
  /**
   * The number of moments aligned so far, updated as each alignment batch completes.
   */
  alignedCount = 0;
}
```

## Static Members (code = `static-members`, path = `classes|static-members`)

A static member is a static method or a static field. A static method is a function at the class's
reach and takes the function's criteria; a static field is a constant at the class's reach and takes
the constant's.

A static member borrows the leaf that matches its shape: a static method behaves as
`functions|plain` does and a static field as `values|constants` does, at the class's reach rather
than the module's, except that a private static member takes the `name-gap` threshold below. The why
is `repository` at both reaches, the opening follows the shape (the **agent** vantage for a method,
the **definition** vantage for a field), and neither reach puts the body or the initializer into
prose, nor writes a block on a static factory that restates the class's own.

### Exposed Static Members (code = `exposed`, path = `classes|static-members|exposed`)

- **What**: `public-surface`. Someone reaching the member through the class name
  (`SittingClock.fromRecording(…)`) sees the signature or the type and nothing else.
- **Why**: `repository`, as in _Static Members_
- **Reader**: a caller reaching the member through the class name
- **Opening**, **Tags**, **Never**: as in _Static Members_

### Internal Static Members (code = `internal`, path = `classes|static-members|internal`)

- **What**: `name-gap`. A private static member is reached only from inside the class, with its body
  or initializer beneath the block, so a sentence is worth writing only where the name leaves
  something open.
- **Why**: `repository`, as in _Static Members_. A why adds a paragraph after the what and is never
  required for the block to stand.
- **Reader**: someone already in the class
- **Opening**, **Tags**, **Never**: as in _Static Members_

```typescript
// Correct: a static factory whose name does not say which instance it produces.
export class SittingClock {
  /**
   * Builds a clock that reads the sitting's timestamps as recorded, without the agent's clock
   * offset.
   */
  static fromRecording(sitting: Sitting): SittingClock {
    /* ... */
  }
}
```

```typescript
// Disallowed: the same factory with a block that restates its name, so the caller still cannot tell
// which timestamps the clock reads.
export class SittingClock {
  /**
   * Creates a sitting clock from a recording.
   */
  static fromRecording(sitting: Sitting): SittingClock {
    /* ... */
  }
}
```

```typescript
// Disallowed: the initializer restated.
export class SittingClock {
  /**
   * Defines the default offset of zero.
   */
  static readonly DefaultOffsetMs = 0;
}
```
