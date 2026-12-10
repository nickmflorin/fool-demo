/**
 * Returns the unit test and hook budgets for an environment, in milliseconds.
 *
 * Both budgets are larger when the environment's `CI` is `true`, because hosted CI runners are
 * several times slower than a developer machine and the same budget fails cases there that pass
 * locally.
 */
export const unitTimeoutsFor = (
  environment: Readonly<Record<string, string | undefined>>,
): { readonly hookMs: number; readonly testMs: number } =>
  environment['CI'] === 'true'
    ? { hookMs: 15_000, testMs: 6_000 }
    : { hookMs: 5_000, testMs: 2_000 };

/**
 * Defines how long a unit test may run before it fails, in milliseconds.
 *
 * A unit test's work is in-process and finishes in milliseconds, so one crossing the budget is
 * spawning a tool or doing I/O, and it should fail loudly even where it passes alone. The budget is
 * declared once so that every tooling suite names it and a tighter one lands in one place.
 *
 * @see {@link unitTimeoutsFor}
 */
export const UnitTestTimeoutMs = unitTimeoutsFor(process.env).testMs;

/**
 * Defines how long a unit suite's setup or teardown hook may run before it fails, in milliseconds.
 *
 * Setup and teardown are allowed more room than a test body. The budget is declared once so that
 * every tooling suite names it.
 *
 * @see {@link unitTimeoutsFor}
 */
export const UnitHookTimeoutMs = unitTimeoutsFor(process.env).hookMs;
