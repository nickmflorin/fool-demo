import { z } from 'zod';

import type { CommandOptions } from '../git/index.mts';

import { CommandError, gh } from '../git/index.mts';

/**
 * Defines one row of `gh pr checks`, which is what decides whether CI is red.
 */
export const PullRequestCheckSchema = z.object({
  bucket: z.string(),
  // <--- DEMO ONLY ---> simulated CI reports commit statuses, whose description is the failure.
  description: z.string().optional(),
  link: z.string().optional(),
  name: z.string(),
});

const JobSchema = z.object({
  steps: z.array(z.object({ conclusion: z.string().nullable(), name: z.string() })).optional(),
});

interface GhOutcome {
  readonly failure: CommandError | null;
  readonly stdout: string;
}

/**
 * Runs `gh` and keeps its stdout whether or not it exited zero, since `gh pr checks` reports the
 * checks it read and still exits non-zero when one is failing or pending.
 */
export const runGh = (args: readonly string[], options: CommandOptions): GhOutcome => {
  try {
    return { failure: null, stdout: gh(args, options) };
  } catch (error) {
    if (error instanceof CommandError) {
      return { failure: error, stdout: error.stdout };
    }
    throw error;
  }
};

/**
 * Returns the names of the failed steps of one Actions job, or none where the API answer cannot be
 * read.
 *
 * An unreadable answer reports as no steps rather than throwing: the caller is printing a status,
 * and one job whose detail is missing must not take the whole report down with it.
 */
export const failedStepsOf = (jobId: string, options: CommandOptions): string[] => {
  const parsed = JobSchema.safeParse(
    JSON.parse(
      runGh(['api', `repos/{owner}/{repo}/actions/jobs/${jobId}`], options).stdout || '{}',
    ),
  );
  if (!parsed.success) {
    return [];
  }
  return (parsed.data.steps ?? [])
    .filter(step => step.conclusion === 'failure')
    .map(step => step.name);
};
