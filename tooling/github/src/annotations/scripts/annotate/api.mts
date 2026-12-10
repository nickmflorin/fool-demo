import { z } from 'zod';
import type { PullRequestFile } from '@tooling/monorepo/model';
import { PullRequestFileSchema, PullRequestFileStatus } from '@tooling/monorepo/model';

import type { AddedLines } from '../../index.mts';

import { addedLines } from '../../index.mts';

/**
 * Defines the part of a `fetch` response this module reads.
 *
 * Declaring the four members rather than the whole of `Response` is what lets a test supply a
 * stand-in, since building a real `Response` for a stub would be the only alternative to the type
 * assertion `docs/wiki/practices/code-quality/testing/safety-standards.md` rules out.
 */
export interface HttpResponse {
  json(): Promise<unknown>;
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
}

export type HttpFetch = (url: string, init?: RequestInit) => Promise<HttpResponse>;

/**
 * Defines how the API is reached, so a caller supplies the credentials and the transport.
 */
export interface ApiContext {
  readonly fetch: HttpFetch;
  /**
   * The `owner/repo` slug, as the workflow's own `GITHUB_REPOSITORY` carries it.
   */
  readonly repository: string;
  readonly token: string;
}

/**
 * Defines how many files one page of the pull request files listing returns.
 *
 * A hundred is the API's maximum, and a lint job's findings can span every file a branch touches,
 * so the largest page is the fewest round trips.
 */
const FilesPerPage = 100;

const NoAddedLines: ReadonlySet<number> = new Set();

const addedLinesOf = ({ changes, patch, status }: PullRequestFile): AddedLines => {
  if (patch !== undefined) {
    return addedLines(patch);
  }
  switch (status) {
    case PullRequestFileStatus.Added:
    case PullRequestFileStatus.Changed:
    case PullRequestFileStatus.Copied:
    case PullRequestFileStatus.Modified:
    case PullRequestFileStatus.Removed:
    case PullRequestFileStatus.Unchanged:
      return null;
    case PullRequestFileStatus.Renamed:
      return changes === 0 ? NoAddedLines : null;
  }
};

const PullRequestFilesSchema = z.array(PullRequestFileSchema);

export const request = async (
  context: ApiContext,
  path: string,
  init?: RequestInit,
): Promise<unknown> => {
  const response = await context.fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${context.token}`,
      'content-type': 'application/json',
      'x-github-api-version': '2022-11-28',
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub responded ${response.status} to ${path}: ${await response.text()}`);
  }
  return response.json();
};

/**
 * Reads which lines the pull request changed, one entry per file it touches.
 *
 * A file the API returns without a patch is mapped to null rather than omitted: the listing drops
 * the patch once a file's diff passes its size limit, and a file nobody was told about would
 * otherwise be indistinguishable from one the branch never touched. The listing also sends no patch
 * for a file renamed with its content unchanged, and that file adds no line, so it maps to an empty
 * set rather than to null.
 *
 * @param {ApiContext} context How the API is reached.
 * @param {number} pullNumber The pull request whose diff is read.
 *
 * @returns {Promise<Map<string, AddedLines>>} Each changed file, mapped to the lines it adds.
 */
export const fetchChangedLines = async (
  context: ApiContext,
  pullNumber: number,
): Promise<Map<string, AddedLines>> => {
  const changed = new Map<string, AddedLines>();
  for (let page = 1; ; page++) {
    const query = `per_page=${FilesPerPage}&page=${page}`;
    const path = `/repos/${context.repository}/pulls/${pullNumber}/files?${query}`;
    const files = PullRequestFilesSchema.parse(await request(context, path));
    for (const file of files) {
      changed.set(file.filename, addedLinesOf(file));
    }
    if (files.length < FilesPerPage) {
      return changed;
    }
  }
};
