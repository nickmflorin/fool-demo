import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';
import { ReviewReader } from '@tooling/monorepo/config/review-selection';
import type {
  IReviewFileClassifications,
  PullRequestFile,
  ReviewedPaths,
} from '@tooling/monorepo/model';
import { libraryEntries, ReviewMarker, reviewRulesFor } from '@tooling/monorepo/model';

import type { Plan } from '../../review-gate/plan.mts';

import { gh } from '../../../git/index.mts';
import { pullRequestFilesFor } from '../../files.mts';
import { GateGithub } from '../../review-gate/github.mts';

import { renderPrompt } from './prompt.mts';
import { finalPlanFor } from './verdict.mts';

/**
 * Defines what the prepare step classifies a pull request's changed files with beside the files.
 */
export interface PrepareClassifyOptions {
  /**
   * The repository on GitHub, as `owner/name`, that the pull request's head blobs are read from.
   */
  readonly repo: string;
}

/**
 * Defines the file, directory, log and classification operations the prepare step runs through.
 */
export interface PrepareIo {
  readonly appendFile: (path: string, content: string) => void;
  readonly classify: (
    files: readonly PullRequestFile[],
    options: PrepareClassifyOptions,
  ) => Promise<Result<IReviewFileClassifications, Error>>;
  readonly error: (line: string) => void;
  readonly log: (line: string) => void;
  readonly makeDirectory: (path: string) => void;
  /**
   * The checkout root whose rule library selects the governing rules.
   */
  readonly root: string;
  readonly writeFile: (path: string, content: string) => void;
}

/**
 * Defines the environment variables the prepare step reads.
 */
export type PrepareEnv = Readonly<Partial<Record<string, string>>>;

interface Prepared {
  readonly plan: Plan;
  readonly prompt: null | string;
}

const skipped = (reason: string): Prepared => ({ plan: { kind: 'skip', reason }, prompt: null });

const failed = (error: { readonly message: string }, io: PrepareIo): Prepared => {
  io.error(error.message);
  return skipped(error.message);
};

const rulePathsFor = (paths: ReviewedPaths, root: string): string[] => {
  const entries = libraryEntries(root);
  return [
    ...new Set(
      Object.values(ReviewReader).flatMap(reader =>
        reviewRulesFor(entries, { paths, reader }).map(rule => rule.path),
      ),
    ),
  ];
};

const prepare = async (env: PrepareEnv, io: PrepareIo): Promise<Prepared> => {
  const repo = env.GITHUB_REPOSITORY ?? '';
  const number = positiveIntegerOf(env.PR_NUMBER);
  const token = env.GH_TOKEN ?? env.GITHUB_TOKEN;
  const ghEnv = token === undefined ? {} : { GH_TOKEN: token };
  if (repo === '' || number === null) {
    return failed({ message: 'GITHUB_REPOSITORY or PR_NUMBER is not set' }, io);
  }
  const github = GateGithub.of({ env: ghEnv, number, repo, runner: gh });
  const snapshot = github.readSnapshot();
  if (snapshot.error !== undefined) {
    return failed(snapshot.error, io);
  }
  if (snapshot.data.draft) {
    return skipped('the pull request is a draft');
  }
  if (snapshot.data.headRepo !== repo) {
    return skipped('the pull request comes from a fork');
  }
  const reviews = github.readBotReviews();
  if (reviews.error !== undefined) {
    return failed(reviews.error, io);
  }
  const newest = reviews.data
    .filter(review => review.state !== 'DISMISSED')
    .reduce<
      (typeof reviews.data)[number] | null
    >((latest, review) => (latest === null || review.id > latest.id ? review : latest), null);
  if (newest !== null && ReviewMarker.lastIn(newest.body)?.head === snapshot.data.headSha) {
    return skipped('the head was already reviewed');
  }
  const diff = github.readDiff();
  if (diff.error !== undefined) {
    return failed(diff.error, io);
  }
  const changedFiles = pullRequestFilesFor(number, { repo, root: io.root });
  if (changedFiles.error !== undefined) {
    return failed(changedFiles.error, io);
  }
  if (changedFiles.data.length === 0) {
    return failed({ message: `Pull request ${String(number)} lists no changed file` }, io);
  }
  const classified = await io.classify(changedFiles.data, { repo });
  if (classified.error !== undefined) {
    return failed(classified.error, io);
  }
  const reviewedDiff = classified.data.reviewedDiffOf(diff.data);
  const final = finalPlanFor({
    classifications: classified.data,
    diffLength: reviewedDiff.length,
    snapshot: snapshot.data,
  });
  if (final !== null) {
    return { plan: final, prompt: null };
  }
  const issue = github.readLinkedIssue(snapshot.data);
  if (issue.error !== undefined) {
    return failed(issue.error, io);
  }
  const rulePaths = rulePathsFor(classified.data.reviewedPaths, io.root);
  return {
    plan: { head: snapshot.data.headSha, kind: 'review', rulePaths },
    prompt: renderPrompt({
      classifications: classified.data,
      diff: reviewedDiff,
      issue: issue.data,
      rulePaths,
      snapshot: snapshot.data,
    }),
  };
};

/**
 * Classifies a pull request's changed files, writes the plan of its review, and the prompt where a
 * model review is needed, then records the kind of plan in the file `GITHUB_OUTPUT` names.
 */
export const main = async (env: PrepareEnv, io: PrepareIo): Promise<number> => {
  const directory = env.PR_GATE_DIR ?? '.';
  const { plan, prompt } = await prepare(env, io);
  io.makeDirectory(directory);
  io.writeFile(join(directory, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`);
  if (prompt !== null) {
    io.writeFile(join(directory, 'prompt.md'), prompt);
  }
  if (env.GITHUB_OUTPUT !== undefined && env.GITHUB_OUTPUT !== '') {
    io.appendFile(env.GITHUB_OUTPUT, `kind=${plan.kind}\n`);
  }
  io.log(`review gate plan: ${plan.kind}`);
  return 0;
};
