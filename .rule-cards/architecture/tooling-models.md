<!-- Generated from .rule-library/architecture/tooling-models.md by `yarn rules:build` — edit the library file, never this one. Rule body: 16ce0733814b -->

# Tooling Models

In every workspace under `tooling/`, all logic over the repository is centralized on models.
`tooling/monorepo/src/model/` holds every model and all logic characteristic of a model, and every
other file holds only the flow of its own process.

- **`@tooling/agents`, `@tooling/docs` and `@tooling/github` define no model**: they run the models in their scripts, hooks and other processes.
- **A model that needs what a process workspace provides still lives in `tooling/monorepo/src/model/`**: it declares the interface of what it needs in its own `types.mts`, such as the git operations it asks for, and takes an implementation through its named constructor, which the process passes in, as `GitClient` implements a model's git interface.

## Logic Characteristic of a Model
- **Logic is characteristic of a model where it reads, derives or decides something about the repository's data or about a rule's tests.**
- **The test is that the answer is the same whichever command, hook or script asks.**
- **Logic is flow where it decides how one process obtains its inputs or reports its output.**
- **The subjects are the repository's things**: a workspace, a manifest, an agent definition, a rule, a skill, a hook, a checkout, a documentation page, and whatever else the tooling reads or acts on.
- **A scan of the files a rule governs, a comparison against a base, a finding, its kind and the line that renders it are each characteristic of a model.**

## A Model's Home and Its Entry on the Repository
- **The model layer is organized modules**: a folder per subject under `tooling/monorepo/src/model/`, a model per class, and a collection model per set of models.
- **A model that owns the subject takes the behavior**, as a method where it takes arguments and a property where it does not.
- **Where no model owns the subject, a model is added** in `tooling/monorepo/src/model/`, rather than a function beside the consumer.
- **A function whose parameter is a model instance is that model's method.**
- **A consumer reaches a model that reads the checkout's own data through the `Repository` model**, which builds that model lazily and exposes it as a property, or as a method where it takes arguments.
- **A subject that reads the checkout's own data, and that the `Repository` does not reach, gains its model and its entry on the `Repository` in the same change.**
- **A model whose inputs all arrive as arguments never gains an entry on the `Repository`.**
- **The types of a model's answers sit in the model's `types.mts`**: a finding kind, a finding type and a verdict type among them.
- **A table of facts is config** in `tooling/monorepo/src/config/`, read by the model that applies it or by the consumer, never declared inside the method or the hook.

## What a File Outside the Model Layer Holds
- **A hook, a script or a validator holds only the flow of its event or command.**
- **Each file outside the model layer holds what its row names, and nothing else:**
- **No such file declares a function that reads the repository, scans files, compares against a base or formats one finding.**
- **Printing a report is flow only in its order, its headings, its counts and its verbosity.**
- **Logic that an existing model cannot express, but a new one could, is a new model.**
- **Logic a second entry point, a hook or a spec of the logic needs is a model's**, never a sibling file's.

## What `@tooling/lib` May Know
- **`@tooling/lib` holds a generic reader or helper**: a reader of structured data from a format (markdown, JSON, frontmatter, a shell command), or a helper a process runs with.
- **A declaration in `@tooling/lib` knows nothing of any other workspace's subject.**
- **A module under `tooling/lib/src/markdown/` returns only the structure of a markdown text**: its headings, sections, paragraphs, sentences, lists, tables and fences.
- **The test is that the declaration's name and doc make sense to a reader who has never seen another tooling workspace.**

## An Existing Sibling Is Migration Debt, Never Precedent
- **A file that breaks this rule is migration debt, however many siblings share its shape**, per the section on converting code a change edits in `docs/wiki/practices/workflow/change-scope.md`.
- **A new entry point, hook or validator follows this rule, never the shape of the entries beside it.**
- **A brief or a plan never tells an author to model a new structure on a sibling.**

Full rule: .rule-library/architecture/tooling-models.md
