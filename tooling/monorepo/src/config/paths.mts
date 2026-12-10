import { RepoPath } from '../model/path/path.mts';

import { AgentId, RuleId, SkillId, WorkspaceId } from './generated/index.mts';
import { WorkspacePropertiesById } from './workspaces.mts';

export { ManagedWorktreesPrefix } from './worktrees.mts';

/**
 * Defines every declared workspace as the node at its directory, read through its identifier.
 *
 * The workspaces share no directory, so they are a record rather than a node under the root, which
 * would contain every path.
 */
const Workspaces = RepoPath.keyed(
  WorkspaceId,
  id => RepoPath.root().paths(WorkspacePropertiesById[id].path),
  {
    [WorkspaceId.Api]: () =>
      RepoPath.root().paths(WorkspacePropertiesById[WorkspaceId.Api].path, {
        migrations: 'src/migrations',
        sources: 'src',
      }),
    [WorkspaceId.ToolingAgents]: () =>
      RepoPath.root().paths(WorkspacePropertiesById[WorkspaceId.ToolingAgents].path, {
        'hook-dispatcher': 'src/hooks/dispatcher.mts',
        'hook-runner': 'src/hooks/exec.mts',
        scripts: agents =>
          agents.paths('src/skills', {
            'changed-lines': 'local-verifying/scripts/changed-lines/exec.mts',
            'collect-feedback': 'pr-addressing/scripts/collect-feedback/exec.mts',
            'coverage-delta': 'local-verifying/scripts/coverage-delta/exec.mts',
            'jsdoc-changed': 'rewriting-jsdoc/scripts/jsdoc-changed/exec.mts',
            'jsdoc-inventory': 'rewriting-jsdoc/scripts/jsdoc-inventory/exec.mts',
            'lint-delta': 'local-verifying/scripts/lint-delta/exec.mts',
            'local-verifying': 'local-verifying/scripts/local-verifying/exec.mts',
          }),
        skills: agents =>
          agents.paths('src/skills', {
            'local-verifying': 'local-verifying',
          }),
      }),
    [WorkspaceId.ToolingMonorepo]: () =>
      RepoPath.root().paths(WorkspacePropertiesById[WorkspaceId.ToolingMonorepo].path, {
        'path-tokens': 'src/config/rules.mts',
        'wiki-config': 'src/config/wiki.mts',
        'workspace-ids': 'src/config/generated/workspace-ids.mts',
      }),
    [WorkspaceId.ToolingTsconfig]: () =>
      RepoPath.root().paths(WorkspacePropertiesById[WorkspaceId.ToolingTsconfig].path, {
        sources: 'src',
      }),
  },
);

/**
 * Defines every repository path the tooling names, as one tree rooted at the repository root with
 * the record of workspaces beside it.
 */
export const Paths = Object.assign(
  RepoPath.root().paths('', {
    agents: root =>
      root.collection('.claude/agents', AgentId, (agents, id) => agents.paths(`${id}.md`)),
    cache: '.cache',
    'checks-config': 'checks.config.mts',
    'checks-local-config': 'checks.config.local.mts',
    claude: root =>
      root.paths('.claude', {
        local: 'local',
        settings: 'settings.json',
        'settings-local': 'settings.local.json',
        worktrees: 'worktrees',
      }),
    'claude-local-md': 'CLAUDE.local.md',
    deploy: root =>
      root.paths('deploy', {
        'api-trigger': 'api/cloudbuild.trigger.yaml',
        'bridge-build': 'bridge/cloudbuild.yml',
      }),
    docker: root => root.paths('docker', { compose: 'docker-compose.yml' }),
    docs: root =>
      root.paths('docs', {
        assets: docs => docs.paths('assets', { design: 'design' }),
        'engineering-journal': docs =>
          docs.paths('engineering-journal', { adr: 'adr', plans: 'plans', specs: 'specs' }),
        practices: docs =>
          docs.collection(
            'wiki/practices',
            RuleId,
            (practices, id): RepoPath => practices.paths(`${id}.md`),
            {},
            { 'code-quality': 'code-quality', workspaces: 'workspaces' },
          ),
        references: docs =>
          docs.paths('wiki/reference', {
            monorepo: reference =>
              reference.paths('monorepo', {
                'adding-a-workspace': 'adding-a-workspace.md',
                'structure-scripts': 'structure/scripts.md',
                taxonomy: 'structure/taxonomy.md',
              }),
            scripts: 'scripts',
            workflows: reference =>
              reference.paths('workflows', {
                diagrams: 'diagrams',
                'flow-web': workflows => workflows.paths('flow-web', { source: 'flow.yaml' }),
                'git-hooks': 'git-hooks/index.md',
                issues: workflows => workflows.paths('issues', { diagrams: 'diagrams' }),
                'pull-requests': workflows =>
                  workflows.paths('pull-requests', { diagrams: 'diagrams' }),
              }),
            workspaces: 'workspaces',
          }),
        wiki: 'wiki',
      }),
    'eslint-config': 'eslint.config.mjs',
    github: root =>
      root.paths('.github', {
        actions: 'actions',
        instructions: github =>
          github.collection(
            'instructions',
            RuleId,
            (instructions, id): RepoPath => instructions.paths(`${id}.instructions.md`),
          ),
        workflows: 'workflows',
      }),
    husky: '.husky',
    nvmrc: '.nvmrc',
    'pr-workflow-config': 'pr-workflow.config.mts',
    'pr-workflow-local-config': 'pr-workflow.config.local.mts',
    'rule-cards': '.rule-cards',
    'rule-library': root =>
      root.collection(
        '.rule-library',
        RuleId,
        (library, id): RepoPath => library.paths(`${id}.md`),
        {},
        { workspaces: 'workspaces' },
      ),
    rules: root =>
      root.collection('.claude/rules', RuleId, (rules, id): RepoPath => rules.paths(`${id}.md`)),
    skills: root =>
      root.collection(
        '.claude/skills',
        SkillId,
        (skills, id) => skills.paths(id, { definition: 'SKILL.md' }),
        {
          [SkillId.AiAuditingRules]: skills =>
            skills.paths(SkillId.AiAuditingRules, {
              definition: 'SKILL.md',
              references: skill => skill.paths('references', { lenses: 'lenses.md' }),
            }),
          [SkillId.AiModifyingRuleSkill]: skills =>
            skills.paths(SkillId.AiModifyingRuleSkill, {
              definition: 'SKILL.md',
              references: skill =>
                skill.paths('references', { reconciliation: 'reconciliation.md' }),
            }),
          [SkillId.CodebaseDesign]: skills =>
            skills.paths(SkillId.CodebaseDesign, {
              definition: 'SKILL.md',
              metadata: 'metadata.json',
            }),
          [SkillId.CommittingWithCommitlint]: skills =>
            skills.paths(SkillId.CommittingWithCommitlint, {
              definition: 'SKILL.md',
              metadata: 'metadata.json',
            }),
          [SkillId.DocsDrawingDiagrams]: skills =>
            skills.paths(SkillId.DocsDrawingDiagrams, {
              definition: 'SKILL.md',
              references: skill => skill.paths('references', { shapes: 'shapes.md' }),
            }),
          [SkillId.PrAddressing]: skills =>
            skills.paths(SkillId.PrAddressing, { definition: 'SKILL.md' }),
          [SkillId.PrFeedback]: skills =>
            skills.paths(SkillId.PrFeedback, {
              definition: 'SKILL.md',
              references: skill =>
                skill.paths('references', { 'gh-review-replies': 'gh-review-replies.md' }),
            }),
          [SkillId.PrReviewing]: skills =>
            skills.paths(SkillId.PrReviewing, {
              definition: 'SKILL.md',
              references: skill =>
                skill.paths('references', {
                  'drafts-block': 'drafts-block.md',
                  'lens-reviewers': 'lens-reviewers.md',
                  refuters: 'refuters.md',
                  'slice-reviewers': 'slice-reviewers.md',
                }),
            }),
          [SkillId.PrSubmittingReview]: skills =>
            skills.paths(SkillId.PrSubmittingReview, {
              definition: 'SKILL.md',
              references: skill =>
                skill.paths('references', { 'gh-pending-reviews': 'gh-pending-reviews.md' }),
            }),
        },
      ),
    store: root => root.paths('.store', { data: '.data.local' }),
  }),
  { workspaces: Workspaces },
);

/**
 * Decides whether a repository path sits inside the store data directory or the repository-root
 * `.cache/` directory.
 */
export const isMachineWrittenPath = (repoPath: string): boolean =>
  Paths.store.data.contains(repoPath) || Paths.cache.contains(repoPath);

/**
 * Defines the directories whose YAML GitHub Actions runs.
 *
 * Every other file under `.github` is configuration for something else, such as an issue template
 * or a dependency bot, so a command one of them names is run by no job.
 */
export const CiRunDirectories = [Paths.github.workflows, Paths.github.actions] as const;
