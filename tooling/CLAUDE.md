# Tooling Workspaces

This file sets where logic lives in every workspace under `tooling/` and how that logic is shaped
into classes. It merges with the root `CLAUDE.md` and overrides nothing in it. Three committed rules
state the requirements this file organizes:

- **`.rule-library/architecture/tooling-models.md`**: logic over the repository is a method or
  property on a model in `tooling/monorepo/src/model/`, a model is added where none fits, every
  other file holds only its process's flow, and `@tooling/lib` knows no other workspace's subject
- **`.rule-library/architecture/domain-placement.md`**: which workspace and module a declaration
  goes in
- **`.rule-library/code-quality/code-organization/module-depth.md`**: the deletion, depth, seam and
  passed-in-dependency tests

## The Tooling Architecture

`tooling/monorepo/src/model/` is the architectural foundation of the tooling: it is the one place a
model is defined, and every model and all logic characteristic of a model live there.
`@tooling/agents`, `@tooling/docs` and `@tooling/github` define no models: they are the workspaces
that run things, and each one uses the models inside its own scripts, hooks and other processes and
writes only what is specific to that process. A model is a class that owns one subject the tooling
reads or acts on. A class written in a process workspace that reads, derives or decides something
about the repository is a model in the wrong place, however convenient the placement was for its
first caller. The diagram shows which layer imports which, with each arrow pointing at the layer
imported:

```text
@tooling/agents, @tooling/docs, @tooling/github     the flow of an entry point, a hook or a script
                      │
                      ▼
tooling/monorepo/src/model/                         every model, via Repository or a constructor
                      │
                      ▼
@tooling/lib                                        generic readers and helpers
```

The architecture has four parts:

1. **The Model Layer**: every model, and all logic characteristic of a model
2. **A Process Workspace**: the flow of its own entry points, hooks and scripts
3. **`@tooling/lib`**: generic readers and helpers that know no other workspace's subject
4. **An Entry Folder's Sibling Files**: the parts of one entry's flow that a spec imports

### The Model Layer

The model layer is `tooling/monorepo/src/model/`, and these requirements bind it:

- **Organized modules**: the layer is a folder per subject, a model per class, and a collection
  model per set of models.
- **Logic characteristic of a model**: the layer holds anything that reads, derives or decides
  something about the repository's data or about a rule's tests. A scan of the files a rule governs,
  a comparison against a base, a finding and the line that renders it are all characteristic of a
  model.
- **The test for that logic**: the answer is the same whichever command, hook or script asks. Logic
  that passes is the model's, whichever workspace needed it first.
- **The `Repository` entry**: a consumer reaches a model that reads the checkout's own data (its
  root, its manifests, its rule corpus, its file tree) through the `Repository` model, which builds
  that model lazily and exposes it as a property, or as a method where it takes arguments. Such a
  subject that the `Repository` does not reach gains its model and its entry on the `Repository` in
  the same change. A model whose inputs all arrive as arguments never gains an entry: it is built by
  its own named constructor and imported where it is used.
- **The types of a model's answers**: a finding kind, a finding type and a verdict type sit in the
  `types.mts` of the model that returns them.
- **The tables a model applies**: a threshold, a ceiling or a table of kinds is config in
  `tooling/monorepo/src/config/`, which the model reads.

A model that needs something a process workspace provides still lives in the model layer, and never
moves into that workspace to reach it. Git is the common case: only `GitClient` and `GitHubClient`
in `@tooling/github` run `git` and `gh`, and the model layer cannot import `@tooling/github`. The
model therefore declares, in its own `types.mts`, the interface of the git operations it needs,
takes an object of that interface through its named constructor, and asks it. `GitClient` implements
that interface, and the script or hook that runs the model passes the client in:

```typescript
// Correct: the model declares the git it needs and lives in tooling/monorepo/src/model/; the
// script in @tooling/github or @tooling/agents builds the client and passes it in.
// tooling/monorepo/src/model/orders/types.mts
export interface IOrdersGit {
  getChangedPaths(range: RevisionRange): Result<readonly string[], Error>;
}
// tooling/agents/src/orders/scripts/report-orders/exec.mts
const orders = Repository.current().orders({ git: GitClient.at({ cwd: root }) });

// Disallowed: the model is written in @tooling/github so that it can run git itself, and every
// other workspace that needs it now reaches past the model layer.
// tooling/github/src/orders/orders.mts
export class Orders {
  public changedSince(base: string): readonly string[] {
    return linesOf(git(['diff', '--name-only', base], { cwd: this.root }));
  }
}
```

### A Process Workspace

A process workspace is any tooling workspace's code outside the model layer and `@tooling/lib`, such
as `@tooling/agents`, `@tooling/docs` and `@tooling/github`. It holds only what is specific to one
process:

- **An entry point's flow**: reading its arguments, resolving process inputs such as the root or a
  base ref, calling model methods, formatting and printing the report, and setting the exit code.
- **A hook's handler**: reading the payload, asking the models, and returning the hook's decision.
- **A script's wiring**: a loader table, a registration or a command line.

The test for flow is that it decides how this one process obtains its inputs or reports its output.
Anything else in the file is logic characteristic of a model.

Every script and hook that reads a command line declares it with `Command` from
`@larder/node-lib/cli`, the commander setup in `packages/node-library/src/cli/`, and never with
`process.argv` read by hand, with `node:util`'s `parseArgs` or with a parser of its own:

- **The declaration**: `Command.named(name)` chains `.argument()`, `.option()` and
  `.requiredOption()`, and an option's value is coerced by a parser passed to it, such as
  `commaList` or `collectedValues` from the same module, or one that throws `InvalidArgumentError`.
- **The parse**: `parseArguments(argv)` returns a `Result`, and a failed parse is an
  `ArgumentsError` whose kind separates a help request from invalid input. It is the one error a
  tooling script returns that is outside the `ToolingError` family, because `@larder/node-lib`
  cannot import `@tooling/lib`, and it is never subclassed.
- **The report**: `exitStatusOf` writes that error to the matching stream and returns the exit
  status, so no script picks the status for a usage error itself.
- **What the parser cannot say**: a rule across several flags is checked after the parse, in the
  same file, and returns an `ArgumentsError` of kind `Invalid`.

### `@tooling/lib`

`@tooling/lib` holds generic readers and helpers, and these limits bind it:

- **What it holds**: a reader of structured data from a format (markdown, JSON, frontmatter, a shell
  command) or a helper a process runs with (the filesystem, a child process, the error base).
- **What it never holds**: a rule's threshold or ceiling, a finding kind, a finding or verdict type,
  a comparison against a base, or a validation of any subject.
- **`tooling/lib/src/markdown/`**: a module there returns only the structure of a markdown text (its
  headings, sections, paragraphs, sentences, lists, tables and fences). It never says whether that
  structure is acceptable.
- **The test**: a declaration's name and doc make sense to a reader who has never seen another
  tooling workspace.

### An Entry Folder's Sibling Files

A file beside an `exec.mts` holds a part of that entry's flow, split out so a spec can import it:

- **What a sibling may hold**: the argument parser, the report printer, or a `main` that takes the
  arguments and the working directory and returns the exit status.
- **What a sibling never holds**: a function that reads the repository, scans files, compares
  against a base or formats one finding. Each of those is a member of a model.
- **Logic a second entry or a spec of the logic needs**: it is a model's, never a sibling's.

The pair below shows one validator's entry folder written both ways, over an invented `Orders`
collection model that the `Repository` reaches as `repository.orders`:

```typescript
// Correct: the entry resolves its one process input, asks the model, prints and exits.
// tooling/<workspace>/src/orders/validation/validate-orders/exec.mts
const findings = Repository.current().orders.findingsSince(baseRefOf(process.argv));

for (const finding of findings) {
  process.stderr.write(`${finding.line}\n`);
}
process.exitCode = findings.length === 0 ? 0 : 1;

// Disallowed: the sibling holds the scan, the comparison and the formatting as free functions, so
// no other entry, hook or model can ask the same questions.
// tooling/<workspace>/src/orders/validation/validate-orders/main.mts
export const scanOrders = (root: string): readonly OrderFinding[] => {
  /* ... */
};
export const ordersAtBase = ({ base, root }: OrdersAtBaseOptions): readonly OrderFinding[] => {
  /* ... */
};
export const defectsOf = (findings: readonly OrderFinding[]): readonly string[] => {
  /* ... */
};
```

## Where Behavior Goes

The subject of a piece of behavior is what it reads or computes, never who calls it. Place the
behavior by taking these steps in order and stopping at the first that fits:

1. **One instance of a model owns the subject**: the behavior is a method where it takes arguments
   and a property where it does not. A derived value that takes no argument is a cached property.
2. **The behavior is about many instances**: it is a method on the collection model, a class that
   wraps one collection of models and owns every filter, lookup and total over it. Where only an
   array exists, add the collection model, since a function taking `readonly Order[]` is a method of
   `Orders`.
3. **No model owns the subject, but one could**: add the model. Two functions taking the same
   entity, or the same root path, as their first parameter are a class not yet written.
4. **It builds an instance**: it is a static named constructor, so no constructor does work and no
   caller assembles arguments before `new`.
5. **It reads a file or spawns a process**: the read sits in a named constructor or in the model
   that wraps the outside resource, and the computation takes what was read.
6. **It changes something**: it is a command, kept apart from the query that reports on it, so a
   query can run twice with no difference.
7. **It can fail on valid input**: the failure is a returned `Result`, never a throw.
8. **The class now spans more than one subject**: split it behind the same interface with a private
   engine, a collaborator the class builds and hides.

A free function is correct only where the first three steps all fail:

- It transforms plain data crossing a boundary (parsed JSON, a schema-inferred value, a wire
  payload) that no model wraps.
- It combines several models, and neither one of them nor a collection of them is the subject.
- It wraps a type from a library this repository does not own.
- It is a framework entry point or a part of its flow, such as a hook's handler, an `exec.mts` run
  or a sibling's `main`, which reads its input, calls models and reports.

The test is to name the owner. Where every candidate needs "and one other thing" to describe the
behavior, the behavior is free.

## Model Conventions

The model layer in `tooling/monorepo/src/model/` sets these conventions, and a class anywhere under
`tooling/` follows them:

- **Base classes**: `Model<Raw>` is the abstract root, which holds its raw data lazily and
  serializes as it. `JsonFileModel<Raw>` is a model over one JSON file, whose subclass supplies a
  static `schema` and an `absent` value.
- **Caching**: a derived fact is a `readonly #name = new Lazy(...)` field read through a public
  getter. `Lazy<T>` computes once on first read and caches no throw. A `private cachedX` field is
  not the form, and converts to `Lazy` in a change that edits it.
- **Named constructors**: the constructor is private and only assigns. `of(data)` builds from data
  in hand, `at(path)` builds over a location and reads lazily, `read(path)` reads at once and
  returns a `Result`, and `containing(path)` finds the instance that encloses a path.
- **Dependencies**: the root, the working directory and a command runner arrive through the named
  constructor, and never also as a method argument. Only an `exec.mts` resolves the root.
- **Git and GitHub through the clients**: every `git` command is a method of `GitClient` and every
  `gh` call a method of `GitHubClient`, both in `tooling/github/src/client/`. A model that needs git
  takes the client through its named constructor and asks it, and never runs the `git` or `gh`
  runner of `@tooling/github/git` itself, so one class owns each command's arguments, its output
  parsing and its failure. A command the client lacks is added to the client, never run beside it.
- **Contracts**: a consumer types a parameter as the `I`-prefixed interface the model's `types.mts`
  declares (`IRepository`, `ILibraryRule`), sized to what consumers use. Outside the model layer, a
  contract is declared only where module-depth's seam test admits one.
- **Private engines**: a large model grows by composing a private collaborator it builds lazily and
  delegates to, as `LibraryRule` holds a `CardEngine`. Callers still ask the model, so its interface
  does not change.
- **Results**: an expected failure returns `Result<T, E>` from `@tooling/lib/errors`, either a
  `{ data }` or an `{ error }` that the caller narrows before reading. A throw is for a broken
  invariant.
- **Errors**: an error class extends a `ToolingError` family, never bare `Error`, and sits with its
  config interface in its module's `errors.mts`, never in the file of the class that raises it.
- **A module's member files**: the types of a folder's files sit in one `types.mts` and their fixed
  values, closed sets included, in one `constants.mts`, a value that one file reads included, each
  serving every file beside it, and a class file holds its class alone. A folder exists only where
  more than one non-supplementary file relates, per
  `.rule-library/code-quality/code-organization/modularization.md`, and a folder holding one such
  file is flattened into it.
- **Inheritance**: a subclass exists only where it stands in for its base everywhere the base is
  accepted. Reusing part of a class's code is composition.
- **Immutability**: a model's state is fixed at construction, so a cached property never goes stale,
  and a change returns a new instance.

## Smells and Their Fixes

Each row names a shape to catch while writing or reviewing tooling code, and the fix for it:

| Smell                                                                         | Fix                                                                   |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A function whose first parameter is a model, reading only that model          | A method or property on the model                                     |
| A model class in `@tooling/agents`, `@tooling/docs` or `@tooling/github`      | The model in `tooling/monorepo/src/model/`, its git as an interface   |
| A group of functions over one root or working-directory string                | A class built over that location, holding them as members             |
| Functions over a corpus of models, each caller rebuilding the models          | A collection model that loads them once and owns every operation      |
| Functions over a resource's path beside a class that already wraps it         | Methods on that class                                                 |
| A model method that only forwards to a composed part                          | Expose the part as a property, or move the behavior; never forward    |
| A model whose getters cluster on unrelated parts of its data                  | A private engine or a smaller model per cluster, behind one interface |
| The same lookup implemented in two workspaces                                 | One owner, and the other delegates to it                              |
| A hook or script building a path, a table or a decision a model could answer  | The model's method, added where it is missing                         |
| A `main.mts` or `command.mts` exporting functions that read the repository    | Methods on the model, and the sibling keeps the flow alone            |
| A validator's scan, comparison or finding-formatting function outside a model | A member of the model the `Repository` reaches                        |
| A `Repository` entry for a model that reads nothing from the repository       | Remove the entry, and build the model with its named constructor      |
| A finding kind, a ceiling or a verdict type declared in `tooling/lib`         | The model's `types.mts`, or config in `tooling/monorepo/src/config/`  |
| A `tooling/lib` reader named for a rule, a check or another workspace's term  | The reader returns the format's structure, and the model judges it    |
| A new entry point written to match a sibling that breaks a row above          | The rule's shape, with the sibling reported as migration debt         |
| A rendering helper over one model's data                                      | A getter on that model                                                |
| The root, the cwd or the clock resolved at module load or as a default        | A required constructor argument, resolved only in the `exec.mts`      |
| Two caching styles in one class                                               | `Lazy` throughout                                                     |
| A class with no instance state and only static members                        | Functions in a module, or the model the first parameter names         |
| An error class extending bare `Error`, or declared twice                      | One declaration in its `ToolingError` family                          |

## Behavior on the Model and on the Collection

Both examples below run in a script over one invented model and its collection model:

```typescript
// tooling/<workspace>/src/model/orders/orders.mts, invented and declared here for the example.
export class Order {
  public get isOverdue(): boolean {
    /* ... */
  }
}

export class Orders {
  private constructor(private readonly members: readonly Order[]) {}

  public static of(members: readonly Order[]): Orders {
    return new Orders(members);
  }

  public get overdue(): readonly Order[] {
    /* ... */
  }
}
```

```typescript
// Correct: the order answers for itself, and the collection answers for the many.
const overdue = orders.overdue;
const isLate = order.isOverdue;

// Disallowed: the script declares functions that take the array and the model and read nothing
// else, so the next consumer copies them.
const overdueOf = (members: readonly Order[]): readonly Order[] => {
  /* ... */
};
const isOrderOverdue = (order: Order): boolean => {
  /* ... */
};

const overdue = overdueOf(members);
const isLate = isOrderOverdue(order);
```

## Meeting a Free Function Over a Model

Existing code converts only where a change already edits it, per the section on converting code a
change edits in `.rule-library/workflow/change-scope.md`, so the session's response depends on what
the change touches:

- **The change edits the function**: convert it to the owner's method or property in the same
  change, repointing every caller with it.
- **The change only calls it, or passes it by**: leave it, and put it to the developer as an
  adjacent finding that names the function, its owner and the smell row it matches.
- **The owner does not exist yet**: the model and the callers it repoints are a change of their own,
  so the session reports it rather than starting it inside unrelated work.
- **The change adds an entry point beside ones that hold logic**: the new entry follows this file,
  and its logic goes on a model. A sibling that breaks the rule is migration debt and never the
  template, however many siblings share its shape.
