import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';

import type { PeerAccess } from '../types.mts';

import { resolveDemoTargetOrExit } from '../../clients/fake-github.mts';
import { DemoGitClient } from '../../clients/git.mts';
import { DemoGitHubClient } from '../../clients/github.mts';
import { fakeTokenOf, Teammate } from '../../fake-github/paths.mts';

import { main } from './main.mts';

const PeerTokenPath = join(homedir(), '.config', 'fool-demo', 'peer-token');

const ownCheckout = workTreeRootOf(process.cwd());

/* --github fake|simulated|real and --profile <name> choose real GitHub or the local fake; in fake
   mode the scenario acts in the fake's sandbox and the teammate acts by name, with no token. */
const target = resolveDemoTargetOrExit(process.argv.slice(2), {
  checkoutRoot: ownCheckout,
  mainCheckoutRoot: mainCheckoutOf(ownCheckout) ?? ownCheckout,
});

const { checkoutRoot, runner } = target;

const token =
  target.github === 'simulated'
    ? fakeTokenOf(Teammate)
    : existsSync(PeerTokenPath)
      ? readFileSync(PeerTokenPath, 'utf8').trim()
      : '';

const peer: PeerAccess =
  token === ''
    ? { skipReason: "the teammate's token file ~/.config/fool-demo/peer-token is missing" }
    : { github: DemoGitHubClient.at({ cwd: checkoutRoot, runner, token }), token };

const repositoryGit = GitClient.at({ cwd: checkoutRoot });

const origin = repositoryGit.getOriginGitHubRepository();

process.exitCode = await main(target.argv, {
  checkoutRoot,
  git: DemoGitClient.of(repositoryGit, checkoutRoot),
  github: DemoGitHubClient.at({ cwd: checkoutRoot, runner }),
  mainCheckoutRoot: target.mainCheckoutRoot,
  now: () => new Date(),
  patchesDirectory: fileURLToPath(new URL('../../fixtures/patches/', import.meta.url)),
  peer,
  repository: origin === null ? null : { owner: origin.owner, repo: origin.repository },
  secrets:
    token === '' || target.github === 'simulated'
      ? []
      : [token, Buffer.from(`x-access-token:${token}`).toString('base64')],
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
