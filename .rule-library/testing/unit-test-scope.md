---
description:
  'A unit test exercises its code and code-only dependencies alone, as simple input to output; a
  test that reaches the network or a service, needs a running database, starts a server, runs a real
  tool or process, or does heavy work such as a training run or a model fit is an integration test,
  mocking comes first, and integration suites run in CI apart from the unit-suite jobs'
paths:
  - '<spec-file>'
select:
  acts: ['design-document']
  anticipates: ['**/test_*.py', '**/tests/**/*.rs']
enforcement:
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing.scope', 'testing.setup']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/testing/unit-test-scope.md -->

# Unit Test Scope

<!-- illustrative-names: @larder/api-contract -->

<!-- illustrative-paths: packages/e2e -->

A unit test exercises the code under test and its code-only dependencies, and nothing else. It is
simple input to output: it does no expensive setup and waits on nothing. This binds every language
the repository tests in: TypeScript and JavaScript, Python and Rust.

## What Makes a Test an Integration Test

A test that does any of the following is an integration test, never a unit test:

- **It reaches the network, or any external or internal service or API**: a real `fetch` or HTTP
  client call, an SDK client, or a socket.
- **It needs a running database, or connects to a live one**: Postgres, Redis, a queue or any other
  store reached over a connection, whether it is already running or the test starts it. The unit
  form is a fake of the store's interface or an in-memory stand-in, so the test never connects. A
  file-backed embedded database the test creates in a temporary directory runs inside the process
  and is not a running database.
- **It starts a server, a room or a container**: an in-process server on `127.0.0.1` included, and a
  Scanner room.
- **It runs a real tool, spawned or loaded as a library**: a spawned `gh`, `gcloud`, `kubectl`,
  cspell or `node` on a script, and ESLint's `ESLint` class, the TypeScript compiler API, `tsc -b`'s
  builder, or cspell's or Prettier's API called inside the test.
- **It runs any other real process**: a spawned binary or script of any kind, `git` included,
  whether against a scratch repository or anywhere else.
- **It does heavy work to exercise the code, even inside the process**: a real training run or
  training loop, a model fit, a model load, a real render, or any other heavy computation, though it
  touches no network and spawns nothing.
- **It needs expensive setup or a long wait**: a fixture that takes measurable time to build, or a
  real sleep, timer or poll the case waits out.
- **It needs more than a couple of seconds, or measurable setup, on a hosted runner**: that is a
  sign it does one of the above, and never an acceptable cost.

## Mocking Comes First

- **The module under test takes the tool, the client or the heavy call as an injected function or
  parameter**, and the unit test passes a fake.
- **Mocking the call, the request, the process or the library is always the first choice.**
- **Git is faked at its runner**: `FakeGit`, from `@tooling/github/testing/fake-git`, replaces
  `@tooling/github/git/runner` through one `vi.mock`, and its `runCommand()` is handed to
  `Repository.at(root, { run })`. The files a case reads sit in a `withScratchDir` directory or a
  `withStubCheckout` checkout, neither of which runs git.
- **A stubbed `fetch` answers with a real `Response`**, built through `@larder/api-contract/testing`
  (`jsonResponse`, `gqlResponse`, `answering`) where the workspace may import it. The spec installs
  the stub with `vi.stubGlobal` or `vi.spyOn`, never by assigning `global.fetch`.
- **Heavy work is faked at its seam, or the pure logic around it is tested apart from it**: the unit
  test hands the code a fake training step, model or renderer, or calls the logic that prepares the
  input and reads the result without running the heavy call.
- **A case moves to an integration suite only as the last resort**: where the tool's, the service's
  or the heavy computation's own behavior is the subject of the test and neither a mock nor a test
  of the logic apart from it can stand in.
- **A case whose assertion is git's own answer is a real-git spec in a `*.integration.test.mts`
  file**: what a pathspec matches, what the ignore rules or the index say, or what a revision holds.
  Only an integration spec imports `@tooling/github/testing/scratch-repo`.
- **Raising a per-test timeout is never a treatment** for a test that reaches past its code.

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

## Where the Rule Does Not Reach

- **This rule does not reach an integration suite**: a `*.integration.test.*` file run by its
  workspace's `test:integration` script through `vitest.integration.config.mts`, and each other
  language's equivalent, such as a Rust test file behind the crate's `integration` cargo feature or
  a Python integration test directory.
- **This rule does not reach the Playwright suite** in `packages/e2e`.
- **Local verification** never runs an integration suite or the Playwright suite. They run in CI, so
  a case that needs a running database or service is checked there and not on a developer's machine.
- **Integration suites run in CI in a job apart from the jobs that run unit suites**, never as a
  step of one of them, so a slow integration case never holds a unit job.
- **Integration suites may share that job, and the job may wait for the repository checks.**

## Console Errors and Warnings in a Unit Test

- **A unit test prints no `console.error` or `console.warn` it does not assert.**
- **A spec opts a call in by replacing the console method or the logger for the case and asserting
  the call.**
- **No config, setup file or spec silences a console method or the logger for a whole suite, or
  filters output by its text.**

## What Enforces the Rule

- In TypeScript and JavaScript, the shared Vitest setup file `NetworkGuardSetupFile`, exported from
  `@tooling/testing/network-guard` and listed in a Vitest config's `setupFiles`, replaces the global
  `fetch` and refuses the calls below, and a refused call fails the test with an error naming this
  rule:
  - every socket connection, loopback included;
  - a DNS lookup of any name but a loopback one;
  - a UDP `send` or `connect`.
- The same setup file replaces `spawn`, `spawnSync`, `exec`, `execSync`, `execFile`, `execFileSync`
  and `fork` of `node:child_process`. A call throws `UnitTestProcessError`, naming this rule, and a
  refusal the code under test catches still fails the test when it ends. A spec that mocks
  `node:child_process` itself meets its own mock.
- No export or setting lifts the guard for a unit test, and an integration config does not list the
  setup file.
- A tool loaded as a library, such as ESLint's `ESLint` class, the TypeScript compiler API, or
  cspell's or Prettier's API, is held by review alone.
- The console guard, `@tooling/testing/console-guard`, is a `setupFiles` entry that fails the test
  which printed an unasserted `console.error` or `console.warn`, whatever the message says. The
  kitchen's Vitest config lists it.
- Python is held by review until a guard is vetted for it.
- **A Rust integration test file opens with `#![cfg(feature = "integration")]`**, so the crate's
  `integration` cargo feature keeps it out of a default `cargo test`, and CI runs it in a job of its
  own.
- Rust has no guard: nothing refuses a reach from a file without that line, so every half of the
  rule is held by review.
