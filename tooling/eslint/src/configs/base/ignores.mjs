/**
 * Defines the single global ignore surface, declared once at the head of the composed configuration
 * as a config object carrying only an 'ignores' key.
 *
 * Every entry is repository-wide rather than workspace-specific, and that is a constraint rather
 * than a convention. Flat config resolves an 'ignores' pattern against the base path of the config
 * file declaring it: the repository root for the root config, the workspace directory for a
 * workspace's own. A workspace-anchored pattern such as 'services/api/src/migrations' therefore
 * matches nothing when that workspace lints itself, and is redundant at the root, which already
 * ignores every workspace wholesale. Anything scoped to one workspace belongs in that workspace's
 * eslint.config.mjs, written relative to the workspace, and never here.
 *
 * No product or tooling source directory is ever ignored, and an ignore entry is never a way to
 * dodge a rule on such code.
 *
 * @type {string[]}
 */
export default [
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/htmlcov/**',
  '**/.yarn/**',
  '**/.cache/**',
  /* Each worktree is a full checkout of its own branch, linted from inside it. */
  '**/.claude/worktrees/**',
  '**/.intlayer/**',
  '**/.react-router/**',
  '**/storybook-static/**',
  '**/*.d.ts',
  '**/.venv/**',
  '**/venv/**',
  '**/__pycache__/**',
  '**/*.md',
  '**/*.mdx',
  '**/*.css',
  '**/*.scss',
  '**/package.json',
  '**/yarn.lock',
  '**/.env',
  '**/.env.*',
  '**/*.sh',
  '**/*.sql',
  '**/*.csv',
  '**/*.py',
  '**/*.toml',
  '**/*.ico',
  '**/*.png',
  '**/*.jpg',
  '**/*.jpeg',
  '**/*.gif',
  '**/*.webp',
  '**/*.svg',
  '**/.eslintcache',
  '**/.eslintcache.*',
  'context-budget.ledger.yaml',
];
