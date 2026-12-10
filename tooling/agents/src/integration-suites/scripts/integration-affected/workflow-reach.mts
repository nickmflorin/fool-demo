import { fileAtRevision, pathsAtRevision } from '@tooling/github/git';
import type { CiOutput, WorkspaceOutput } from '@tooling/monorepo/config/affected';
import { OutputOf } from '@tooling/monorepo/config/affected';
import { CiWorkflow } from '@tooling/monorepo/model';

const CiWorkflowPath = '.github/workflows/ci.yml';

const ActionsDirectory = '.github/actions/';

const CompositeActionPath = /^\.github\/actions\/([^/]+)\/./;

const UngroupedOutputs = {
  integration: true,
  merged_typecheck: true,
  root_eslint: true,
  root_lint: true,
  shared: true,
} as const satisfies Record<Exclude<CiOutput, WorkspaceOutput>, true>;

const CiOutputNames: ReadonlySet<string> = new Set([
  ...Object.keys(UngroupedOutputs),
  ...Object.values(OutputOf),
]);

const isCiOutput = (name: string): name is CiOutput => CiOutputNames.has(name);

/**
 * Defines what the workflow reach reads: the checkout root and the revision the change is measured
 * from.
 */
export interface IntegrationWorkflowReachOptions {
  readonly root: string;
  readonly since: string;
}

/**
 * Checks whether a changed file is the CI workflow or a file under the composite actions directory.
 */
export const isWorkflowInput = (file: string): boolean =>
  file === CiWorkflowPath || file.startsWith(ActionsDirectory);

/**
 * Checks whether changes to the CI workflow and its composite actions change what the integration
 * output runs.
 *
 * The answer is true whenever the change cannot be read: a changed action file that is not a
 * composite action's, an action file missing at either revision, or a workflow missing at either
 * revision.
 */
export const workflowReachesIntegration = (
  files: readonly string[],
  { root, since }: IntegrationWorkflowReachOptions,
): boolean => {
  const actionFiles = files.filter(file => file !== CiWorkflowPath);
  const actions = actionFiles.map(file => CompositeActionPath.exec(file)?.at(1));
  if (!actions.every((action): action is string => action !== undefined)) {
    return true;
  }
  for (const revision of [since, 'HEAD']) {
    const held = pathsAtRevision(root, revision, actionFiles);
    if (actionFiles.some(file => !held.has(file))) {
      return true;
    }
  }
  const before = fileAtRevision(root, since, CiWorkflowPath);
  const after = fileAtRevision(root, 'HEAD', CiWorkflowPath);
  if (before === null || after === null) {
    return true;
  }
  const reach = CiWorkflow.reachBetween({ after, before }, { actions, isOutput: isCiOutput });
  return reach.kind === 'every' || reach.outputs.has('integration');
};
