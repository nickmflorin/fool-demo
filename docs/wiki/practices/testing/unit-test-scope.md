<!-- Rule-sync: 26ed2f1a259f -->

# Unit Test Scope

<!-- illustrative-names: @larder/api-contract -->

<!-- illustrative-paths: packages/e2e -->

This page argues why a unit test exercises its code and that code's code-only dependencies, and
nothing else, as simple input to output: a test that reaches the network or a service, needs a
running database, starts a server, runs a real tool or process, or does heavy work such as a
training run or a model fit is an integration test, and mocking the reach is tried before the test
moves.

## Content

A unit suite is the one every change runs, locally and on every pull request, so what it reaches
decides how fast and how trustworthy that run is. This page states where a unit test stops, which
suites the line does not reach, and what enforces it.

### What Belongs Here

This page sets what a unit test may reach, how much work it may do and what it may print, the order
of treatments for one that goes further, how git is faked, where an integration suite runs in CI,
and the guards that enforce the network, process and console halves.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which script runs which tier, and which config holds an integration suite**:
  [Workspace Script Requirements](../monorepo/structure/scripts.md)
- **The safety bar a mock is built to**:
  [Safety Standards in Tests](../code-quality/testing/safety-standards.md)

## Why a Unit Test Stops at Its Code

A test that reaches past its code takes on three costs the code under test does not have:

- **It is slow.** A spawned process, a compiler program or a server start costs far more than the
  logic the case asserts, and every case that reaches pays it again.
- **It depends on the machine.** The result turns on what is installed, what is signed in and what
  the network answers, so two machines running the same inputs disagree.
- **It fails at random on a loaded runner.** A spawned child given a timeout equal to its test's
  budget fails whenever a busy runner delays it, and the failure lands on whichever pull request
  happens to be running, whatever that pull request changed.

The line therefore falls at the code itself, and not at the process boundary: an in-process server
on `127.0.0.1`, or ESLint's `ESLint` class loaded as a library, stays inside the process and still
carries all three costs.

### Why a Running Database Falls Outside a Unit Test

A database is the clearest case of the three costs. A test that needs one running, or connects to a
live one, depends on the machine for the database's presence and version, takes the start-up or
connection time on every run, and fails when a loaded runner cannot start the container in time.

The unit form is a fake of the store's interface, so the test asserts what the code asks of the
store and never what a particular store does with it; what a real store does is the subject of an
integration test. A file-backed embedded database the test creates in a temporary directory runs
inside the process, so it is a file and not a running database.

### Why Heavy In-Process Work Falls Outside a Unit Test

A unit test is simple input to output: it hands the code an input and asserts on what comes back.
Work that exists only to exercise the code, such as a real training loop, a model fit or load, a
real render or another heavy computation, touches no network and spawns nothing, and still carries
two of the three costs. It is slow on every run, and on a loaded runner it slows further until it
fails at random. A long fixture build, or a real sleep or poll the case waits out, costs the same
way.

The unit form fakes the heavy call at its seam, so the test asserts what the code passes to the
training step, the model or the renderer and what it does with the result, or it tests the logic
that prepares the input and reads the result apart from the heavy call. What the heavy computation
itself produces is the subject of an integration test.

The time a test takes is how the problem shows. A unit test that needs more than a couple of
seconds, or measurable setup, on a hosted runner is doing work past its code, so the time is a
signal to move the work behind a seam, never a cost to accept.

## Why Mocking Comes Before Moving the Test

Moving a case to an integration suite keeps the cost and moves it to a suite that runs less often,
so the logic the case asserted is checked less often too. An injected function or parameter keeps
the logic in the unit suite and leaves only the tool's or the computation's own behavior to the
integration suite, which is the one subject a fake cannot stand in for. A module that takes its
runner as a parameter is tested with a fake, where one that spawns the tool itself makes its unit
test spawn it too:

```typescript
// Correct: the module takes the runner, so the unit test hands it a fake and nothing is spawned.
export const openPullRequests = async (run: CommandRunner): Promise<readonly PullRequest[]> =>
  parsePullRequests(await run('gh', ['pr', 'list', '--json', 'number,title']));

it('parses the listed pull requests', async () => {
  const run = vi.fn<CommandRunner>().mockResolvedValue('[{"number":1,"title":"Add an item"}]');
  const listed = await openPullRequests(run);
  expect(listed).toStrictEqual([{ number: 1, title: 'Add an item' }]);
});

// Disallowed: the module spawns the real `gh`, so the unit test does too, and a longer timeout
// hides the cost.
export const openPullRequests = async (): Promise<readonly PullRequest[]> =>
  parsePullRequests(await execa('gh', ['pr', 'list', '--json', 'number,title']));

it('parses the listed pull requests', async () => {
  const listed = await openPullRequests();
  expect(listed).toHaveLength(1);
}, 30_000);
```

A longer per-test timeout treats nothing. It widens the window a loaded runner has to miss, and the
test stays as slow and as machine-dependent as before.

### Why a Stubbed `fetch` Answers With a Real `Response`

A stub of `fetch` stands in for the network, so the code under test reads its answer as it would
read a server's: through the status, the headers and a body that can be read once. A hand-built
object shaped like a response carries only the members its author thought to add, so the code passes
against the stub and fails against the real thing. `@larder/api-contract/testing` builds a real
`Response` through `jsonResponse`, `gqlResponse` and `answering`, and a spec uses it wherever its
workspace may import the package.

The spec installs the stub with `vi.stubGlobal` or `vi.spyOn`, which Vitest can restore, and never
by assigning `global.fetch`, which nothing restores, so the stub outlives the case that set it.

## Why Git Is Faked at Its Runner

Git is a real process like any other, so a unit test never runs it, against a scratch repository or
anywhere else. Every git call spawns a process, and a suite built on scratch repositories runs
thousands of them, so the process count and the memory they hold fall on every run of the unit
suite, locally and on every pull request.

A unit test fakes git at its runner instead. `FakeGit`, from `@tooling/github/testing/fake-git`,
replaces `@tooling/github/git/runner` through one `vi.mock`, and its `runCommand()` is handed to
`Repository.at(root, { run })`, so the code under test issues the same git commands and reads the
fake's answers. The files a case reads sit in a `withScratchDir` directory or a `withStubCheckout`
checkout, and neither runs git.

A fake cannot stand in for git's own answer: what a pathspec matches, what the ignore rules or the
index say, or what a revision holds. A case asserting one of those is a real-git spec in a
`*.integration.test.mts` file, and only an integration spec imports
`@tooling/github/testing/scratch-repo`. Each git wrapper keeps one real-git integration case for the
same reason, so a fake that drifts from what git returns fails a run rather than drifting unseen.

## Why a Unit Test Prints No Unasserted Error or Warning

A `console.error` or `console.warn` a unit test prints and does not assert is a defect the test
exercised without catching, or noise that buries the next one. Either way the run passes while its
output says something went wrong, so a reader learns to skip the output and skips a real failure
with it. A spec that expects the call replaces the console method or the logger for that case and
asserts the call, so the expectation is part of the test.

Silencing a console method or the logger for a whole suite, or filtering output by its text, hides
every later message along with the one it was meant for, so no config, setup file or spec does
either.

## Which Suites the Rule Leaves Alone

An integration suite exists for the tool's or the service's own behavior, so the rule does not reach
a `*.integration.test.*` file that a workspace's `test:integration` script runs through its
`vitest.integration.config.mts`, or another language's integration suite, such as a Rust test file
behind the crate's `integration` cargo feature. The Playwright suite in `packages/e2e` drives the
running apps by design and sits outside the rule for the same reason.

Local verification runs neither, so a case that needs a running database or service is checked in CI
and not on a developer's machine, which is the other reason a case that does not need one stays in
the unit suite.

### Why an Integration Suite Runs Apart From the Unit Jobs

Integration suites run in CI in a job apart from the jobs that run unit suites, and never as a step
of one of them. A unit job reports a result that every pull request waits on, and an integration
case is slow by nature, since its slowness is often why it left the unit suite. As a step of a unit
job, an integration suite would hold the unit result until it finished. In a job apart, it delays no
unit result, and each unit job reports as soon as its own work is done.

Integration suites may share that job, and the job may wait for the repository checks. A job that
holds one workspace's integration suite spends most of its runner time on setup, which a shared job
spends once. Holding a job that rarely fails behind the repository checks also frees runners for
other jobs, and spends no runner time on it when those checks fail.

## What Enforces the Rule

The rule binds every language the repository tests in, and its enforcement differs by language and
by half:

| Half                        | TypeScript and JavaScript                       | Python | Rust   |
| --------------------------- | ----------------------------------------------- | ------ | ------ |
| Network, sockets, services  | The `NetworkGuardSetupFile` Vitest setup file   | Review | Review |
| Spawned processes           | The setup file                                  | Review | Review |
| Tools loaded as a library   | Review                                          | Review | Review |
| Console errors and warnings | The `@tooling/testing/console-guard` setup file | -      | -      |

### The Network and Process Guard

The setup file, exported from `@tooling/testing/network-guard` and listed in a Vitest config's
`setupFiles`, replaces the global `fetch` and refuses every socket connection, loopback included. It
also refuses a UDP `send` or `connect`, and a DNS lookup of any name but a loopback one, because a
lookup of a real host reaches a resolver even where no connection follows. The refused call fails
the test with an error naming this rule.

The same setup file replaces `spawn`, `spawnSync`, `exec`, `execSync`, `execFile`, `execFileSync`
and `fork` of `node:child_process`, and a call throws `UnitTestProcessError`, naming this rule. A
refusal the code under test catches still fails the test when it ends, so a caller that swallows a
spawn error cannot turn a reach into a pass. A spec that mocks `node:child_process` itself meets its
own mock, so a faked process stays the way to test code that spawns one.

No export or setting lifts the guard for a unit test, because a case that needs a real process is an
integration case by this rule's definition. An integration config does not list the setup file.

### The Console Guard

The console guard, `@tooling/testing/console-guard`, is a `setupFiles` entry that fails the test
which printed an unasserted `console.error` or `console.warn`, whatever the message says, since a
guard that judged the text would be the text filter the rule bars. The kitchen's Vitest config lists
it.

### What Review Holds

A tool loaded as a library, such as ESLint's `ESLint` class, the TypeScript compiler API, or
cspell's or Prettier's API, runs inside the process and spawns nothing, so no guard sees it and
review alone holds it. Python is held by review until a guard is vetted for it.

Rust has no guard either. Its split is a cargo feature: each integration test file opens with
`#![cfg(feature = "integration")]`, so the crate's `integration` feature, which no default turns on,
compiles the file out of a plain `cargo test`, and CI runs those files in an integration job of its
own. The feature keeps the unit run offline only for the files that carry the line. It refuses
nothing in a file that does not, so a unit test that reaches the network or runs a tool is caught by
review alone.
