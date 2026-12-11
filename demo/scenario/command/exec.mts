import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';

import type { PeerAccess } from '../types.mts';

import { DemoGitClient } from '../../clients/git.mts';
import { DemoGitHubClient } from '../../clients/github.mts';

import { main } from './main.mts';

const PeerTokenPath = join(homedir(), '.config', 'fool-demo', 'peer-token');

const checkoutRoot = workTreeRootOf(process.cwd());

const token = existsSync(PeerTokenPath) ? readFileSync(PeerTokenPath, 'utf8').trim() : '';

const peer: PeerAccess =
  token === ''
    ? { skipReason: "the teammate's token file ~/.config/fool-demo/peer-token is missing" }
    : { github: DemoGitHubClient.at({ cwd: checkoutRoot, token }), token };

const repositoryGit = GitClient.at({ cwd: checkoutRoot });

const origin = repositoryGit.getOriginGitHubRepository();

process.exitCode = await main(process.argv.slice(2), {
  checkoutRoot,
  git: DemoGitClient.of(repositoryGit, checkoutRoot),
  github: DemoGitHubClient.at({ cwd: checkoutRoot }),
  mainCheckoutRoot: mainCheckoutOf(checkoutRoot) ?? checkoutRoot,
  now: () => new Date(),
  patchesDirectory: fileURLToPath(new URL('../../fixtures/patches/', import.meta.url)),
  peer,
  repository: origin === null ? null : { owner: origin.owner, repo: origin.repository },
  secrets: token === '' ? [] : [token, Buffer.from(`x-access-token:${token}`).toString('base64')],
  tokenPresent: token !== '',
  wait: async milliseconds => {
    await sleep(milliseconds);
  },
  writeError: text => {
    process.stderr.write(`${text}\n`);
  },
  writeOutput: text => {
    process.stdout.write(`${text}\n`);
  },
});
