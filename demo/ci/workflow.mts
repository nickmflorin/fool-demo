import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import yaml from 'js-yaml';
import { z } from 'zod';

import type { ProductWorkspace, Workflow } from './types.mts';

export const WorkflowPath = '.github/workflows/ci.yml';

const WorkspaceFolderGroups = ['packages', 'services', 'clis', 'apps', 'ui'];

const WorkflowSchema = z.object({
  env: z.object({ WORKSPACES: z.string() }),
  jobs: z.record(
    z.string(),
    z.object({
      name: z.string().optional(),
      needs: z.union([z.string(), z.array(z.string())]).optional(),
      steps: z.array(z.object({ name: z.string().optional(), run: z.string().optional(), uses: z.string().optional() })),
    }),
  ),
  on: z.object({ pull_request: z.object({ branches: z.array(z.string()) }) }),
});

const ManifestSchema = z.object({
  dependencies: z.record(z.string(), z.string()).optional(),
  name: z.string(),
});

export const parseWorkflow = (text: string): Workflow => {
  const parsed = WorkflowSchema.parse(yaml.load(text));
  const workspaces = parsed.env.WORKSPACES.replace(/^\{|\}$/g, '')
    .split(',')
    .map(name => name.trim())
    .filter(name => name !== '');
  return {
    baseBranches: parsed.on.pull_request.branches,
    jobs: Object.entries(parsed.jobs).map(([id, job]) => ({
      id,
      name: job.name ?? id,
      needs: job.needs === undefined ? [] : typeof job.needs === 'string' ? [job.needs] : job.needs,
      steps: job.steps.map((step, index) => ({
        name: step.name ?? step.uses ?? `Step ${index + 1}`,
        run: step.run ?? null,
      })),
    })),
    workspaces,
  };
};

export const readWorkflow = (root: string): Workflow =>
  parseWorkflow(readFileSync(join(root, WorkflowPath), 'utf8'));

export const readProductWorkspaces = (root: string, names: readonly string[]): readonly ProductWorkspace[] => {
  const found: ProductWorkspace[] = [];
  for (const group of WorkspaceFolderGroups) {
    const groupPath = join(root, group);
    if (!existsSync(groupPath)) {
      continue;
    }
    for (const entry of readdirSync(groupPath, { withFileTypes: true })) {
      const manifestPath = join(groupPath, entry.name, 'package.json');
      if (!entry.isDirectory() || !existsSync(manifestPath)) {
        continue;
      }
      const manifest = ManifestSchema.parse(JSON.parse(readFileSync(manifestPath, 'utf8')));
      if (names.includes(manifest.name)) {
        found.push({
          dependencies: Object.keys(manifest.dependencies ?? {}).filter(name => names.includes(name)),
          directory: `${group}/${entry.name}`,
          name: manifest.name,
        });
      }
    }
  }
  return names.flatMap(name => found.filter(workspace => workspace.name === name));
};

export const isOwnedBy = (path: string, workspace: ProductWorkspace): boolean =>
  path.startsWith(`${workspace.directory}/`);

export const selectWorkspaces = (
  workspaces: readonly ProductWorkspace[],
  changedPaths: readonly string[],
): readonly ProductWorkspace[] => {
  const selected = new Set(
    workspaces.filter(workspace => changedPaths.some(path => isOwnedBy(path, workspace))).map(({ name }) => name),
  );
  let grew = true;
  while (grew) {
    grew = false;
    for (const workspace of workspaces) {
      if (!selected.has(workspace.name) && workspace.dependencies.some(name => selected.has(name))) {
        selected.add(workspace.name);
        grew = true;
      }
    }
  }
  return workspaces.filter(({ name }) => selected.has(name));
};

export const isJudged = (
  pullRequest: { readonly baseRef: string; readonly isDraft: boolean },
  workflow: Pick<Workflow, 'baseBranches'>,
): boolean => !pullRequest.isDraft && workflow.baseBranches.includes(pullRequest.baseRef);
