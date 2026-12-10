import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';

import { z } from 'zod';

export type NodeVersion = readonly [major: number, minor: number, patch: number];

const EnginesSchema = z.object({ engines: z.object({ node: z.string() }).partial().optional() });

const FloorRange = /^>=\s*v?(\d+)\.(\d+)(?:\.(\d+))?$/;

/**
 * Parses a running version, as `process.version` spells it.
 *
 * @returns {NodeVersion | null} The version, or null where the value names none.
 */
export const parseNodeVersion = (value: string): NodeVersion | null => {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(value.trim());
  return match === null ? null : [Number(match.at(1)), Number(match.at(2)), Number(match.at(3))];
};

/**
 * Parses an `engines.node` range that states a lower bound.
 *
 * @returns {NodeVersion | null} The bound, or null where the range is anything other than `>=`.
 */
export const parseNodeFloor = (range: string): NodeVersion | null => {
  const match = FloorRange.exec(range.trim());
  return match === null
    ? null
    : [Number(match.at(1)), Number(match.at(2)), Number(match.at(3) ?? '0')];
};

/**
 * Reads the floor the manifest at a checkout root declares.
 *
 * @param {string} root The checkout whose `package.json` is read.
 *
 * @returns {NodeVersion | null}
 *   The floor, or null where the manifest is unreadable or declares no `>=` bound.
 */
export const readNodeFloor = (root: string): NodeVersion | null => {
  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
  const parsed = EnginesSchema.safeParse(manifest);
  const range = parsed.success ? parsed.data.engines?.node : undefined;
  return range === undefined ? null : parseNodeFloor(range);
};

export const isBelowFloor = (
  [major, minor, patch]: NodeVersion,
  [floorMajor, floorMinor, floorPatch]: NodeVersion,
): boolean => {
  if (major !== floorMajor) {
    return major < floorMajor;
  }
  return minor === floorMinor ? patch < floorPatch : minor < floorMinor;
};

export const formatNodeVersion = (version: NodeVersion): string => version.join('.');

/**
 * Composes the refusal for a running version below the floor.
 *
 * @param {string} version The running version, as `process.version` spells it.
 * @param {NodeVersion | null} floor The floor, as {@link readNodeFloor} reads it.
 *
 * @returns {null | string}
 *   The refusal, or null where the version clears the floor or either one is unknown.
 */
export const nodeFloorRefusal = (version: string, floor: NodeVersion | null): null | string => {
  const running = parseNodeVersion(version);
  if (floor === null || running === null || !isBelowFloor(running, floor)) {
    return null;
  }
  return (
    `Node ${version} is below the >=${formatNodeVersion(floor)} the root package.json ` +
    `declares.\nThe repository needs it: its DOM specs run on a jsdom that sets the floor, and ` +
    'below 24.2 its commands load, run nothing and exit 0.\nRun ' +
    "'nvm install 24' to install the newest 24.x, then 'nvm use' and 'yarn install' again.\n"
  );
};

/**
 * Reads the major out of a version or a pin, in the bare or the `v`-prefixed form.
 *
 * @param {string} value A version as `process.version` spells it, or the contents of `.nvmrc`.
 *
 * @returns {null | number} The major, or null where the value names none.
 */
export const nodeMajor = (value: string): null | number => {
  const digits = /^v?(\d+)/.exec(value.trim())?.at(1);
  return digits === undefined ? null : Number(digits);
};

/**
 * Composes the report for a running Node major that disagrees with the pinned one.
 *
 * @param {string} version The running version, as `process.version` spells it.
 * @param {null | number} pinned The pinned major, as `.nvmrc` records it.
 *
 * @returns {null | string} The report, or null where the two agree or either one is unknown.
 */
export const nodeMajorNotice = (version: string, pinned: null | number): null | string => {
  const running = nodeMajor(version);
  if (pinned === null || running === null || running === pinned) {
    return null;
  }
  return `This session is running Node ${version}, and .nvmrc pins ${String(pinned)}.

Nothing in this repository is exercised on another major, and the hooks are the sharp edge: they
are .mts modules Node runs directly, and a major that does not strip their types natively does not
load them at all. A hook that cannot load fails open, which is what makes this quiet: the
guardrails this session reports as running — the rule reminders, the checkout isolation, the check
runner — would not be running, and nothing would say so.

Run 'nvm use' here before making changes; it reads the .nvmrc beside it and switches this shell to
the pinned major.`;
};

/**
 * Composes the report for a running Node version below the root manifest's floor.
 *
 * @param {string} version The running version, as `process.version` spells it.
 * @param {NodeVersion | null} floor The floor, as {@link readNodeFloor} reads it.
 *
 * @returns {null | string}
 *   The report, or null where the version meets the floor or either one is unknown.
 */
export const nodeFloorNotice = (version: string, floor: NodeVersion | null): null | string => {
  const running = parseNodeVersion(version);
  if (floor === null || running === null || !isBelowFloor(running, floor)) {
    return null;
  }
  return `This session is running Node ${version}, below the root manifest's floor of
>=${formatNodeVersion(floor)}.

The floor is set by the jsdom the DOM specs run on. Separately, the repository's commands guard
their entry point with import.meta.main, which Node gained in 24.2. Below 24.2 the guard reads
undefined, so a command loads, runs nothing and exits 0: 'yarn rules:check' reports a pass it never
checked.

Run 'nvm install 24' here to install the newest 24.x, then 'nvm use'.`;
};

/**
 * Defines the `.nvmrc` values handed to nvm.
 *
 * The tool nvm reads a version or an alias such as `lts/iron` from the file, and the value reaches
 * a shell command, so anything outside those characters is refused rather than quoted.
 */
const NvmVersionPattern = /^[\w./-]+$/;

/**
 * Reads the version `.nvmrc` pins at a checkout root.
 *
 * @param {string} root The checkout whose `.nvmrc` is read.
 *
 * @returns {null | string}
 *   The pinned version, or null where the file is absent or holds something nvm is not handed.
 */
export const readPinnedNode = (root: string): null | string => {
  const path = join(root, '.nvmrc');
  if (!existsSync(path)) {
    return null;
  }
  const pinned = readFileSync(path, 'utf8').trim();
  return NvmVersionPattern.test(pinned) ? pinned : null;
};

/**
 * Defines the statement that loads nvm into a shell.
 *
 * The tool nvm is a shell function rather than a binary, so it exists only in a shell that sourced
 * it, and a child process reaches it through `bash -c` or not at all.
 */
const NvmSource = '. "$(printenv NVM_DIR || echo "$HOME/.nvm")/nvm.sh"';

/**
 * Composes the shell script that installs the pinned Node where no installed version matches it,
 * then prints the matching binary's path as its last line.
 *
 * @param {string} pinned The version `.nvmrc` pins.
 *
 * @returns {string} The script, for `bash -c`.
 */
export const nvmResolveScript = (pinned: string): string =>
  [
    NvmSource,
    `{ nvm which ${pinned} >/dev/null 2>&1 || nvm install ${pinned} >&2; }`,
    `nvm which ${pinned}`,
  ].join(' && ');

/**
 * Defines what a command does about the Node running it.
 */
export type NodeFloorVerdict =
  | { readonly kind: 'proceed' }
  | { readonly kind: 'refuse'; readonly message: string }
  | { readonly kind: 'rerun'; readonly message: string; readonly node: string };

/**
 * Decides whether a command proceeds, re-runs under the pinned Node, or refuses to run.
 *
 * @param {string} version The running version, as `process.version` spells it.
 * @param {NodeVersion | null} floor The floor, as `readNodeFloor` reads it.
 * @param {() => null | string} resolvePinned
 *   Resolves the pinned Node's binary, or null where none can be; called only for a version below
 *   the floor.
 */
export const nodeFloorVerdict = (
  version: string,
  floor: NodeVersion | null,
  resolvePinned: () => null | string,
): NodeFloorVerdict => {
  const refusal = nodeFloorRefusal(version, floor);
  if (refusal === null) {
    return { kind: 'proceed' };
  }
  const node = resolvePinned();
  if (node === null) {
    return { kind: 'refuse', message: refusal };
  }
  const message = `Node ${version} is below the floor, so the command re-runs under ${node}.\n`;
  return { kind: 'rerun', message, node };
};

/**
 * Defines the environment variable a re-run carries, so it is refused rather than re-run again.
 *
 * The command `nvm which 24` answers with the newest 24.x installed on the machine rather than the
 * newest published, so the Node a re-run lands on can itself sit below the floor.
 */
const RerunMarker = 'LARDER_NODE_FLOOR_RERUN';

/* istanbul ignore next -- the process shell: it runs nvm through bash, which the runner cannot
   enter without installing a Node. The script it runs is `nvmResolveScript`, covered directly.
   Permanent: the shell stays a shell. */
/**
 * Resolves the binary of the Node `.nvmrc` pins at a checkout root, installing that version through
 * nvm where no installed one matches it.
 *
 * @param {string} root The checkout whose `.nvmrc` is read.
 *
 * @returns {null | string}
 *   The binary's path, or null where nothing is pinned, nvm cannot resolve it, or the process is
 *   already a floor re-run.
 */
export const resolvePinnedNode = (root: string): null | string => {
  const pinned = readPinnedNode(root);
  if (pinned === null || process.env[RerunMarker] !== undefined) {
    return null;
  }
  const result = spawnSync('bash', ['-c', nvmResolveScript(pinned)], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const node = result.status === 0 ? result.stdout.trim().split('\n').at(-1) : undefined;
  return node === undefined || node === '' ? null : node;
};

/* istanbul ignore next -- the process shell: it re-runs the whole command as a child, which the
   runner cannot host. The decision it acts on is `nodeFloorVerdict`, covered directly. Permanent:
   the shell stays a shell. */
/**
 * Holds a command to the Node floor the root manifest declares, re-running it under the Node
 * `.nvmrc` pins where the running Node sits below the floor.
 *
 * The tool nvm switches Node per shell, so a command cannot move the shell that started it onto the
 * pinned version. Re-running itself under the pinned binary, with that binary first on `PATH`, is
 * the one switch available to it, and it reaches every command the re-run spawns.
 *
 * @param {string} root The checkout whose manifest and `.nvmrc` are read.
 *
 * @returns {boolean}
 *   Whether the caller carries on. False where the command was refused or already ran under the
 *   pinned Node, with the exit code set either way.
 */
export const enforceNodeFloor = (root: string): boolean => {
  const verdict = nodeFloorVerdict(process.version, readNodeFloor(root), () =>
    resolvePinnedNode(root),
  );
  if (verdict.kind === 'proceed') {
    return true;
  }
  process.stderr.write(verdict.message);
  if (verdict.kind === 'refuse') {
    process.exitCode = 1;
    return false;
  }
  const result = spawnSync(verdict.node, [...process.execArgv, ...process.argv.slice(1)], {
    env: {
      ...process.env,
      PATH: `${dirname(verdict.node)}${delimiter}${process.env.PATH ?? ''}`,
      [RerunMarker]: '1',
    },
    stdio: 'inherit',
  });
  process.exitCode = result.status ?? 1;
  return false;
};
