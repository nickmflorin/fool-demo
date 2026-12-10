/**
 * Derives the React version the plugin settings pin from the catalogs in the repository's
 * '.yarnrc.yml', so the pins move with the catalog instead of drifting until someone notices.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { getStaticYAMLValue, parseYAML } from 'yaml-eslint-parser';

/**
 * Defines the repository's '.yarnrc.yml', resolved relative to this module so the lookup works from
 * any working directory. The path holds because this package is a workspace fixed at
 * 'tooling/eslint'.
 */
const YarnRcPath = fileURLToPath(new URL('../../../../../.yarnrc.yml', import.meta.url));

/**
 * Reads the react entry of a Yarn catalog and returns its '<major>.<minor>' series, which is the
 * form both React plugins accept as a version setting.
 *
 * A missing catalog, a missing react entry and a range with no digits all throw naming what is
 * missing, because every caller pins a version the catalog is expected to declare.
 *
 * @param {object} [options]
 * @param {string} [options.catalog]
 *   The named catalog (under 'catalogs:') to read. When omitted, the default 'catalog:' section is
 *   read instead.
 * @param {string} [options.yarnRcPath]
 *   The '.yarnrc.yml' to read, which only the tests override.
 *
 * @throws {Error} If the catalog, its react entry, or a '<major>.<minor>' prefix is missing.
 *
 * @returns {string} The catalog's react version as its '<major>.<minor>' series.
 */
export const reactCatalogVersion = ({ catalog, yarnRcPath = YarnRcPath } = {}) => {
  const yarnRc = getStaticYAMLValue(parseYAML(readFileSync(yarnRcPath, 'utf8')));
  const entries = catalog === undefined ? yarnRc?.catalog : yarnRc?.catalogs?.[catalog];
  const label = catalog === undefined ? 'default catalog' : `'${catalog}' named catalog`;
  if (typeof entries !== 'object' || entries === null) {
    throw new Error(`'${yarnRcPath}' declares no ${label}.`);
  }
  const range = entries.react;
  if (typeof range !== 'string') {
    throw new Error(`The ${label} in '${yarnRcPath}' declares no react entry.`);
  }
  const series = /(\d+)\.(\d+)/.exec(range);
  if (series === null) {
    throw new Error(
      `The ${label}'s react range '${range}' carries no '<major>.<minor>' series to pin ` +
        'the React plugins to.',
    );
  }
  return `${series[1]}.${series[2]}`;
};
