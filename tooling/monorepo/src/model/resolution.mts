import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { z } from 'zod';

import { NodeManifest } from '../config/monorepo.mts';
import { MissingBinaryError, UnresolvedModuleError } from '../errors/index.mts';

const BinManifestSchema = z.object({
  bin: z.union([z.string(), z.record(z.string(), z.string())]).optional(),
});

export const moduleFrom = (directory: string, name: string): string => {
  try {
    return createRequire(join(directory, NodeManifest)).resolve(name);
  } catch (error) {
    throw new UnresolvedModuleError({ cause: error, directory, packageName: name });
  }
};

export const binaryFrom = (directory: string, name: string): string => {
  const manifestPath = moduleFrom(directory, `${name}/${NodeManifest}`);
  const { bin } = BinManifestSchema.parse(JSON.parse(readFileSync(manifestPath, 'utf8')));
  const entry =
    typeof bin === 'string' ? bin : Object.entries(bin ?? {}).find(([key]) => key === name)?.[1];
  if (entry === undefined) {
    throw new MissingBinaryError({ manifestPath, packageName: name });
  }
  return join(dirname(manifestPath), entry);
};
