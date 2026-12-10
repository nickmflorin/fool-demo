import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { z } from 'zod';

/**
 * Defines the name of the export through which an integration config declares the files its suite
 * reads beyond its import closure.
 *
 * Vitest reads only a config's default export, so the inputs sit on a named export it ignores.
 */
export const IntegrationInputsExport = 'IntegrationInputs';

/**
 * Builds the inputs an integration config declares, as absolute paths with the config itself first,
 * from paths relative to the config.
 *
 * The paths are relative to the config, as {@link scopedCoverageInclude} takes them, and are made
 * absolute so the reader needs no workspace directory to resolve them.
 *
 * The builder throws rather than returning when an input does not exist.
 *
 * @param {readonly string[]} inputs The files the suite reads, relative to the config.
 * @param {string} configUrl The config's own `import.meta.url`.
 *
 * @throws {Error} Naming the config's path and every input that does not exist.
 *
 * @returns {string[]} The config's path, then each input's, each once.
 */
export const integrationInputs = (inputs: readonly string[], configUrl: string): string[] => {
  const configPath = fileURLToPath(configUrl);
  const resolved = inputs.map(input => resolve(dirname(configPath), input));
  const missing = resolved.filter(path => !existsSync(path));

  if (missing.length > 0) {
    throw new Error(
      `The integration config ${configPath} declares inputs that do not exist: ` +
        `${missing.join(', ')}.`,
    );
  }
  return [...new Set([configPath, ...resolved])];
};

const IntegrationConfigModuleSchema = z.object({
  default: z.object({
    test: z.object({
      exclude: z.array(z.string()).optional(),
      include: z.array(z.string()),
      setupFiles: z.union([z.string(), z.array(z.string())]).optional(),
    }),
  }),
  [IntegrationInputsExport]: z.array(z.string()).optional(),
});

/**
 * Defines an integration suite as its config declares it: the specs it includes and excludes, and
 * the files it reads beyond their import closure.
 */
export interface IntegrationSuite {
  readonly exclude: readonly string[];
  readonly include: readonly string[];
  readonly inputs: readonly string[];
}

/**
 * Reads an integration suite from its config module, its setup files added to its inputs, and the
 * config alone as its inputs where it declares none.
 *
 * Vitest loads a setup file by path, so it appears in no import closure, and the module is parsed
 * because a config's exports are untrusted data.
 *
 * @param {string} configPath The config's absolute path.
 *
 * @returns {Promise<IntegrationSuite>} The suite the config declares.
 */
export const readIntegrationSuite = async (configPath: string): Promise<IntegrationSuite> => {
  const parsed = IntegrationConfigModuleSchema.parse(await import(pathToFileURL(configPath).href));
  return {
    exclude: parsed.default.test.exclude ?? [],
    include: parsed.default.test.include,
    inputs: [
      ...(parsed[IntegrationInputsExport] ?? [configPath]),
      ...[parsed.default.test.setupFiles ?? []]
        .flat()
        .map(setupFile => resolve(dirname(configPath), setupFile)),
    ],
  };
};
