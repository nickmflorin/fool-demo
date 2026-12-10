import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { LiveSessions, Repository } from '@tooling/monorepo/model';
import { AttentionCheck } from '@tooling/monorepo/model/pr-workflow';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());
const MainCheckoutRoot = mainCheckoutOf(CheckoutRoot);
const Git = GitClient.at({ cwd: CheckoutRoot });
const GitHub = GitHubClient.at({ cwd: CheckoutRoot });
const Home = homedir();
const CheckoutRepository = Repository.at(CheckoutRoot);

process.exitCode = await main(process.argv.slice(2), {
  checkOf: ({ branch, session }) =>
    AttentionCheck.at({
      branch,
      now: () => DateTime.now(),
      primaryCheckoutRoot: MainCheckoutRoot ?? CheckoutRoot,
      readLiveSessions: () => LiveSessions.readFromCli({ home: Home }),
      session,
    }),
  headBranchOf: number => {
    const origin = Git.getOriginGitHubRepository();
    return origin === null
      ? null
      : GitHub.getPullRequestHeadBranch({ number, owner: origin.owner, repo: origin.repository });
  },
  output: console,
  readsOf: async () => ({
    checkoutRoot: CheckoutRoot,
    ciTriggers: CheckoutRepository.ciPullRequestTriggers,
    git: Git,
    github: GitHub,
    home: Home,
    sessions: CheckoutRepository,
    settings: await CheckoutRepository.prWorkflow({
      env: process.env,
      mainCheckoutRoot: MainCheckoutRoot,
    }),
    toldFeedback: { tell: () => undefined, told: () => [] },
    warn: notice => {
      process.stderr.write(`${notice}\n`);
    },
  }),
  session: process.env.CLAUDE_CODE_SESSION_ID,
});
