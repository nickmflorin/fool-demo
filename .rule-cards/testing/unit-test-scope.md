<!-- Generated from .rule-library/testing/unit-test-scope.md by `yarn rules:build` — edit the library file, never this one. Rule body: 26ed2f1a259f -->

# Unit Test Scope

A unit test exercises the code under test and its code-only dependencies, and nothing else. It is
simple input to output: it does no expensive setup and waits on nothing. This binds every language
the repository tests in: TypeScript and JavaScript, Python and Rust.

## What Makes a Test an Integration Test
- **It reaches the network, or any external or internal service or API**: a real `fetch` or HTTP client call, an SDK client, or a socket.
- **It needs a running database, or connects to a live one**: Postgres, Redis, a queue or any other store reached over a connection, whether it is already running or the test starts it.
- **It starts a server, a room or a container**: an in-process server on `127.0.0.1` included, and a Scanner room.
- **It runs a real tool, spawned or loaded as a library**: a spawned `gh`, `gcloud`, `kubectl`, cspell or `node` on a script, and ESLint's `ESLint` class, the TypeScript compiler API, `tsc -b`'s builder, or cspell's or Prettier's API called inside the test.
- **It runs any other real process**: a spawned binary or script of any kind, `git` included, whether against a scratch repository or anywhere else.
- **It does heavy work to exercise the code, even inside the process**: a real training run or training loop, a model fit, a model load, a real render, or any other heavy computation, though it touches no network and spawns nothing.
- **It needs expensive setup or a long wait**: a fixture that takes measurable time to build, or a real sleep, timer or poll the case waits out.
- **It needs more than a couple of seconds, or measurable setup, on a hosted runner**: that is a sign it does one of the above, and never an acceptable cost.

## Mocking Comes First
- **The module under test takes the tool, the client or the heavy call as an injected function or parameter**, and the unit test passes a fake.
- **Mocking the call, the request, the process or the library is always the first choice.**
- **Git is faked at its runner**: `FakeGit`, from `@tooling/github/testing/fake-git`, replaces `@tooling/github/git/runner` through one `vi.mock`, and its `runCommand()` is handed to `Repository.at(root, { run })`.
- **A stubbed `fetch` answers with a real `Response`**, built through `@larder/api-contract/testing` (`jsonResponse`, `gqlResponse`, `answering`) where the workspace may import it.
- **Heavy work is faked at its seam, or the pure logic around it is tested apart from it**: the unit test hands the code a fake training step, model or renderer, or calls the logic that prepares the input and reads the result without running the heavy call.
- **A case moves to an integration suite only as the last resort**: where the tool's, the service's or the heavy computation's own behavior is the subject of the test and neither a mock nor a test of the logic apart from it can stand in.
- **A case whose assertion is git's own answer is a real-git spec in a `*.integration.test.mts` file**: what a pathspec matches, what the ignore rules or the index say, or what a revision holds.
- **Raising a per-test timeout is never a treatment** for a test that reaches past its code.

## Where the Rule Does Not Reach
- **This rule does not reach an integration suite**: a `*.integration.test.*` file run by its workspace's `test:integration` script through `vitest.integration.config.mts`, and each other language's equivalent, such as a Rust test file behind the crate's `integration` cargo feature or a Python integration test directory.
- **This rule does not reach the Playwright suite** in `packages/e2e`.
- **Local verification** never runs an integration suite or the Playwright suite.
- **Integration suites run in CI in a job apart from the jobs that run unit suites**, never as a step of one of them, so a slow integration case never holds a unit job.
- **Integration suites may share that job, and the job may wait for the repository checks.**

## Console Errors and Warnings in a Unit Test
- **A unit test prints no `console.error` or `console.warn` it does not assert.**
- **A spec opts a call in by replacing the console method or the logger for the case and asserting the call.**
- **No config, setup file or spec silences a console method or the logger for a whole suite, or filters output by its text.**

## What Enforces the Rule
- **A Rust integration test file opens with `#![cfg(feature = "integration")]`**, so the crate's `integration` cargo feature keeps it out of a default `cargo test`, and CI runs it in a job of its own.

Full rule: .rule-library/testing/unit-test-scope.md
