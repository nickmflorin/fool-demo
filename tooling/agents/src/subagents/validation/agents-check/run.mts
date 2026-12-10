import { relative } from 'node:path';

import { runValidator } from '@tooling/lib/validator';
import type { IRepository } from '@tooling/monorepo/model';

/**
 * Checks every committed agent definition's frontmatter, reports each invalid one by path with its
 * problems, and returns the exit code the validator settles on.
 */
export const runAgentsCheck = (repository: IRepository): number =>
  runValidator({
    errors: repository.committedAgents.flatMap(agent =>
      agent.validation.valid
        ? []
        : [
            [
              relative(repository.root, agent.path),
              ...agent.validation.problems.map(problem => `  - ${problem}`),
            ].join('\n'),
          ],
    ),
    success: `all ${repository.committedAgents.length} agent definitions are valid`,
    summary: count =>
      `\n${count} invalid agent definition(s). Correct the frontmatter named above.`,
  });
