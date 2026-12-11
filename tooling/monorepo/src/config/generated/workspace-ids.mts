/**
 * Defines the identifier of every workspace the root manifest declares, each the
 * slug of its key.
 *
 * The module is generated from the root manifest by the monorepo workspace and held
 * to it by `yarn workspaces:check`, so a workspace added or renamed there is a
 * compile error at every identifier written by hand until it is regenerated.
 */
export const WorkspaceId = Object.freeze({
  Api: 'api',
  Larder: 'larder',
  LarderNodeLib: 'larder-node-lib',
  LarderPantry: 'larder-pantry',
  LarderUnits: 'larder-units',
  ToolingAgents: 'tooling-agents',
  ToolingCspell: 'tooling-cspell',
  ToolingDocs: 'tooling-docs',
  ToolingEslint: 'tooling-eslint',
  ToolingGithub: 'tooling-github',
  ToolingLib: 'tooling-lib',
  ToolingMonorepo: 'tooling-monorepo',
  ToolingPrettier: 'tooling-prettier',
  ToolingScenario: 'tooling-scenario',
  ToolingTesting: 'tooling-testing',
  ToolingTsconfig: 'tooling-tsconfig',
} as const);

/**
 * Defines one workspace the root manifest declares.
 */
export type WorkspaceId = (typeof WorkspaceId)[keyof typeof WorkspaceId];
