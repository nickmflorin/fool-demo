import type { WorkspaceType } from '../config/monorepo.mts';
import type { WorkspaceField } from '../model/package-json/index.mts';

import { definitionOf, SubtypePairs } from './taxonomy.mts';

/**
 * Describes what a package is and where it is headed, as the `workspace` field of its manifest
 * records it.
 */
export interface Classification {
  readonly category: WorkspaceType;
  readonly subtype: string;
  readonly targetName: string;
  readonly targetPath: string;
}

export interface ClassifiedPackage {
  readonly classification: Classification | null;
  readonly kind: string;
  readonly name: string;
  readonly path: string;
}

/**
 * Resolves a manifest's `workspace` field against the declared taxonomy.
 *
 * @param {WorkspaceField | undefined} field The field as the manifest holds it.
 * @param {string} manifestPath The manifest's repository-relative path, for the error message.
 *
 * @throws {Error} If the field names a pair the taxonomy does not declare.
 *
 * @returns {Classification | null} The classification, or null when the manifest declares none.
 */
export const classify = (
  field: undefined | WorkspaceField,
  manifestPath: string,
): Classification | null => {
  if (field === undefined) {
    return null;
  }
  if (definitionOf(field.type, field.subtype) === null) {
    throw new Error(
      `${manifestPath}: '${field.type}' admits no sub-type '${field.subtype}' (one of ` +
        `${SubtypePairs.join(', ')})`,
    );
  }
  return {
    category: field.type,
    subtype: field.subtype,
    targetName: field.target.name,
    targetPath: field.target.path,
  };
};

/**
 * Reports how far a classified package is from its target.
 *
 * @returns {string} The status, as the taxonomy table shows it.
 */
export const migrationStatus = (
  entry: ClassifiedPackage,
  classification: Classification,
): string => {
  if (entry.kind !== 'yarn workspace') {
    return 'Not yet a workspace';
  }
  const moves = entry.path !== classification.targetPath;
  const renames = entry.name !== classification.targetName;
  if (moves && renames) {
    return 'Moves and renames';
  }
  if (moves) {
    return 'Moves';
  }
  return renames ? 'Renames' : 'At target';
};

/**
 * Lists the classified yarn workspaces not yet at their target path under their target name.
 *
 * @returns {string[]} The pending workspace paths, in discovery order.
 */
export const pendingMigrations = (packages: readonly ClassifiedPackage[]): string[] =>
  packages.flatMap(entry =>
    entry.kind === 'yarn workspace' &&
    entry.classification !== null &&
    migrationStatus(entry, entry.classification) !== 'At target'
      ? [entry.path]
      : [],
  );

/**
 * Lists the yarn workspaces whose manifest declares no `workspace` classification.
 *
 * @returns {string[]} The unclassified workspace paths, in discovery order.
 */
export const unclassifiedWorkspaces = (packages: readonly ClassifiedPackage[]): string[] =>
  packages
    .filter(entry => entry.kind === 'yarn workspace' && entry.classification === null)
    .map(entry => entry.path);
