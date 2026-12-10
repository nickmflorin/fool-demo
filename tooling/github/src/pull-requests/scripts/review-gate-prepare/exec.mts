/**
 * Prepares the review of a pull request: writes its plan, and the prompt where a model review is
 * needed.
 *
 * @example
 * node src/pull-requests/scripts/review-gate-prepare/exec.mts
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { stdout } from '@larder/node-lib/output/stdout';
import { LocalPrWorkflowConfigFile } from '@tooling/monorepo/config/pr-workflow';
import { Repository, ReviewFileClassifications } from '@tooling/monorepo/model';

import { GitClient, GitHubClient } from '../../../client/index.mts';

import { main } from './main.mts';

const CheckoutRoot = fileURLToPath(new URL('../../../../../../', import.meta.url));

process.exitCode = await main(process.env, {
  appendFile: (path, content) => appendFileSync(path, content),
  classify: async (files, { repo }) => {
    const loaded = await Repository.at(CheckoutRoot).reviewConfig({
      importModule: file => import(pathToFileURL(file).href),
      localNamedExplicitly: false,
      localPath: join(CheckoutRoot, LocalPrWorkflowConfigFile),
    });
    if (loaded.error !== undefined) {
      return loaded;
    }
    return ReviewFileClassifications.ofPullRequestFiles({
      checks: loaded.data.checks.fallback,
      config: loaded.data.config,
      files,
      git: GitClient.at({ cwd: CheckoutRoot }),
      github: GitHubClient.at({ cwd: CheckoutRoot }),
      repo,
    });
  },
  error: line => {
    stdout.error(line);
  },
  log: line => {
    stdout.write(line);
  },
  makeDirectory: path => mkdirSync(path, { recursive: true }),
  root: CheckoutRoot,
  writeFile: (path, content) => writeFileSync(path, content),
});
