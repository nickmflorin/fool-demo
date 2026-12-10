import { z } from 'zod';

/**
 * Defines the arguments of a `pull_request_read` call that fetches the changed set a review reads.
 *
 * The GitHub MCP server returns a pull request's diff under `get_diff` and its changed files under
 * `get_files`, and every other method reads something a review fetches beside the diff.
 */
export const PullRequestDiffReadSchema = z.object({
  method: z.enum(['get_diff', 'get_files']),
  owner: z.string(),
  pullNumber: z.number().int().positive(),
  repo: z.string(),
});
