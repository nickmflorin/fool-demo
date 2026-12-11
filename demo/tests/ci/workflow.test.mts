import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { ProductWorkspace } from '../../ci/types.mts';

import { isJudged, parseWorkflow, selectWorkspaces } from '../../ci/workflow.mts';

const RepositoryCiYaml = readFileSync(fileURLToPath(new URL('../../../.github/workflows/ci.yml', import.meta.url)), 'utf8');

const Workspaces: readonly ProductWorkspace[] = [
  { dependencies: [], directory: 'packages/units', name: '@larder/units' },
  { dependencies: ['@larder/units'], directory: 'packages/pantry', name: '@larder/pantry' },
  { dependencies: ['@larder/pantry', '@larder/units'], directory: 'services/api', name: 'api' },
  { dependencies: ['@larder/pantry', '@larder/units'], directory: 'clis/larder', name: 'larder' },
];

describe('parseWorkflow', () => {
  it('reads the repository CI jobs, their needs, steps, base branches and workspaces', () => {
    const workflow = parseWorkflow(RepositoryCiYaml);
    expect(workflow.jobs.map(({ name, needs }) => ({ name, needs }))).toStrictEqual([
      { name: 'checks', needs: [] },
      { name: 'ci-success', needs: ['checks'] },
    ]);
    expect(workflow.jobs[0]?.steps.map(({ name }) => name)).toStrictEqual([
      'Check out the repository',
      'Set up Node and Yarn, and install',
      'Prettier',
      'ESLint',
      'CSpell',
      'Typecheck',
      'Tests',
    ]);
    expect(workflow.baseBranches).toStrictEqual(['main']);
    expect(workflow.workspaces).toStrictEqual(['@larder/units', '@larder/pantry', 'api', 'larder']);
  });
});

describe('selectWorkspaces', () => {
  it('selects a changed workspace and every product workspace that depends on it', () => {
    const selected = selectWorkspaces(Workspaces, ['packages/pantry/src/stock-level.mts', 'docs/wiki/x.md']);
    expect(selected.map(({ name }) => name)).toStrictEqual(['@larder/pantry', 'api', 'larder']);
  });

  it('selects every workspace when the shared units package changes', () => {
    expect(selectWorkspaces(Workspaces, ['packages/units/src/money.mts'])).toHaveLength(4);
  });

  it('selects nothing for a change outside the product workspaces', () => {
    expect(selectWorkspaces(Workspaces, ['demo/ci/runner.mts', 'README.md'])).toStrictEqual([]);
  });

  it('does not take a folder whose name only starts like a workspace', () => {
    expect(selectWorkspaces(Workspaces, ['packages/pantry-extra/a.mts'])).toStrictEqual([]);
  });
});

describe('isJudged', () => {
  const workflow = { baseBranches: ['main'] };

  it('judges a ready pull request into main', () => {
    expect(isJudged({ baseRef: 'main', isDraft: false }, workflow)).toBe(true);
  });

  it('skips a draft, as the workflow does', () => {
    expect(isJudged({ baseRef: 'main', isDraft: true }, workflow)).toBe(false);
  });

  it('skips a stacked pull request whose base is another branch', () => {
    expect(isJudged({ baseRef: 'feat/extract-stock-level', isDraft: false }, workflow)).toBe(false);
  });
});
