import type { IPackageJsonDependents } from './types.mts';

import { WorkspaceDependentsSchema } from '../../workspaces/taxonomy.mts';

import { PackageJsonDeclaration } from './declaration.mts';
import { WorkspacePartSchema } from './schemas.mts';

/**
 * Describes a workspace manifest's `workspace.dependents`, the workspaces allowed to depend on it.
 *
 * An invalid value is spelled as JSON, so a list written as the string `"@tooling/agents"` is
 * reported as exactly that rather than as the list it resembles.
 */
export class PackageJsonDependents
  extends PackageJsonDeclaration<readonly string[]>
  implements IPackageJsonDependents
{
  protected memberOf(raw: unknown): null | readonly string[] {
    const parsed = WorkspaceDependentsSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }

  protected spelled(raw: unknown): string {
    return JSON.stringify(raw);
  }

  public static select(this: void, manifest: unknown): unknown {
    return WorkspacePartSchema.parse(manifest).workspace.dependents;
  }
}
