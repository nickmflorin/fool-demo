import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';
import type { JsonSchema } from '@tooling/lib/json-file';
import { readJsonFile } from '@tooling/lib/json-file';
import type { IRepository } from '@tooling/monorepo/model';

import { buildBranches } from '../../build.mts';
import { classifyChanges } from '../../classify.mts';
import { hunksBetween } from '../../hunks.mts';
import { SplitManifestSchema } from '../../manifest.mts';
import { textAt } from '../../tree.mts';
import { verifySplit } from '../../verify.mts';

const valueOf = (args: readonly string[], flag: string): string => {
  const value = args.at(args.indexOf(flag) + 1);
  if (!args.includes(flag) || value === undefined) {
    throw new Error(`Missing ${flag}.`);
  }
  return value;
};

const valuesOf = (args: readonly string[], flag: string): string[] =>
  args.flatMap((arg, index) => (arg === flag ? args.slice(index + 1, index + 2) : []));

const readJson = <T,>(path: string, schema: JsonSchema<T>): T => {
  const file = readJsonFile(path, { requireExistence: true, schema });
  if (file.error !== undefined) {
    throw file.error;
  }
  return file.data;
};

/**
 * Runs one of the split commands.
 *
 * @param {readonly string[]} args The command and its arguments.
 * @param {IRepository} repository The checkout the command runs in.
 *
 * @returns {number} The exit status: 1 where a verification finds an unexpected difference.
 */
export const splitBranches = (args: readonly string[], repository: IRepository): number => {
  const [command, ...rest] = args;
  if (command === 'classify') {
    const included = rest.includes('--included')
      ? readJson(valueOf(rest, '--included'), z.array(z.string()))
      : [];
    const classified = classifyChanges({
      base: valueOf(rest, '--base'),
      cwd: repository.root,
      included,
      source: valueOf(rest, '--source'),
    });
    process.stdout.write(`${JSON.stringify(classified, null, 2)}\n`);
    return 0;
  }
  if (command === 'hunks') {
    const path = valueOf(rest, '--path');
    const hunks = hunksBetween({
      after: textAt({ cwd: repository.root, path, ref: valueOf(rest, '--source') }),
      before: textAt({ cwd: repository.root, path, ref: valueOf(rest, '--parent') }),
      cwd: repository.root,
    });
    process.stdout.write(`${JSON.stringify(hunks, null, 2)}\n`);
    return 0;
  }
  if (command === 'build') {
    const manifest = readJson(valueOf(rest, '--manifest'), SplitManifestSchema);
    const built = buildBranches({
      cwd: repository.root,
      force: rest.includes('--force'),
      source: manifest.source,
      specs: manifest.branches,
    });
    for (const [index, { changed, commit }] of built.entries()) {
      stdout.write(`${manifest.branches.at(index)?.name} ${commit} (${String(changed)} paths)`);
    }
    return 0;
  }
  if (command === 'verify') {
    const { differing, unexpected } = verifySplit({
      allowed: valuesOf(rest, '--allow'),
      cwd: repository.root,
      source: valueOf(rest, '--source'),
      tip: valueOf(rest, '--tip'),
    });
    const counts = [differing.length, unexpected.length].map(String);
    stdout.write(`${counts[0]} paths differ, ${counts[1]} unexpectedly`);
    stdout.write(unexpected.join('\n'));
    return unexpected.length === 0 ? 0 : 1;
  }
  throw new Error(`Unknown command "${String(command)}": use classify, hunks, build or verify.`);
};
