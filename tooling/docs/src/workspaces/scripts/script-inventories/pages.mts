import { existsSync, readdirSync, readFileSync } from 'node:fs';

import { GeneratedPageId, GeneratedPages } from '@tooling/monorepo/config/pages';
import { Paths } from '@tooling/monorepo/config/paths';
import {
  SharedScriptPurposes,
  SharedWorkspaceScriptCommands,
} from '@tooling/monorepo/config/workspaces';
import type { IRepository } from '@tooling/monorepo/model';

import type { RegionRendering } from '../../../regions/index.mts';

import {
  hookTableDefects,
  purposeDefects,
  renderRootVocabulary,
  renderSharedScripts,
  renderSpellingScripts,
  rootVocabularyScripts,
  spellingScripts,
} from './render.mts';
import { RootScriptPurposes } from './root-purposes.mts';
import {
  documentingPagesOf,
  renderRootScriptIndex,
  rootScriptDefects,
  ungroupedScriptDefects,
} from './root-scripts.mts';

const WorkspaceScriptsPage = GeneratedPages.get(GeneratedPageId.WorkspaceScripts);

const SpellingScriptsPage = GeneratedPages.get(GeneratedPageId.SpellingScripts);

const RootScriptsIndexPage = GeneratedPages.get(GeneratedPageId.RootScripts);

const HooksDirectory = '.husky';

/**
 * Defines the regions the inventories fill and the defects that stand apart from any region.
 */
export interface InventoryResult {
  /**
   * The disagreements between a source and its description, any one of which fails the run.
   */
  readonly defects: readonly string[];
  /**
   * The generated regions, in the order they are written.
   */
  readonly regions: readonly (RegionRendering & {
    readonly page: GeneratedPageId;
    readonly region: string;
  })[];
}

/**
 * Defines where the inventories read their sources, each defaulting to the repository's own.
 */
export interface InventoryOptions {
  /**
   * The commands every workspace declares, keyed by script name.
   */
  readonly commands?: Readonly<Record<string, string>>;
  /**
   * The purpose of each shared script, keyed by script name.
   */
  readonly purposes?: Readonly<Partial<Record<string, string>>>;
  /**
   * The checkout the manifests and the hook files are read from.
   */
  readonly repository: IRepository;
  /**
   * The purpose of each root script outside the lint and formatting vocabulary, keyed by name.
   */
  readonly rootPurposes?: Readonly<Record<string, string>>;
}

const readHooks = (repository: IRepository): string[] => {
  const directory = repository.resolve(HooksDirectory);
  if (!existsSync(directory)) {
    return [];
  }
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.endsWith('.sh'))
    .map(entry => entry.name)
    .toSorted();
};

/**
 * Renders the script and hook reference pages' generated regions from the code, and compares the
 * hook table with the files under `.husky/`.
 *
 * @param {InventoryOptions} options Where the sources are read from.
 *
 * @returns {InventoryResult} The regions to fill, and every disagreement found.
 */
export const readInventories = ({
  commands = SharedWorkspaceScriptCommands,
  purposes = SharedScriptPurposes,
  repository,
  rootPurposes = RootScriptPurposes,
}: InventoryOptions): InventoryResult => ({
  defects: [
    ...purposeDefects(commands, purposes),
    ...rootScriptDefects(repository.packageJson.scripts.names, rootPurposes),
    ...ungroupedScriptDefects(repository.packageJson.scripts.names),
    ...hookTableDefects(
      readFileSync(repository.resolve(Paths.docs.references.workflows['git-hooks'].path), 'utf8'),
      readHooks(repository),
    ).map(defect => `${Paths.docs.references.workflows['git-hooks'].path}: ${defect}`),
  ],
  regions: [
    {
      body: renderSharedScripts(commands, purposes),
      expectedKeys: Object.keys(commands),
      page: GeneratedPageId.WorkspaceScripts,
      region: WorkspaceScriptsPage.regions.sharedWorkspaceScripts,
      source: 'the manifests',
    },
    {
      body: renderRootVocabulary(repository.packageJson.scripts),
      expectedKeys: rootVocabularyScripts(repository.packageJson.scripts),
      page: GeneratedPageId.WorkspaceScripts,
      region: WorkspaceScriptsPage.regions.rootVocabulary,
      source: 'the manifests',
    },
    {
      body: renderSpellingScripts(repository.packageJson.scripts),
      expectedKeys: spellingScripts(repository.packageJson.scripts),
      page: GeneratedPageId.SpellingScripts,
      region: SpellingScriptsPage.regions.spellingScripts,
      source: 'the manifests',
    },
    {
      body: renderRootScriptIndex(
        repository.packageJson.scripts.names,
        documentingPagesOf(repository, repository.packageJson.scripts.names),
        rootPurposes,
      ),
      expectedKeys: repository.packageJson.scripts.names,
      page: GeneratedPageId.RootScripts,
      region: RootScriptsIndexPage.regions.scriptsIndex,
      source: 'the manifests',
    },
  ],
});
