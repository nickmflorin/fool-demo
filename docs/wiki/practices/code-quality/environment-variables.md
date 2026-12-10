<!-- Rule-sync: 2c7177dcfdca -->

# Environment Variables

<!-- illustrative-names: @larder/environment @larder/lib -->

Production code reads an environment variable through the environment `createEnvironment` returns,
never through `process.env`, and `process.env` itself is read once per app and never in a package.

## Content

`process.env` is a bag of strings that nothing validated. Each module that reads it decides for
itself how `" 10\n"`, `""` or `"TRUE"` should read, types the result as whatever it assumed, and
fails at the first line that uses the value, which can be a request or a command partway through,
far from where the variable is named. `@larder/environment` exists to move all of that to one place:
one declaration per variable, a schema for each, and a report naming every invalid variable at once.
The package is only as strong as the reads that go around it, which is what this rule closes.

Production code is every module under an app's or a package's sources root. A test file, meaning a
`*.test.*` or `*.spec.*` file, is outside the rule, because it initializes the environment from a
literal record and may set `process.env` to exercise the one module that reads it. A tooling package
is outside it too: its switches are read by the developer's shell rather than declared by a
deployment.

<!-- transitional: environment-adoption
     refresh: a workspace adopts @larder/environment, or a module outside one adds a process.env read
     expires: no workspace outside tooling reads process.env in more than one production module
     then: delete this region; the sections below then describe every workspace -->

> **Transitional.** Most workspaces predate `@larder/environment` and still read `process.env`
> across many modules, and each is moving to a declaration of its own.

A workspace may adopt the package incrementally. It declares its environment beside the access path
it already has, and each variable leaves that path in the same change that adds it to the
declaration, so no variable is ever declared in both. Once a workspace has a declaration, a variable
it adds goes on the declaration. In a workspace with none yet, a new read goes through the access
path the workspace already has rather than a fresh `process.env` read in a module of its own,
because every scattered raw read is one more the migration has to find. The reads still on the old
path are migration debt, never precedent for a workspace that has adopted the package.

<!-- /transitional -->

### What Belongs Here

This page sets where a workspace reads its environment, what each variable declares, and when a
command checks the variables it uses.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                      | It goes here instead                           |
| --------------------------------------------- | ---------------------------------------------- |
| What never gets committed, and `.env.example` | [Secrets](../workflow/secrets.md)              |
| Narrowing an untrusted value without a schema | [Type Coercion](./typescript/type-coercion.md) |

## One Module Reads `process.env`, and It Is an App's

The entry point is the one module that reads `process.env`, apart from the exception below. It
passes it to `env.initialize(process.env)` before the app does any work. The declaration module
declares the app's variables inline, as `export const env = createEnvironment({...})`, and exports
`env` uninitialized, reading nothing. Every other module imports `env`, or is handed the values it
needs as arguments. A module that wants a variable therefore writes `env.port`, with nothing to
construct and nothing to pass, and the app still holds exactly one read of the process environment
for every variable it declares, in the module that starts it.

The read sits in the entry point rather than in the declaration because the entry point is the only
module that knows when the process environment is complete. A local `.env` file is loaded by the
framework, or by the entry point itself, at a moment of its own; a declaration that read
`process.env` when it was first imported would hold whatever was there at that moment, which depends
on which module happened to import it first. Initialized from the entry point, the environment holds
what the process holds once it has started, and a read before then is a defect the package reports:
it throws an `EnvironmentNotInitializedError` naming the path read, so no module reads `env` at
module scope.

One exception admits a second read: a variable whose name is built at runtime from configuration,
such as `OIDC_CLIENT_ID_<REALM>` built from the configured realm list. A declaration names every
variable statically, so no declaration can name it, and the single read has nowhere else to go. The
read is gathered in one small function in the workspace that needs it, so the exception stays one
place to find rather than a pattern a module may repeat. That function carries a single tight
`eslint-disable-next-line larder/no-process-env` directive whose `--` reason states that the names
are built at runtime from configuration, so no declaration can name them. The names the function
builds from, the realm list in the example, are themselves declared and read through the
environment, and every other variable still goes through the declaration.

```typescript
// Correct: the one small reader of names built at runtime, the realm list declared and passed in.
export const readRealmVariable = (prefix: string, realm: string): string | undefined =>
  /* eslint-disable-next-line larder/no-process-env -- the names are built at runtime from the
     configured realms, so no declaration can name them. */
  process.env[`${prefix}_${realm.toUpperCase()}`];

// Disallowed: the same kind of read for a variable a declaration can name statically.
export const readBucket = (): string | undefined =>
  /* eslint-disable-next-line larder/no-process-env -- convenient here. */
  process.env.ARTICLES_BUCKET;
```

A reusable or UI package never reads `process.env`. A package runs inside an app it cannot see, so a
variable it read for itself would be one the app never declared: missing from the app's
`.env.example`, unchecked by its `validate`, and named in no report when it is wrong. What a package
needs from the environment it takes as input, and the consuming app supplies the value from its own
declaration. The build mode, `process.env.NODE_ENV`, is the one exception, for the reason
_`larder/no-process-env` Holds the Single Read in Every Workspace_ gives.

```typescript
// Correct, in a package: the consumer supplies the bucket its own declaration parsed.
export const createArticleStore = ({ bucket }: { readonly bucket: string }) =>
  new Storage().bucket(bucket);

// Disallowed, in a package: it reads its consumer's environment on the consumer's behalf.
export const createArticleStore = () => new Storage().bucket(process.env.ARTICLES_BUCKET ?? '');
```

```typescript
// Correct, in the declaration module: each variable under its schema, and nothing read.
import { createEnvironment } from '@larder/environment';
import { nonEmptyString, positiveIntegerString } from '@larder/lib/schemas';

export const env = createEnvironment({
  bucket: { schema: nonEmptyString(), source: 'EVAL_BUCKET' },
  timeoutMs: { schema: positiveIntegerString().default(60_000), source: 'EVAL_TIMEOUT_MS' },
});

// Disallowed, in the declaration module: a factory around the call, which every reader and spec
// then has to know about.
export const createApiEnvironment = () =>
  createEnvironment({ bucket: { schema: nonEmptyString(), source: 'EVAL_BUCKET' } });
export const env = createApiEnvironment();

// Correct, in the entry point: the one read of the process environment, before any work.
/* eslint-disable-next-line larder/no-process-env -- the one read of the process environment,
   which the app's environment parses for every other module. */
env.initialize(process.env);

// Correct, anywhere else: the instance imported, and the value handed on as an argument.
import { env } from './environment';

export const createStorage = ({ bucket }: { readonly bucket: string }) =>
  new Storage().bucket(bucket);

const storage = createStorage({ bucket: env.bucket });

// Correct, in a spec: the declared environment, reset and initialized from a literal.
import { resetEnvironment } from '@larder/environment/testing';

beforeEach(() => {
  resetEnvironment(env);
});

env.initialize({ EVAL_BUCKET: 'media' });

// Disallowed: a second read of the variable, outside the entry point and under no schema.
export const createStorage = () => new Storage().bucket(process.env.EVAL_BUCKET ?? '');
```

The declaration is one module-scope call, with no factory around it. There is one environment per
app, so a function that builds environments would build exactly one in production, and its only
other caller would be a spec, which would then test an environment no module reads. Declared inline,
the module that declares the variables is the module every reader imports, and a spec exercises that
same instance. Where a module needs the environment's type (a context that carries it, a key list
checked against it), the declaration exports `typeof env` under a name rather than a factory's
return type.

A spec resets `env` with `resetEnvironment`, from `@larder/environment/testing`, and initializes it
with a literal record. An environment refuses a second `initialize`, which is right for a server
that initializes once and wrong for a spec run that needs the values each test set up; the reset
forgets the values and every recorded parse, so the next `initialize` starts clean. The workspace's
test setup resets and initializes from the process environment before every test, and a spec that
sets a variable of its own initializes again after setting it. Production code never imports the
testing subpath: an environment a deployment initialized is never reset, and a reset outside a spec
would discard values the entry point already validated.

## The Declaration Module Is `environment`, at the Root of the Sources Root

Every variable a workspace declares lives in a single module named `environment` at the root of the
workspace's sources root: `src/environment.ts`, or `app/environment.server.ts` in a React Router
frontend. A declaration that would pass the 500-line ceiling becomes a folder, `src/environment/`,
whose `environment.ts` holds the declaration, whose other files each hold one `group` it nests, and
whose `index.ts` re-exports `env` alone. No other module declares a variable. The module reads
nothing: it exports `env` uninitialized, and the entry point initializes it.

The name and the place are fixed rather than chosen per workspace because the module is the one a
reader opens to answer "what does this workspace read from its environment, and under what schema",
and that question is asked across workspaces as often as within one. A fixed path answers it without
a search, in every workspace alike, and a second module declaring variables would split the answer
across two files that nothing holds together. The folder form keeps that answer in one place: its
index is still the one module every reader imports, and its group files are the parts of one
declaration that a single file could not hold under the ceiling. The frontend's `.server` suffix is
not a variation on the name: the module parses the server's secrets, and the framework's build guard
on a `.server` module is what keeps it out of the browser bundle, per
[React Router Frontends](../monorepo/structure/apps/frontend/react-router.md).

```text
Correct: one module, at the root, holds every declaration.
  clis/larder/src/environment.mts
  services/api/src/environment/
  apps/kitchen/app/environment.server.ts

Disallowed: the declaration in a concern folder, and a second module beside it reading process.env.
  apps/kitchen/app/server/env/env.server.ts
  apps/kitchen/app/server/env/process-environment.server.ts
```

The instance the module exports is named `env`, in every workspace, whatever the module is called.
The name is fixed for the same reason the path is: a read of a variable then looks the same in every
workspace, so `env.port` in one and `environment.port` in the next is never a question a reader has
to settle, and a search for the reads of a variable finds them all.

```typescript
// Correct: the instance is `env`, so every reader writes `env.port`.
export const env = createEnvironment({ port: { schema: portString(), source: 'PORT' } });

// Disallowed: the instance takes the module's name, so readers write `environment.port` here and
// `env.port` in the next workspace.
export const environment = createEnvironment({ port: { schema: portString(), source: 'PORT' } });
```

## Every Variable Declares a Schema

The package requires a schema on every variable, so the type holds this rule rather than review. A
schema-less variable would be the unvalidated read this rule removes, moved one file over. A
variable genuinely read as it arrives still declares one, `z.string().optional()`, which says in the
declaration that nothing about its form is checked instead of leaving that to a missing member.

The builders in `@larder/lib/schemas` read the forms that recur (a boolean, a bounded integer, a
URL, a list, a secret), so a variable's schema is a builder call. Each builder trims the value, so a
secret mounted from a file with a trailing newline reads as the secret, and refuses anything that is
not exactly the declared form.

```typescript
import { createEnvironment } from '@larder/environment';
import { positiveIntegerString } from '@larder/lib/schemas';

// Correct: " 10\n" reads as 10, and "ten", "1e3" and "" are issues reported by the source name.
export const env = createEnvironment({
  timeoutMs: { schema: positiveIntegerString(), source: 'EVAL_TIMEOUT_MS' },
});

// Disallowed: the value is parsed by hand, so "ten" is NaN, "" is 0, and neither is reported.
export const env = {
  timeoutMs: Number(process.env['EVAL_TIMEOUT_MS']),
};
```

A format only one workspace reads is a `patternString` in that workspace's declaration. A default
belongs to the declaration too, as `.default(...)` on the builder's result, so it is visible where
the variable is named rather than at whichever reader happened to supply it.

## A Default Follows What the Variable Holds

A default is right when a wrong value is harmless and visible, and wrong when it points at something
real. A default that names a real server or credential turns a missing variable into a working
connection to the wrong machine: a developer whose `.env` file was missing connected to a second
local Postgres on the same port, and nothing reported that the file was absent. A variable that
switches a feature off when it is unset has the opposite problem, since the feature disappears
without a trace. Four kinds of variable follow from this:

1. **Tuning value**: keeps its `.default(...)` in the declaration
2. **Address or identity**: declares no default and is required unless the variables that replace it
   are set
3. **Feature switch**: declares no default and names the feature that is off while it is unset
4. **Connection setting read by some paths**: a lazy group validated before the work that reads it

### A Tuning Value Keeps Its Default

A timeout, a pool size, an expiry, or a switch whose wrong value is harmless and visible keeps its
`.default(...)` in the declaration, as _Every Variable Declares a Schema_ asks. A wrong value there
costs a slow request or a smaller pool, which shows up in behavior, and the default spares every
deployment from setting a value nobody has an opinion about.

### An Address or Identity Declares No Default

A database host, port, user, password or name, and anything else whose default points at a real
server or credential, declares no default. Its schema is optional, and it declares `requiredUnless`,
a list of the source names that replace it: for the database, a connection string or a Cloud SQL
instance name. The variable is required unless at least one of those has a value, and a blank value
counts as unset, so a machine that has none of them fails at boot with one report instead of
silently using a default that points at the wrong server.

The requirement is enforced on every read, so `initialize`, a property read, `get` and `validate`
agree about it. An unmet one is an `EnvironmentVariableError` with the code `RequiredUnless`. The
schema stays optional so that the requirement alone decides whether the variable may be absent, and
a source that no variable in the environment declares throws an `EnvironmentConfigurationError` when
the environment is created, so a misspelled replacement fails at once rather than never matching.

### A Feature Switch Declares What It Disables

A variable that switches a feature off when unset, such as an optional secret or integration,
declares no default, because a default would leave the feature on with a value nobody chose. It
declares `disables`, a short noun phrase naming the feature that is off while the variable is unset.
`disables` on a variable whose schema has a `.default(...)` throws an
`EnvironmentConfigurationError` when the environment is created, because a variable with a default
is never unset.

The entry point logs the result once, through its own logger, right after `initialize` and before it
does any work: `describeDisabledFeatures(env.disabledFeatures())` returns the lines of one block,
empty when nothing is off. A single report at boot replaces a warning from each module that checks
for itself, which only runs once that module's work has begun, so on a server it runs after the
database connected, if at all.

### Connection Settings Only Some Paths Read Are a Lazy Group

Connection settings that only some paths read are declared as a lazy `group`. The boot path
validates them with `validate({ keys: [...] })`, and so does the function every connection goes
through before it reads them. A spec that initializes a literal record then needs none of them,
because nothing in the spec reaches a connection, while a process that does connect still fails
before the first read.

```typescript
// Correct: the tuning value defaults, the address is required unless its replacements are set, and
// the optional integration names the feature that is off without it.
export const env = createEnvironment({
  poolSize: { schema: positiveIntegerString().default(10), source: 'DB_POOL_SIZE' },
  dbHost: {
    schema: nonEmptyString().optional(),
    source: 'DB_HOST',
    requiredUnless: ['DATABASE_URL', 'CLOUD_SQL_INSTANCE'],
  },
  mailKey: {
    schema: nonEmptyString().optional(),
    source: 'MAIL_API_KEY',
    disables: 'email delivery',
  },
});

// Disallowed: the default points at a real server, so a machine missing the variable connects to it.
export const env = createEnvironment({
  dbHost: { schema: nonEmptyString().default('localhost'), source: 'DB_HOST' },
});
```

## A Variable Is Read as a Property

A variable is read as the property its key names, `env.bucket`, typed as its schema's output. That
is the ordinary read, and the other two forms exist for the cases it cannot serve: `get` for a key
held in a variable, and `get(key, { strict: false })` for a caller that handles the failure itself
rather than letting it throw.

```typescript
// Correct: the property, parsed and typed.
const storage = createStorage({ bucket: env.bucket });

// Disallowed: a lookup by a literal key the property already names.
const storage = createStorage({ bucket: env.get('bucket') });
```

Each variable is parsed once. The environment copies every declaration when it is created and every
value when it is initialized, so neither a variable's value nor its schema can change afterwards,
and a second parse could only repeat the first answer. A variable validated at initialization keeps
that result, and a lazy variable, one that initialization leaves unchecked, is parsed on its first
read or `validate`. The read is where an invalid value surfaces, unless a `validate` before the work
checked it first, which _A Lazy Variable Is Validated Before the Work That Reads It_ asks for. Every
later read, strict or not, returns the recorded outcome: a strict read throws an
`EnvironmentVariableError` naming the source, and a non-strict one returns it.

A parsed value that is an object (a list, or whatever a transform builds) is frozen with everything
it reaches, because every read hands out the same instance, and a reader changing it would change it
for every other reader.

## A Lazy Variable Is Validated Before the Work That Reads It

An environment that is not lazy (the default) validates every variable when it is initialized and
throws there. A server whose entry point initializes it therefore refuses to boot with one report
naming every invalid variable, rather than serving until some request reads the bad one, and any
code reading the environment afterwards reads variables that all parsed. Calling `validate` on it
adds nothing: the values are fixed at initialization, so a second check cannot find a failure the
first one missed. The types say so: where initialization validates every variable, the environment
`createEnvironment` returns carries no `validate` at all.

`validate` exists for lazy variables, which initialization does not check. Laziness is the choice
for a variable only some of the work reads, where its absence must not fail the rest: a CLI whose
`run` command needs a cluster context that `config check` never touches should still let
`config check` run on a machine with no cluster configured. Variables that one piece of the work
reads together are declared as a `group`, and the group is made lazy once rather than each variable
in it. The cost of that choice is that nothing checks the variable until something reads it, so each
command, boot path or request handler calls `validate` with the keys it reads before it does any
work.

Without a `validate` call before the work, the first read of a bad variable throws wherever that
read happens to be, and a second bad variable is found only on the next run. Validating up front
reports every missing or malformed variable by its source name, together, before anything has been
written or sent.

```typescript
// Correct: `timeoutMs` and the `cluster` group are lazy, so the command validates both before it
// begins.
const runEvaluation = async (): Promise<void> => {
  env.validate({ keys: ['timeoutMs', 'cluster'] });
  await uploadDataset(env.bucket);
  await submitJob(env.cluster.context, { timeoutMs: env.timeoutMs });
};

// Disallowed: the lazy group is first read after the upload, so a missing cluster context throws
// once the dataset is already written, and a malformed timeout waits for the next run.
const runEvaluation = async (): Promise<void> => {
  await uploadDataset(env.bucket);
  await submitJob(env.cluster.context, { timeoutMs: env.timeoutMs });
};
```

A group's key covers every variable in the group. `keys` accepts only the keys of lazy variables and
of groups holding one, so naming a variable initialization already validated, where the call could
find nothing new, fails to compile.

```typescript
// Correct: `timeoutMs` and the `cluster` group are lazy, so initialization left both unchecked.
env.validate({ keys: ['timeoutMs', 'cluster'] });

// Correct: every declared variable, lazy or not and in every group, checked at once.
env.validate();

// Disallowed: `bucket` is validated at initialization, so naming it checks nothing, and the call
// fails to compile with "Type '"bucket"' is not assignable to type '"cluster" | "timeoutMs"'."
env.validate({ keys: ['bucket'] });
```

`validate` answers whether the variables parse, never what they hold. When strict, it returns
nothing and throws one `EnvironmentError` carrying every failure; with `{ strict: false }` it
returns `{}` on success or `{ error }` on failure, so a caller can render the report and choose its
own exit. The values are read afterwards through the environment's properties or `get`, which return
the outcome `validate` recorded rather than parsing again.

## `larder/no-process-env` Holds the Single Read in Every Workspace

The one part of this page a tool can check is _One Module Reads `process.env`, and It Is an App's_,
and `larder/no-process-env` checks it. It reports every read of `process.env` (a member access, a
computed access, a read through `globalThis`, a destructure of `env` from `process`, and `env`
imported by name from `process` or `node:process`) and takes no options, like every rule the
repository writes under an id of its own.

It admits one read, `process.env.NODE_ENV` as a member access. Every bundler the repository builds
with replaces that expression with a literal, and libraries key their development-only behavior on
it, so it names the build's mode rather than anything a deployment configures. Routing it through a
declaration would also defeat the substitution: a bundler folds the literal expression, never a
property read off an environment object, so a production bundle would keep the code the comparison
exists to drop.

```typescript
// Correct: the build mode, which the bundler folds to a constant.
const isProduction = process.env.NODE_ENV === 'production';

// Disallowed: a deployment's configuration, read around its declaration.
const bucket = process.env.EVAL_BUCKET;
```

The shared base assigns it at `error`, so a workspace created today enforces it from its first
commit rather than from whenever someone remembers to turn it on. The base leaves out only the files
outside the rule: specs and the helpers under a `tests/` directory, a `*.config.*` file at a
workspace's root, and a command under a workspace's root `scripts/`, each of which runs from a
developer's shell or a test rather than from a deployment. Three things adjust it in a workspace's
own config:

1. **An adopting workspace** disables it at the one read in its entry point, and at the one small
   function that reads variables whose names are built at runtime, each with an
   `eslint-disable-next-line` directive and its `--` reason, or an `eslint-disable` and
   `eslint-enable` pair held tight around the access where it spans several lines. It never turns
   the rule off for a file in its config.
2. **A workspace that still reads its environment directly** grandfathers it through
   `withGrandfatheredRules` until its migration. Its reads then report at `warn`, which keeps the
   debt counted by the linter rather than invisible, and a new read is still a defect.
3. **A tooling package** turns it off across `src/`, since the rule never reached tooling.

The first item is an inline directive rather than a config entry because the exemption is about one
expression, not about the file. A config-level `off` reaches every read the entry point will ever
hold: a second read added beside the first passes unreported, and `reportUnusedDisableDirectives`
cannot see the entry, so nothing says when it has outlived its reason. The directive sits on the
read it excuses, carries that reason in the diff a reviewer reads, and fails the lint the moment the
read it names is gone.

```typescript
// Correct, in an adopting workspace's entry point: the directive sits on the one read.
/* eslint-disable-next-line larder/no-process-env -- the one read of the process environment, which
   the app's environment parses for every other module. */
env.initialize(process.env);
```

```javascript
// Disallowed, in the same workspace's eslint.config.mjs: the file is exempt from the rule for every
// read it will ever hold, and nothing reports when the exemption outlives its reason.
{
  files: ['src/main.ts'],
  rules: { 'larder/no-process-env': 'off' },
}
```

<!-- transitional: environment-adoption
     refresh: a workspace adopts @larder/environment, or a module outside one adds a process.env
       read
     expires: no workspace outside tooling reads process.env in more than one production module
     then: delete this region; the directive and config examples above state the rule on their
       own -->

> **Transitional.** This describes the adoption of `@larder/environment` in progress.

A migration therefore ends by deleting the grandfather entry, and the rule's own report is the
checklist of reads the migration still has to replace.

<!-- /transitional -->
