import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import { ReReviewSurvey } from '@tooling/monorepo/model';

import type { ReReviewsEnvironment } from './types.mts';

import { parseReReviewsArguments } from './arguments.mts';

export const main = (
  argv: readonly string[],
  { git, github, writeDocument }: ReReviewsEnvironment,
): number => {
  const { data, error } = parseReReviewsArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const originUrl = git.getOriginUrl();
  const repository = originUrl === null ? null : gitHubRepositoryOf(originUrl);
  if (repository === null) {
    stdout.error('rereviews: the origin remote does not name a GitHub repository.');
    return 1;
  }
  const survey = ReReviewSurvey.read({
    author: data.author ?? undefined,
    client: github,
    owner: repository.owner,
    repo: repository.repository,
  });
  if (survey.error !== undefined) {
    stdout.error(`rereviews: ${survey.error.message}`);
    return 1;
  }
  if (data.document !== null) {
    const written = writeDocument({ path: data.document, text: survey.data.documentJson });
    if (written.error !== undefined) {
      stdout.error(`rereviews: ${written.error.message}`);
      return 1;
    }
  }
  stdout.write(data.json ? survey.data.documentJson : survey.data.report);
  return 0;
};
