import type { IWorkspace } from '../../../model/index.mts';

/**
 * Renders the module that declares `WorkspaceId`, in the layout Prettier gives it, so the text a
 * check compares is the text a formatted checkout holds.
 */
export const renderWorkspaceIds = (workspaces: readonly Pick<IWorkspace, 'key' | 'slug'>[]) =>
  [
    '/**',
    ' * Defines the identifier of every workspace the root manifest declares, each the',
    ' * slug of its key.',
    ' *',
    ' * The module is generated from the root manifest by the monorepo workspace and held',
    ' * to it by `yarn workspaces:check`, so a workspace added or renamed there is a',
    ' * compile error at every identifier written by hand until it is regenerated.',
    ' */',
    'export const WorkspaceId = Object.freeze({',
    ...workspaces
      .toSorted((first, second) => first.key.localeCompare(second.key, 'en'))
      .map(workspace => `  ${workspace.key}: '${workspace.slug}',`),
    '} as const);',
    '',
    '/**',
    ' * Defines one workspace the root manifest declares.',
    ' */',
    'export type WorkspaceId = (typeof WorkspaceId)[keyof typeof WorkspaceId];',
    '',
  ].join('\n');
