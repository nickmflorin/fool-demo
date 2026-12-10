import { posixRelative } from './paths.mjs';

/**
 * Defines, by repository path, the relative imports from one tooling package into another that are
 * made by a file read where no install exists or a package link is stale, or by a fallback to the
 * last commit's source, each into a file that imports nothing by package name.
 *
 * A hook's guard, the seeding of a fresh worktree and the hook that explains a missing install run
 * before the checkout has a `node_modules`, where no package resolves by its name, and the hook
 * runner and the hook dispatcher load the registry of hooks there too.
 */
const BootstrapEdges = [
  {
    from: 'tooling/agents/src/checks/load-config.mts',
    to: 'tooling/github/src/checkouts/roots.mts',
  },
  {
    from: 'tooling/agents/src/checks/load-config.mts',
    to: 'tooling/monorepo/src/model/checks/check-settings.mts',
  },
  {
    from: 'tooling/agents/src/checks/load-config.mts',
    to: 'tooling/monorepo/src/model/checks/types.mts',
  },
  {
    from: 'tooling/agents/src/hooks/run-in-process.mts',
    to: 'tooling/monorepo/src/config/hooks.mts',
  },
  { from: 'tooling/agents/src/hooks/loaders.mts', to: 'tooling/monorepo/src/config/hooks.mts' },
  { from: 'tooling/agents/src/hooks/entry.mts', to: 'tooling/monorepo/src/config/bulk-edit.mts' },
  {
    from: 'tooling/agents/src/hooks/entry.mts',
    to: 'tooling/monorepo/src/model/claude/bulk-edit-marker.mts',
  },
  {
    from: 'tooling/agents/src/hooks/entry.mts',
    to: 'tooling/monorepo/src/config/hook-fallback.mts',
  },
  { from: 'tooling/agents/src/hooks/entry.mts', to: 'tooling/monorepo/src/config/hooks.mts' },
  { from: 'tooling/agents/src/hooks/exec.mts', to: 'tooling/monorepo/src/config/hooks.mts' },
  {
    from: 'tooling/github/src/affected/scripts/affected/main.mts',
    to: 'tooling/monorepo/src/model/workflow/ci-workflow.mts',
  },
  { from: 'tooling/agents/src/hooks/run-hook.mts', to: 'tooling/github/src/worktrees/guard.mts' },
  { from: 'tooling/agents/src/hooks/run-hook.mts', to: 'tooling/lib/src/claude-hooks.mts' },
  {
    from: 'tooling/agents/src/hooks/loaders.mts',
    to: 'tooling/github/src/worktrees/hooks/missing-install/hook.mts',
  },
  {
    from: 'tooling/github/src/affected/scripts/affected/main.mts',
    to: 'tooling/monorepo/src/config/affected.mts',
  },
  {
    from: 'tooling/github/src/affected/outputs.mts',
    to: 'tooling/monorepo/src/config/affected.mts',
  },
  {
    from: 'tooling/github/src/affected/outputs.mts',
    to: 'tooling/monorepo/src/config/scopes.mts',
  },
  {
    from: 'tooling/github/src/affected/outputs.mts',
    to: 'tooling/testing/src/suite-files/roles.mts',
  },
  {
    from: 'tooling/github/src/affected/reach.mts',
    to: 'tooling/monorepo/src/config/affected.mts',
  },
  {
    from: 'tooling/github/src/affected/reach.mts',
    to: 'tooling/testing/src/suite-files/roles.mts',
  },
  {
    from: 'tooling/github/src/worktrees/seeding/classify.mts',
    to: 'tooling/lib/src/local-files.mts',
  },
  {
    from: 'tooling/github/src/worktrees/seeding/local-corpus.mts',
    to: 'tooling/lib/src/local-files.mts',
  },
  {
    from: 'tooling/github/src/worktrees/scripts/setup-worktree/hook-report.mts',
    to: 'tooling/monorepo/src/config/worktrees.mts',
  },
  {
    from: 'tooling/github/src/worktrees/hooks/missing-install/hook.mts',
    to: 'tooling/lib/src/claude-hooks.mts',
  },
  {
    from: 'tooling/github/src/worktrees/list.mts',
    to: 'tooling/monorepo/src/config/worktrees.mts',
  },
  {
    from: 'tooling/github/src/worktrees/scripts/setup-worktree/exec.mts',
    to: 'tooling/lib/src/local-files.mts',
  },
  {
    from: 'tooling/github/src/worktrees/scripts/setup-worktree/exec.mts',
    to: 'tooling/monorepo/src/config/worktrees.mts',
  },
  {
    from: 'tooling/github/src/worktrees/fence/declarations.mts',
    to: 'tooling/lib/src/claude-hooks.mts',
  },
  {
    from: 'tooling/github/src/worktrees/fence/reconcile.mts',
    to: 'tooling/lib/src/claude-hooks.mts',
  },
  {
    from: 'tooling/github/src/worktrees/fence/reconcile.mts',
    to: 'tooling/monorepo/src/config/worktrees.mts',
  },
  { from: 'tooling/github/src/worktrees/guard.mts', to: 'tooling/lib/src/claude-hooks.mts' },
  {
    from: 'tooling/github/src/worktrees/guard.mts',
    to: 'tooling/monorepo/src/config/worktrees.mts',
  },
  { from: 'tooling/monorepo/src/config/hooks.mts', to: 'packages/node-library/src/registry.mts' },
  {
    from: 'tooling/agents/src/skills/pr-rebasing/scripts/rebase-conflicts/last-commit.mts',
    to: 'tooling/monorepo/src/config/hook-fallback.mts',
  },
  {
    from: 'tooling/agents/src/skills/pr-rebasing/scripts/rebase-conflicts/last-commit.mts',
    to: 'tooling/monorepo/src/model/claude/types.mts',
  },
  {
    from: 'tooling/agents/src/hooks/fallback.mts',
    to: 'tooling/monorepo/src/config/hook-fallback.mts',
  },
  {
    from: 'tooling/agents/src/hooks/last-commit-run.mts',
    to: 'tooling/github/src/worktrees/head-source.mts',
  },
  {
    from: 'tooling/agents/src/hooks/last-commit-run.mts',
    to: 'tooling/monorepo/src/config/hook-fallback.mts',
  },
  {
    from: 'tooling/agents/src/hooks/last-commit-run.mts',
    to: 'tooling/monorepo/src/model/claude/hook-source-snapshot.mts',
  },
  {
    from: 'tooling/agents/src/hooks/last-commit-run.mts',
    to: 'tooling/monorepo/src/model/claude/types.mts',
  },
  {
    from: 'tooling/agents/src/hooks/last-commit-source.mts',
    to: 'tooling/monorepo/src/config/hook-fallback.mts',
  },
  {
    from: 'tooling/agents/src/hooks/last-commit-source.mts',
    to: 'tooling/monorepo/src/model/claude/hook-source-snapshot.mts',
  },
  {
    from: 'tooling/agents/src/hooks/last-commit-source.mts',
    to: 'tooling/monorepo/src/model/claude/types.mts',
  },
  {
    from: 'tooling/github/src/worktrees/head-source.mts',
    to: 'tooling/monorepo/src/model/claude/types.mts',
  },
  {
    from: 'tooling/agents/src/hooks/run-in-process.mts',
    to: 'tooling/lib/src/claude-hooks.mts',
  },
  {
    from: 'tooling/agents/src/hooks/dispatcher.mts',
    to: 'tooling/monorepo/src/model/claude/hook-invocation.mts',
  },
  {
    from: 'tooling/agents/src/hooks/dispatched-hook.mts',
    to: 'tooling/lib/src/claude-hooks.mts',
  },
  {
    from: 'tooling/agents/src/hooks/dispatched-hook.mts',
    to: 'tooling/monorepo/src/model/claude/hook-answers.mts',
  },
  {
    from: 'tooling/agents/src/hooks/dispatched-hook.mts',
    to: 'tooling/monorepo/src/config/hook-dispatch.mts',
  },
  {
    from: 'tooling/agents/src/hooks/dispatched-hook.mts',
    to: 'tooling/monorepo/src/config/hook-fallback.mts',
  },
  {
    from: 'tooling/agents/src/hooks/dispatched-hook.mts',
    to: 'tooling/monorepo/src/model/claude/hook-answer.mts',
  },
  {
    from: 'tooling/agents/src/hooks/dispatched-hook.mts',
    to: 'tooling/monorepo/src/model/claude/hook-invocation.mts',
  },
  {
    from: 'tooling/monorepo/src/model/claude/hook-answer.mts',
    to: 'tooling/lib/src/claude-hooks.mts',
  },
];

/**
 * Checks whether a relative import is one of the {@link BootstrapEdges}.
 *
 * @param {import('./workspaces.mjs').WorkspaceGraph} graph The repository's workspaces.
 * @param {string} filename The importing file's absolute path.
 * @param {string} target The absolute path the specifier resolves to.
 *
 * @returns {boolean} Whether an edge names both the importing file and the target.
 */
export const isBootstrapEdge = (graph, filename, target) => {
  const from = posixRelative(graph.root.directory, filename);
  const to = posixRelative(graph.root.directory, target);
  return BootstrapEdges.some(edge => edge.from === from && edge.to === to);
};
