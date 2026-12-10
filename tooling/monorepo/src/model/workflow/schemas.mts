import { z } from 'zod';

const PullRequestFilterSchema = z.object({
  branches: z.array(z.string()).optional(),
  'branches-ignore': z.array(z.string()).optional(),
});

type PullRequestFilter = z.infer<typeof PullRequestFilterSchema>;

const EveryBase: PullRequestFilter = {};

/**
 * Defines the CI workflow's pull request trigger, as the workflow file stores it, read as the
 * trigger's branch filter or as `null` where the workflow has no pull request trigger.
 *
 * GitHub Actions accepts the workflow's `on` key as one event name, a list of event names or a map
 * of events to their filters, and a trigger named without a filter runs for every base.
 */
export const CiWorkflowSchema = z.object({
  on: z.union([
    z
      .string()
      .transform((event): null | PullRequestFilter =>
        event === 'pull_request' ? EveryBase : null,
      ),
    z
      .array(z.string())
      .transform((events): null | PullRequestFilter =>
        events.includes('pull_request') ? EveryBase : null,
      ),
    z
      .object({ pull_request: PullRequestFilterSchema.nullable().optional() })
      .transform(({ pull_request }): null | PullRequestFilter =>
        pull_request === undefined ? null : (pull_request ?? EveryBase),
      ),
  ]),
});
