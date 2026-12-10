import type { ManifestKind } from '@tooling/monorepo/config/workspaces';
import type { Classification } from '@tooling/monorepo/workspaces';

import type { Delivery } from './delivery.mts';

/**
 * Defines a manifest file discovery found, and the kind of package it identifies.
 */
export interface ManifestFile {
  readonly file: string;
  readonly kind: ManifestKind;
}

/**
 * Defines a package as the index lists it.
 */
export interface PackageEntry {
  readonly classification: Classification | null;
  /**
   * The way the package reaches its consumers, or null where it is not a package workspace.
   */
  readonly delivery: Delivery | null;
  readonly description: string | undefined;
  readonly kind: string;
  readonly manifest: string;
  readonly name: string;
  readonly path: string;
}
