import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import { PullRequestFootprints, StackOrderings } from '@tooling/monorepo/model';

import type { OverlapEnvironment } from './types.mts';

import { parseOverlapArguments } from './arguments.mts';

/**
 * Runs the overlap command, which prints the files the requested pull requests share and, for each
 * pull request below another in a stack, the files the upper changes that carry the lower's open
 * findings, and returns its exit status.
 */
export const main = (argv: readonly string[], { git, github }: OverlapEnvironment): number => {
  const parsed = parseOverlapArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const repository = gitHubRepositoryOf(git.getOriginUrl() ?? '');
  if (repository === null) {
    stdout.error('overlap: the origin remote does not name a GitHub repository.');
    return 1;
  }
  const coordinates = { github, owner: repository.owner, repo: repository.repository };
  const footprints = PullRequestFootprints.read({
    ...coordinates,
    git,
    numbers: parsed.data.numbers,
  });
  if (footprints.error !== undefined) {
    stdout.error(`overlap: ${footprints.error.message}`);
    return 1;
  }
  const stacks = StackOrderings.read({
    ...coordinates,
    changedFiles: footprints.data.changedFiles,
    pairs: footprints.data.stackPairs,
  });
  if (stacks.error !== undefined) {
    stdout.error(`overlap: ${stacks.error.message}`);
    return 1;
  }
  stdout.write(
    parsed.data.json
      ? footprints.data.jsonWith(stacks.data)
      : footprints.data.textWith(stacks.data),
  );
  return 0;
};
