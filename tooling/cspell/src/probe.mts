import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { RepoRoot } from '@tooling/lib/constants';
import { resolveLocalBinary } from '@tooling/lib/fs';

const ProbeConfigName = 'cspell.audit-probe.mts';

/**
 * Defines the call that runs CSpell under the probe config and returns its standard output.
 */
export type ProbeRunner = (configName: string, cwd: string) => string;

const runCspell: ProbeRunner = (configName, cwd) =>
  spawnSync(
    resolveLocalBinary(RepoRoot, 'cspell'),
    [
      '--config',
      configName,
      '--no-config-search',
      '--words-only',
      '--unique',
      '--no-progress',
      '--no-summary',
      '**/*',
    ],
    { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  ).stdout;

/**
 * Renders the temporary config a full-repo audit pass runs under: the real configuration with every
 * project dictionary's `path` redirected onto one empty file, so nothing this repository added to
 * its own vocabulary is "known" and only genuinely unhandled findings remain.
 */
const probeConfigSource = (emptyDictionaryPath: string): string =>
  [
    "import type { CSpellUserSettings } from '@cspell/cspell-types';",
    "import base from './cspell.config.mts';",
    '',
    'export default async (): Promise<CSpellUserSettings> => {',
    '  const config = await base();',
    '  return {',
    '    ...config,',
    '    dictionaryDefinitions: (config.dictionaryDefinitions ?? []).map(dictionary => ({',
    '      ...dictionary,',
    `      path: ${JSON.stringify(emptyDictionaryPath)},`,
    '    })),',
    `    ignorePaths: [...(config.ignorePaths ?? []), ${JSON.stringify(ProbeConfigName)}],`,
    '  };',
    '};',
    '',
  ].join('\n');

/**
 * Runs CSpell over a checkout with every project dictionary emptied, and returns what it still
 * reports: the words no bundled dictionary, override or ignore pattern already covers.
 *
 * The probe config is written next to the real one, because CSpell resolves an `ignorePaths` entry
 * relative to the file that declares it; the empty dictionary is absolute, so it goes to a
 * temporary directory outside the checkout.
 *
 * @param {string} root The checkout whose `cspell.config.mts` the probe extends.
 * @param {ProbeRunner} [run] Invokes CSpell, the checkout's own binary by default.
 */
export const runProbe = (root: string, run: ProbeRunner = runCspell): Set<string> => {
  const configPath = join(root, ProbeConfigName);
  const emptyDirectory = mkdtempSync(join(tmpdir(), 'cspell-audit-'));
  const emptyDictionaryPath = join(emptyDirectory, 'empty.txt');
  writeFileSync(emptyDictionaryPath, '', 'utf8');
  writeFileSync(configPath, probeConfigSource(emptyDictionaryPath), 'utf8');
  try {
    return new Set(
      run(ProbeConfigName, root)
        .split('\n')
        .map(word => word.trim().toLowerCase())
        .filter(Boolean),
    );
  } finally {
    rmSync(configPath, { force: true });
    rmSync(emptyDirectory, { force: true, recursive: true });
  }
};
