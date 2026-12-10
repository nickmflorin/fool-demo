import { tmpdir } from 'node:os';

import type { Override } from '@tooling/monorepo/config/settings';
import { Overrides, TempDirPlaceholder } from '@tooling/monorepo/config/settings';

/**
 * Resolves the directory a path override names on this machine: the variable's value where the
 * session sets one, else the registered default with {@link TempDirPlaceholder} expanded.
 *
 * @param {Override} entry A path override.
 * @param {NodeJS.ProcessEnv} [env] The environment to read the variable from.
 *
 * @returns {string} The absolute directory.
 */
export const resolveStateDir = (entry: Override, env: NodeJS.ProcessEnv = process.env): string =>
  env[entry.name] ?? entry.default.replace(TempDirPlaceholder, tmpdir());

/**
 * Finds the registry entry for a variable, or undefined where none is registered.
 *
 * @param {string} name The variable's name.
 */
export const overrideNamed = (name: string): Override | undefined =>
  Overrides.find(entry => entry.name === name);

/**
 * Reports whether a variable name sits in the namespace this repository's overrides occupy.
 *
 * A name inside the namespace that the registry does not list is unrecognized (a typo, or an
 * override for a switch that was removed), where a name outside it belongs to some other tool and
 * passes untouched. The `CHECK_` prefix stays in the namespace although no variable carries it any
 * more, so a machine still setting a schedule cell the old way hears that the cell moved.
 *
 * @param {string} name The variable's name.
 *
 * @returns {boolean} Whether the validator should hold the name to the registry.
 */
export const isOverrideNamespace = (name: string): boolean =>
  name.startsWith('CHECK_') || name.endsWith('_MODE') || name.endsWith('_STATE_DIR');
