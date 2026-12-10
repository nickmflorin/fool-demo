import { z } from 'zod';

import type { OpenPullRequest } from './types.mts';

import { PullRequestFileStatus } from './constants.mts';

/**
 * Defines one changed file of a pull request as GitHub's listing of a pull request's files returns
 * it.
 */
export const PullRequestFileSchema = z.object({
  changes: z.number().int().nonnegative(),
  filename: z.string().min(1),
  patch: z.string().optional(),
  sha: z.string().min(1).nullable(),
  status: z.nativeEnum(PullRequestFileStatus),
});

/**
 * Defines a pull request's changed files as `gh api --paginate --slurp` prints them, one array per
 * page, read into one list.
 *
 * Without `--slurp`, `gh api --paginate` prints each page's array back to back, which no JSON
 * parser reads as one value.
 */
export const PullRequestFilePagesSchema = z
  .array(z.array(PullRequestFileSchema))
  .transform(pages => pages.flat());

/**
 * Defines one pull request as `gh pr list` prints it in JSON, read into an {@link OpenPullRequest}.
 */
export const ListedPullRequestSchema = z
  .object({
    author: z.object({ login: z.string() }),
    baseRefName: z.string().min(1),
    headRefName: z.string().min(1),
    headRefOid: z.string().min(1),
    isDraft: z.boolean(),
    number: z.number().int().positive(),
    title: z.string(),
  })
  .transform(
    ({ author, baseRefName, headRefName, headRefOid, ...pullRequest }): OpenPullRequest => ({
      ...pullRequest,
      authorLogin: author.login,
      baseRef: baseRefName,
      headRef: headRefName,
      headSha: headRefOid,
    }),
  );

/**
 * Defines the list of pull requests `gh pr list` prints in JSON.
 */
export const ListedPullRequestsSchema = z.array(ListedPullRequestSchema);
