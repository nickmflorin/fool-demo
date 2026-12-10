import { availableParallelism } from 'node:os';

const DefaultCeiling = 4;

const OversubscriptionFactor = 2;

/**
 * Defines the Vitest worker pool for the specs that need a realm of their own, and for the suites
 * that do not run on {@link VmTestWorkerPool}.
 */
export const TestWorkerPool = 'threads';

/**
 * Defines the Vitest worker pool that runs each spec file in a fresh VM context.
 *
 * A worker in this pool keeps the modules it loaded natively from `node_modules` across spec files,
 * which measured at half the CPU time of {@link TestWorkerPool} or less on the largest suites.
 */
export const VmTestWorkerPool = 'vmThreads';

/**
 * Defines the memory a {@link VmTestWorkerPool} worker may reach before Vitest recycles it.
 *
 * A VM-pool worker's memory grows across the spec files it runs until it is recycled, and with no
 * limit a four-worker run of the largest suite peaked at about three times the resident memory it
 * reaches under this one. Vitest reads the limit only from a config's root `test` block, never from
 * a project.
 */
export const VmWorkerMemoryLimit = '400MB';

const defaultWorkers = (): number =>
  Math.min(DefaultCeiling, Math.max(1, availableParallelism() - 1));

const requestedWorkers = (variable: string): null | number => {
  const requested = Number.parseInt(process.env[variable] ?? '', 10);
  if (!Number.isFinite(requested) || requested < 1) {
    return null;
  }
  const ceiling = availableParallelism() * OversubscriptionFactor;
  if (requested <= ceiling) {
    return requested;
  }
  process.stderr.write(
    `${variable} is ${String(requested)}, more than twice this machine's ` +
      `${String(availableParallelism())} cores; running ${String(ceiling)} workers.\n`,
  );
  return ceiling;
};

/**
 * Resolves how many workers one test run may start.
 *
 * Vitest defaults to one fewer worker than the machine has logical CPUs, while the root `test`
 * script runs five workspaces at once and agent sessions run suites of their own beside them, so
 * the unmodified defaults oversubscribe the machine several times over. The cap that prevents that
 * is fixed low enough to leave an 18-core laptop running four workers and idling fourteen cores,
 * which `LARDER_TEST_WORKERS` exists to let a developer trade back.
 *
 * The override is honoured past the machine's own core count, because a suite that spends its time
 * waiting on the filesystem or a socket finishes sooner with more workers than cores. It stops at
 * twice that count: beyond there the request is an order of magnitude out rather than deliberate,
 * such as a `120` typed for `12`, and starting it starves the machine it was meant to use. Crossing
 * the ceiling says so on stderr, since a request that is quietly reduced looks like one that had no
 * effect.
 *
 * @see {@link maxGitTestWorkers} for the count a suite that spawns git processes takes.
 */
export const maxTestWorkers = (): number =>
  requestedWorkers('LARDER_TEST_WORKERS') ?? defaultWorkers();

/**
 * Resolves how many workers one run of a suite that spawns git processes may start, which
 * `LARDER_GIT_TEST_WORKERS` sets apart from every other suite's count.
 *
 * A suite that spawns real git processes times out under load, so a machine needs to lower its
 * count without lowering every other suite's.
 *
 * @see {@link maxTestWorkers} for the count it falls back to and the ceiling a request stops at.
 */
export const maxGitTestWorkers = (): number =>
  requestedWorkers('LARDER_GIT_TEST_WORKERS') ?? maxTestWorkers();
