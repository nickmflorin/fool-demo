import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { TechStackSourceKind } from './constants.mts';

import { CatalogFile, TechStackVersionErrorCode } from './constants.mts';

/**
 * Defines the configuration of a {@link TechStackVersionError}, with the fields each error
 * code needs.
 */
export type TechStackVersionErrorConfig = ToolingErrorConfig &
  (
    | {
        readonly code: typeof TechStackVersionErrorCode.UndeclaredCatalogEntry;
        readonly dependency: string;
        readonly kind?: never;
        readonly path?: never;
        readonly reference: string;
        readonly specifier?: never;
      }
    | {
        readonly code: typeof TechStackVersionErrorCode.UndeclaredDependency;
        readonly dependency: string;
        readonly kind?: never;
        readonly path: string;
        readonly reference?: never;
        readonly specifier?: never;
      }
    | {
        readonly code: typeof TechStackVersionErrorCode.UndeclaredVersion;
        readonly dependency?: never;
        readonly kind: TechStackSourceKind;
        readonly path: string;
        readonly reference?: never;
        readonly specifier?: never;
      }
    | {
        readonly code: typeof TechStackVersionErrorCode.UnversionedSpecifier;
        readonly dependency?: never;
        readonly kind?: never;
        readonly path?: never;
        readonly reference?: never;
        readonly specifier: string;
      }
  );

const messageOf = (config: TechStackVersionErrorConfig): string => {
  switch (config.code) {
    case TechStackVersionErrorCode.UndeclaredCatalogEntry:
      return `The ${config.reference} catalog in ${CatalogFile} declares no ${config.dependency}.`;
    case TechStackVersionErrorCode.UndeclaredDependency:
      return `${config.path} declares no dependency on ${config.dependency}.`;
    case TechStackVersionErrorCode.UndeclaredVersion:
      return `${config.path} declares no ${config.kind} version.`;
    case TechStackVersionErrorCode.UnversionedSpecifier:
      return `The specifier "${config.specifier}" carries no version number.`;
  }
};

/**
 * Thrown when a stack entry's version cannot be read from the source that should declare it, or a
 * specifier carries no version number.
 */
export class TechStackVersionError extends ToolingError<TechStackVersionErrorConfig> {
  public get code(): TechStackVersionErrorCode {
    return this.config.code;
  }

  protected describe(): string {
    return messageOf(this.config);
  }
}
