<!-- Generated from .rule-library/code-quality/environment-variables.md by `yarn rules:build` — edit the library file, never this one. Rule body: 2c7177dcfdca -->

# Environment Variables

Production code reads an environment variable through the environment that `createEnvironment`, from
`@larder/environment`, returns, never through `process.env`.

Production code is every module under an app's or a package's sources root. Two kinds of file are
outside the rule:

## `process.env` Is Read in One Module per App, and in No Package
- **One module per app reads `process.env`, with the one exception below: the entry point, which passes it to `env.initialize(process.env)` before the app does any work.**
- **The declaration module declares the app's variables inline, as `export const env = createEnvironment({...})`, and exports `env` uninitialized, reading nothing.**
- **No create function wraps the call.**
- **Every other module imports `env`, or is handed the values it needs as arguments.**
- **A read of `env` before `initialize` throws an `EnvironmentNotInitializedError`, so a module never reads it at module scope.**
- **A spec resets `env` with `resetEnvironment`, from `@larder/environment/testing`, and initializes it with a literal record: once for every spec in the workspace's test setup, and again where a spec sets a variable of its own.**
- **Production code never imports `@larder/environment/testing`.**
- **One exception admits a second read: a variable whose name is built at runtime from configuration, such as `OIDC_CLIENT_ID_<REALM>` built from the configured realm list.**
- **Its read is gathered in one small function in the workspace that needs it.**
- **The function carries a single tight `eslint-disable-next-line larder/no-process-env` directive, whose `--` reason states that the names are built at runtime from configuration, so no declaration can name them.**
- **The names the function builds from are themselves declared and read through the environment.**
- **Every other variable still goes through the declaration.**
- **A reusable or UI package never reads `process.env`.**
- **What it needs from the environment it takes as input, and the consuming app supplies the value from its own declaration.**

## The Declaration Module Is `environment`, at the Root of the Sources Root
- **Every variable a workspace declares lives in a single module named `environment` at the root of the workspace's sources root: `src/environment.ts`, or `app/environment.server.ts` in a React Router frontend, whose `.server` suffix keeps the module, and every secret it parses, out of the browser bundle.**
- **A declaration that would pass the 500-line ceiling becomes a folder, `src/environment/`, whose `environment.ts` holds the declaration, whose other files each hold one `group` it nests, and whose `index.ts` re-exports `env` alone.**
- **No other module declares a variable.**
- **The module reads nothing: it exports `env` uninitialized, and the entry point initializes it.**
- **The instance the module exports is named `env`, in every workspace, whatever the module is called.**

## Every Variable Declares a Schema
- **Every variable declares a schema.**
- **A variable's schema is a builder from `@larder/lib/schemas` where one fits: a boolean, a bounded integer, a URL, a list, a secret.**
- **A format only one workspace reads is a `patternString` in its declaration.**
- **A default is `.default(...)` on the builder's result, in the declaration, never at one of the variable's readers.**

## A Default Follows What the Variable Holds
- **A tuning value keeps its `.default(...)` in the declaration.**
- **An address or identity declares no default.**
- **Its schema is optional, and it declares `requiredUnless`, naming the variables that replace it.**
- **A blank value counts as unset, and the requirement is enforced on every read.**
- **A variable that switches a feature off when unset declares no default and declares `disables`,** a noun phrase naming the feature that is off.
- **`disables` on a variable whose schema has a `.default(...)` throws an `EnvironmentConfigurationError` when the environment is created.**
- **The entry point logs `describeDisabledFeatures(env.disabledFeatures())` once, through its own logger, right after `initialize` and before it does work.**
- **Connection settings that only some paths read are a lazy group.**

## A Variable Is Read as a Property
- **A variable is read as the property its key names, `env.bucket`, typed as its schema's output.**
- **`get` is for a key held in a variable, and `get(key, { strict: false })` for a caller that handles the failure itself.**
- **A variable is parsed once, at initialization or, where it is lazy, on its first read or `validate`, and every later read returns that outcome.**

## A Lazy Variable Is Validated Before the Work That Reads It
- **`validate` is for lazy variables, which initialization does not check.**
- **A variable, or a `group` of them, is lazy only where some of the work reads it and it must not fail the rest, such as one command's credentials when every other command runs without them.**
- **Each command, boot path or request handler calls `validate` with the keys it reads before it does any work, so a missing or malformed variable is reported by name, all at once, rather than thrown by the first read partway through.**

## `larder/no-process-env` Holds the Single Read in Every Workspace
- **It admits one read, `process.env.NODE_ENV` as a member access, because every bundler the repository builds with replaces it with a literal, so it names the build's mode rather than anything a deployment configures.**
- **An adopting workspace disables it at the one read in its entry point, and at the one small function that reads variables whose names are built at runtime, each with an `eslint-disable-next-line` directive and its `--` reason, or an `eslint-disable` and `eslint-enable` pair held tight around the access where it spans several lines.**
- **It never turns the rule off for a file in its config: a config-level exemption reaches every read the file will ever hold, and no unused-directive report expires it.**
- **A workspace that still reads its environment directly grandfathers it through `withGrandfatheredRules` until its migration.**
- **Its reads then report at `warn`, and a new one is still a defect.**
- **A tooling package turns it off across `src/`, since the rule never reached tooling.**

Full rule: .rule-library/code-quality/environment-variables.md
