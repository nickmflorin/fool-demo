# Coverage Check Modules

This page describes the three modules the coverage check reads, what each one decides, and which
script consumes them.

## What the Modules Hold

The package holds the knowledge of what a Vitest run, an istanbul report and a changed file mean to
a test suite, because that is the testing domain's and no one tool's. Three modules carry it, and
the local-verifying skill's `coverage-delta` script in `@tooling/agents` is the one consumer that
reads all of them, to run only the specs a change reaches and to report which of the changed lines
they leave uncovered:

1. **Coverage Report**: reads an istanbul `coverage-final.json` and names what it leaves uncovered
2. **Suite File Roles**: says what a changed file is to a suite
3. **Runner Arguments**: builds the arguments of each kind of Vitest run the delta starts

The package takes `zod` as a runtime dependency for the first of them, and the other two import no
package.

## Coverage Report

`istanbul/coverage-report.mts` holds the zod schema a `coverage-final.json` is parsed through, so a
report is validated where it is read rather than trusted as a cast. From a parsed file entry it
derives the gaps: the uncovered statements, branches and functions, each by the line it starts on,
leaving out what an ignore hint excluded, so a hint written for the instrumenter holds in this
report as well. The reader that parses a report through the schema sits in the coverage-delta
script, because it reads the file through `@tooling/lib`, which this package may not import.

## Suite File Roles

`suite-files/roles.mts` classifies a changed path by what it is to the suites that run over it:
suite input (a manifest, a tsconfig, a runner config other than `vitest.integration.config.*`, a
setup file or any `.cjs` file), snapshot, spec, test support, source or other. The classification
decides what a change needs, since a changed spec runs itself and a changed suite input can
invalidate every spec, so it is the one place that says which is which. A snapshot also resolves to
the spec that writes it, so a changed snapshot runs its spec.

The module also tells a JavaScript or TypeScript file from any other, through `isSourceFile`, and an
integration spec by its `.integration.test` suffix, through `isIntegrationSpec`. The first separates
a code test helper from a data fixture. The second keeps an integration spec from being the one spec
the delta runs where no spec reaches the changed files.

## Runner Arguments

`vitest/related-args.mts` builds the arguments of the Vitest runs the coverage delta starts. Each
kind of run has its own builder:

- **`runnerArgs`**: a `vitest related` run over some changed paths, with coverage where a reports
  directory is given
- **`specFilesRunnerArgs`**: a `vitest run` over named spec files, with no coverage
- **`suiteRunnerArgs`**: a `vitest run` over the named spec files, or the whole suite where none is
  named, with coverage where a reports directory is given

The coverage flags are the same for both measuring builders, and the module documents why a failing
run reports coverage too. It also exports `vitestRelatablePathsOf`, which drops the suite inputs
from the paths a related run receives, because Vitest reruns every spec for a related manifest or
runner config.
