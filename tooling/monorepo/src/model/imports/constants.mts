import ts from 'typescript';

import type { FileImports } from './types.mts';

import { JavaScriptExtensions, TypeScriptExtensions } from '../../config/extensions.mts';

/**
 * Defines the file suffixes, dot included, whose imports the graph reads.
 */
export const ResolvableExtensions = [...TypeScriptExtensions, ...JavaScriptExtensions].map(
  extension => `.${extension}`,
);

/**
 * Defines the imports of a file the graph does not read.
 */
export const NoImports: FileImports = { resolved: [], unresolved: [] };

/**
 * Defines the host the compiler reads `tsconfig` files through.
 *
 * It ignores unrecoverable config diagnostics, so an unreadable `tsconfig` falls back to the
 * compiler defaults instead of aborting the read.
 */
export const ConfigHost: ts.ParseConfigFileHost = {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic: () => undefined,
};
