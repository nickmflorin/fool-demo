import { GeneratedPageId, GeneratedPages } from './pages.mts';

/**
 * Defines the commands that regenerate the files the repository generates rather than holds by
 * hand.
 */
export const RegenerationCommand = Object.freeze({
  DocsIndex: 'yarn docs:index',
  GraphqlEnv: 'yarn workspace @larder/api-contract graphql:emit',
  GraphqlOperations: 'yarn workspace @larder/api-contract operations:emit',
  GraphqlSchema: 'yarn workspace api schema:emit',
  Install: 'yarn install',
  RulesBuild: 'yarn rules:build',
} as const);

/**
 * Defines one command that regenerates generated files, as {@link RegenerationCommand} lists them.
 */
export type RegenerationCommand = (typeof RegenerationCommand)[keyof typeof RegenerationCommand];

/**
 * Defines, for each {@link RegenerationCommand}, its place in the order owed commands run in and
 * the commands that always run after it.
 */
export const Regenerations = Object.freeze({
  [RegenerationCommand.DocsIndex]: { followers: [], order: 0 },
  [RegenerationCommand.GraphqlEnv]: { followers: [], order: 3 },
  [RegenerationCommand.GraphqlOperations]: { followers: [], order: 4 },
  [RegenerationCommand.GraphqlSchema]: {
    followers: [RegenerationCommand.GraphqlEnv, RegenerationCommand.GraphqlOperations],
    order: 2,
  },
  [RegenerationCommand.Install]: { followers: [], order: 1 },
  [RegenerationCommand.RulesBuild]: { followers: [], order: 5 },
} as const satisfies Record<
  RegenerationCommand,
  { readonly followers: readonly RegenerationCommand[]; readonly order: number }
>);

/**
 * Defines a file the repository generates rather than holds by hand, and the command that writes
 * it.
 */
export interface RegeneratedFile {
  readonly command: RegenerationCommand;
  /**
   * The glob, relative to the checkout root and matching dotfiles, of the paths the command writes.
   */
  readonly pattern: string;
}

/**
 * Defines the path of the yarn lockfile, relative to the checkout root.
 */
export const LockfilePath = 'yarn.lock';

/**
 * Defines every file the repository generates, each with the command that regenerates it.
 */
export const RegeneratedFiles = Object.freeze([
  { command: RegenerationCommand.Install, pattern: LockfilePath },
  { command: RegenerationCommand.RulesBuild, pattern: '.github/instructions/**' },
  { command: RegenerationCommand.RulesBuild, pattern: '.rule-cards/**' },
  {
    command: RegenerationCommand.DocsIndex,
    pattern: GeneratedPages.get(GeneratedPageId.CodebaseIndex).path,
  },
  {
    command: RegenerationCommand.GraphqlSchema,
    pattern: 'packages/api-contract/src/generated/schema.graphql',
  },
  {
    command: RegenerationCommand.GraphqlEnv,
    pattern: 'packages/api-contract/src/types/graphql-env.d.ts',
  },
  {
    command: RegenerationCommand.GraphqlOperations,
    pattern: 'packages/api-contract/src/generated/operations.ts',
  },
] as const satisfies readonly RegeneratedFile[]);
