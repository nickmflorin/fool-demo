import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';
import { readJsonFile } from '@tooling/lib/json-file';
import { code, table } from '@tooling/lib/markdown';
import { GeneratedPageId, GeneratedPages } from '@tooling/monorepo/config/pages';
import type { IRepository } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';

import { syncRegion } from '../../../regions/index.mts';

const IndexPage = GeneratedPages.get(GeneratedPageId.PluginsIndex);

const PluginsRoot = 'tooling/agents';

const MarketplaceSchema = z.object({
  plugins: z.array(z.object({ name: z.string(), source: z.string() })),
});

const PluginManifestSchema = z.object({ description: z.string(), name: z.string() });

type PluginManifest = z.infer<typeof PluginManifestSchema>;

/**
 * Reads the manifest of every plugin the marketplace lists.
 *
 * A plugin listed in the marketplace must have a readable `plugin.json`, so a missing or invalid
 * file throws rather than being skipped.
 *
 * @throws {Error} If the marketplace file or a listed plugin's manifest is missing or invalid.
 */
export const readMarketplacePlugins = (repository: IRepository): readonly PluginManifest[] => {
  const { data, error } = readJsonFile(
    repository.resolve(join(PluginsRoot, '.claude-plugin', 'marketplace.json')),
    { requireExistence: true, schema: MarketplaceSchema },
  );
  if (error !== undefined) {
    throw error;
  }
  return data.plugins.map(listed => {
    const manifest = readJsonFile(
      repository.resolve(join(PluginsRoot, listed.source, '.claude-plugin', 'plugin.json')),
      { requireExistence: true, schema: PluginManifestSchema },
    );
    if (manifest.error !== undefined) {
      throw manifest.error;
    }
    return manifest.data;
  });
};

/**
 * Renders the table of plugins for the plugins index page.
 *
 * The split from {@link main} lets a spec render the table without the process shell.
 */
export const renderPluginsTable = ({
  plugins,
  repository,
}: {
  readonly plugins: readonly PluginManifest[];
  readonly repository: IRepository;
}): string =>
  table(
    ['Plugin', 'Reference module', 'What it does'],
    plugins.map(plugin => [
      code(plugin.name),
      existsSync(repository.resolve(join(dirname(IndexPage.path), plugin.name, 'index.md')))
        ? `[${plugin.name}](./${plugin.name}/index.md)`
        : 'None',
      plugin.description,
    ]),
  );

/* istanbul ignore next -- the process shell, which reads the real repository and the process's
   arguments; the table and the plugin list are covered directly, and syncRegion's own suite covers
   the write and the check. */
/**
 * Runs the generator of the plugins index region, in write mode or, with `--check`, in check mode.
 *
 * The region names the marketplace manifest in `@tooling/agents` as its source, and each plugin is
 * found through the manifest's `source` entries, because no script outside a workspace may name
 * that workspace's `src/` and the manifest is the one place that records where each plugin sits.
 */
export const main = async (args: readonly string[]): Promise<number> => {
  const repository = Repository.current();
  const plugins = readMarketplacePlugins(repository);
  const outcome = await syncRegion({
    check: args.includes('--check'),
    page: GeneratedPageId.PluginsIndex,
    region: IndexPage.regions.plugins,
    render: () => ({
      body: renderPluginsTable({ plugins, repository }),
      expectedKeys: plugins.map(plugin => plugin.name),
      source: `${PluginsRoot}/.claude-plugin/marketplace.json (${plugins.length} plugins)`,
    }),
    repository,
  });
  for (const message of outcome.messages) {
    stdout.log(message);
  }
  return outcome.code;
};
