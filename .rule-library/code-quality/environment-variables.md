---
description:
  'Production code reads the environment through the declaration createEnvironment returns:
  process.env is read in one module per app and in no package, and every variable declares a schema'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/no-process-env']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['build.config', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/environment-variables.md -->

# Environment Variables

<!-- illustrative-names: @larder/environment @larder/lib -->

Production code reads an environment variable through the environment that `createEnvironment`, from
`@larder/environment`, returns, never through `process.env`.

Production code is every module under an app's or a package's sources root. Two kinds of file are
outside the rule:

- A spec, which initializes the environment from a literal record and may set `process.env` to
  exercise the module that reads it.
- A tooling package, whose switches are read by the developer's shell rather than declared by a
  deployment.

<!-- transitional: environment-adoption
     refresh: a workspace adopts @larder/environment, or a module outside one adds a process.env read
     expires: no workspace outside tooling reads process.env in more than one production module
     then: delete this region; the sections below then describe every workspace -->

> **Transitional.** Most workspaces predate `@larder/environment` and still read `process.env`
> across many modules, and each is moving to a declaration of its own.

- A workspace may adopt the package incrementally. Its declaration sits beside the access path it
  already has, and each variable leaves that path in the change that adds it to the declaration, so
  no variable is declared in both.
- Once a workspace has a declaration, a variable it adds goes on the declaration.
- In a workspace with none yet, a new read goes through the access path it already has, never a
  fresh `process.env` read in a module of its own.
- The reads still on the old path are migration debt, never precedent for a workspace that has
  adopted the package.

<!-- /transitional -->

## `process.env` Is Read in One Module per App, and in No Package

- **One module per app reads `process.env`, with the one exception below: the entry point, which
  passes it to `env.initialize(process.env)` before the app does any work.**
- **The declaration module declares the app's variables inline, as
  `export const env = createEnvironment({...})`, and exports `env` uninitialized, reading nothing.**
- **No create function wraps the call.** Where a module needs the environment's type, the
  declaration exports `typeof env` under a name.
- **Every other module imports `env`, or is handed the values it needs as arguments.**
- **A read of `env` before `initialize` throws an `EnvironmentNotInitializedError`, so a module
  never reads it at module scope.**
- **A spec resets `env` with `resetEnvironment`, from `@larder/environment/testing`, and initializes
  it with a literal record: once for every spec in the workspace's test setup, and again where a
  spec sets a variable of its own.**
- **Production code never imports `@larder/environment/testing`.**
- **One exception admits a second read: a variable whose name is built at runtime from
  configuration, such as `OIDC_CLIENT_ID_<REALM>` built from the configured realm list.** A
  declaration names every variable statically, so none can name it.
  - **Its read is gathered in one small function in the workspace that needs it.**
  - **The function carries a single tight `eslint-disable-next-line larder/no-process-env`
    directive, whose `--` reason states that the names are built at runtime from configuration, so
    no declaration can name them.**
  - **The names the function builds from are themselves declared and read through the environment.**
  - **Every other variable still goes through the declaration.**
- **A reusable or UI package never reads `process.env`.**
- **What it needs from the environment it takes as input, and the consuming app supplies the value
  from its own declaration.** The one exception is `process.env.NODE_ENV`, per the section on
  `larder/no-process-env` below.

```typescript
// Correct, in a package: the consumer supplies the bucket its own declaration parsed.
export const createArticleStore = ({ bucket }: { readonly bucket: string }) =>
  new Storage().bucket(bucket);

// Disallowed, in a package: it reads its consumer's environment on the consumer's behalf.
export const createArticleStore = () => new Storage().bucket(process.env.ARTICLES_BUCKET ?? '');
```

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

## The Declaration Module Is `environment`, at the Root of the Sources Root

- **Every variable a workspace declares lives in a single module named `environment` at the root of
  the workspace's sources root: `src/environment.ts`, or `app/environment.server.ts` in a React
  Router frontend, whose `.server` suffix keeps the module, and every secret it parses, out of the
  browser bundle.**
- **A declaration that would pass the 500-line ceiling becomes a folder, `src/environment/`, whose
  `environment.ts` holds the declaration, whose other files each hold one `group` it nests, and
  whose `index.ts` re-exports `env` alone.**
- **No other module declares a variable.**
- **The module reads nothing: it exports `env` uninitialized, and the entry point initializes it.**

```text
Correct: one module, at the root, holds every declaration.
  clis/larder/src/environment.mts
  services/api/src/environment/
  apps/kitchen/app/environment.server.ts

Disallowed: the declaration in a concern folder, and a second module beside it reading process.env.
  apps/kitchen/app/server/env/env.server.ts
  apps/kitchen/app/server/env/process-environment.server.ts
```

- **The instance the module exports is named `env`, in every workspace, whatever the module is
  called.**

```typescript
// Correct: the instance is `env`, so every reader writes `env.port`.
export const env = createEnvironment({ port: { schema: portString(), source: 'PORT' } });

// Disallowed: the instance takes the module's name, so readers write `environment.port` here and
// `env.port` in the next workspace.
export const environment = createEnvironment({ port: { schema: portString(), source: 'PORT' } });
```

## Every Variable Declares a Schema

- **Every variable declares a schema.** A variable read as it arrives declares
  `z.string().optional()`.
- **A variable's schema is a builder from `@larder/lib/schemas` where one fits: a boolean, a bounded
  integer, a URL, a list, a secret.**
- **A format only one workspace reads is a `patternString` in its declaration.**
- **A default is `.default(...)` on the builder's result, in the declaration, never at one of the
  variable's readers.**

```typescript
// Correct: " 10\n" reads as 10, and "ten" and "1e3" are issues reported by the source name.
const timeoutMs = { schema: positiveIntegerString(), source: 'EVAL_TIMEOUT_MS' };

// Disallowed: "ten" is NaN, "" is 0, and neither is reported.
const timeoutMs = Number(process.env.EVAL_TIMEOUT_MS ?? '60000');
```

## A Default Follows What the Variable Holds

A default is declared only where a wrong value is harmless and visible, and a default that points at
a real server or credential is never declared.

- **A tuning value keeps its `.default(...)` in the declaration.** A tuning value is a timeout, a
  pool size, an expiry or a switch whose wrong value is harmless and visible.
- **An address or identity declares no default.** It is a database host, port, user, password or
  name, or anything whose default points at a real server or credential.
  - **Its schema is optional, and it declares `requiredUnless`, naming the variables that replace
    it.** For the database those are a connection string or a Cloud SQL instance name.
  - **A blank value counts as unset, and the requirement is enforced on every read.** An unmet one
    is an `EnvironmentVariableError` with the code `RequiredUnless`.
- **A variable that switches a feature off when unset declares no default and declares `disables`,**
  a noun phrase naming the feature that is off. An optional secret or integration is one.
  - **`disables` on a variable whose schema has a `.default(...)` throws an
    `EnvironmentConfigurationError` when the environment is created.**
  - **The entry point logs `describeDisabledFeatures(env.disabledFeatures())` once, through its own
    logger, right after `initialize` and before it does work.**
- **Connection settings that only some paths read are a lazy group.** The boot path, and the
  function every connection goes through before it reads them, call `validate({ keys: [...] })`, so
  a spec that initializes a literal record needs none of them.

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

- **A variable is read as the property its key names, `env.bucket`, typed as its schema's output.**
- **`get` is for a key held in a variable, and `get(key, { strict: false })` for a caller that
  handles the failure itself.**
- **A variable is parsed once, at initialization or, where it is lazy, on its first read or
  `validate`, and every later read returns that outcome.** A failed read throws an
  `EnvironmentVariableError` naming the source.
- The environment copies each declaration when it is created and each value when it is initialized,
  so nothing done to either object afterwards reaches it, and a parsed object is frozen.

```typescript
// Correct: the property, parsed and typed.
const storage = createStorage({ bucket: env.bucket });

// Disallowed: a lookup by a literal key the property already names.
const storage = createStorage({ bucket: env.get('bucket') });
```

## A Lazy Variable Is Validated Before the Work That Reads It

- An environment that is not lazy, the default, validates every variable at initialization and
  throws there, so an entry point fails at boot with one report. It carries no `validate`, and
  calling one on it would add nothing.
- **`validate` is for lazy variables, which initialization does not check.**
- **A variable, or a `group` of them, is lazy only where some of the work reads it and it must not
  fail the rest, such as one command's credentials when every other command runs without them.**
- **Each command, boot path or request handler calls `validate` with the keys it reads before it
  does any work, so a missing or malformed variable is reported by name, all at once, rather than
  thrown by the first read partway through.**
- A group's key covers every variable in the group. `keys` accepts only the keys of lazy variables
  and of groups holding one.
- When strict, `validate` returns nothing and throws one `EnvironmentError` carrying every failure;
  with `{ strict: false }` it returns `{}` on success or `{ error }` on failure. It answers whether
  the variables parse, never what they hold; the values are read afterwards through the properties
  or `get`.

```typescript
// Correct: the command checks the lazy variable and the lazy group it reads before it begins.
env.validate({ keys: ['timeoutMs', 'cluster'] });

// Correct: every declared variable, lazy or not and in every group, checked at once.
env.validate();

// Disallowed: `bucket` is validated at initialization, so naming it checks nothing, and the call
// fails to compile with "Type '"bucket"' is not assignable to type '"cluster" | "timeoutMs"'."
env.validate({ keys: ['bucket'] });
```

## `larder/no-process-env` Holds the Single Read in Every Workspace

The rule reports every read of `process.env` (a member access, a computed access, a read through
`globalThis`, a destructure of `env` from `process`, and `env` imported by name from `process` or
`node:process`) and takes no options.

- **It admits one read, `process.env.NODE_ENV` as a member access, because every bundler the
  repository builds with replaces it with a literal, so it names the build's mode rather than
  anything a deployment configures.**

```typescript
// Correct: the build mode, which the bundler folds to a constant.
const isProduction = process.env.NODE_ENV === 'production';

// Disallowed: a deployment's configuration, read around its declaration.
const bucket = process.env.EVAL_BUCKET;
```

The shared base assigns it at `error` to every file except specs and the helpers under a `tests/`
directory, a `*.config.*` file at a workspace's root, and a command under a workspace's root
`scripts/`. Three things adjust it in a workspace's own config:

1. **An adopting workspace disables it at the one read in its entry point, and at the one small
   function that reads variables whose names are built at runtime, each with an
   `eslint-disable-next-line` directive and its `--` reason, or an `eslint-disable` and
   `eslint-enable` pair held tight around the access where it spans several lines.**
   - **It never turns the rule off for a file in its config: a config-level exemption reaches every
     read the file will ever hold, and no unused-directive report expires it.**
2. **A workspace that still reads its environment directly grandfathers it through
   `withGrandfatheredRules` until its migration.**
   - **Its reads then report at `warn`, and a new one is still a defect.**
3. **A tooling package turns it off across `src/`, since the rule never reached tooling.**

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
