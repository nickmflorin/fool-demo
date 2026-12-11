import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';
import { aheadBehind } from '@tooling/github/git/branches';
import { gitOrNull } from '@tooling/github/git/runner';
import { failedStepsOf, PullRequestCheckSchema, runGh } from '@tooling/github/pull-requests/checks';

const ActionsJobLink = /\/actions\/runs\/(\d+)\/job\/(\d+)/;

/**
 * Defines the pull request fields `gh pr view` is asked for.
 */
const PullRequestSchema = z.object({
  headRefName: z.string(),
  isDraft: z.boolean(),
  number: z.number(),
  title: z.string(),
});

/**
 * Reports the failing and pending jobs of the branch's pull request, and how the branch stands
 * against its remote.
 */
export const ciStatus = (root: string): number => {
  const view = runGh(['pr', 'view', '--json', 'headRefName,isDraft,number,title'], {
    cwd: root,
  });
  if (view.failure !== null) {
    stdout.error(`no pull request for this branch: ${view.failure.detail}`);
    return 2;
  }
  const pullRequest = PullRequestSchema.parse(JSON.parse(view.stdout));
  const remoteRef = `origin/${pullRequest.headRefName}`;
  gitOrNull(['fetch', '--quiet', 'origin', pullRequest.headRefName], { cwd: root });
  const { ahead, behind } = aheadBehind(remoteRef, { cwd: root });
  const checks = z.array(PullRequestCheckSchema).parse(
    JSON.parse(
      runGh(['pr', 'checks', String(pullRequest.number), '--json', 'bucket,description,link,name'], {
        cwd: root,
      }).stdout || '[]',
    ),
  );
  const failing = checks.filter(check => ['cancel', 'fail'].includes(check.bucket));
  const pending = checks.filter(check => check.bucket === 'pending');
  const sync =
    behind > 0
      ? `BEHIND ${remoteRef} by ${behind} commit(s) — stop: someone else pushed`
      : ahead > 0
        ? `${ahead} local commit(s) not pushed, so CI has not seen them`
        : `in sync with ${remoteRef}`;
  stdout.write(
    [
      `"${pullRequest.title}" (#${pullRequest.number}) · ` +
        `${pullRequest.isDraft ? 'draft' : 'ready'}`,
      `local: ${sync}`,
      ...(pullRequest.isDraft ? ['draft: CI does not run on a draft pull request'] : []),
      `failing (${failing.length}):`,
      ...failing.flatMap(check => {
        const job = ActionsJobLink.exec(check.link ?? '');
        // <--- DEMO ONLY ---> simulated CI reports commit statuses, which carry no job or log: the
        // description names the failures, and the workspace's own checks reproduce them.
        if (job === null) {
          return [
            `  ${check.name} — commit status: ${check.description ?? 'no description'}`,
            `    reproduce: yarn workspace <ws> test | typecheck | eslint in each workspace the change touches`,
          ];
        }
        const failedSteps = failedStepsOf(job[2], { cwd: root }).join('; ') || 'unknown';
        return [
          `  ${check.name} — failed step: ${failedSteps}`,
          `    log: gh api --allow-escape-sequences ` +
            `repos/{owner}/{repo}/actions/jobs/${job[2]}/logs`,
        ];
      }),
      `pending (${pending.length}): ${pending.map(check => check.name).join(', ') || 'none'}`,
      `passing: ${checks.filter(check => check.bucket === 'pass').length}`,
      `scope the local plan to the fix: --base ${remoteRef}`,
    ].join('\n'),
  );
  return 0;
};
