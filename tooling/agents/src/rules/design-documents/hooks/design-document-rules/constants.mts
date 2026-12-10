/**
 * Defines the name of the per-machine file, at the root of the main checkout, that names further
 * directories holding design documents.
 */
export const LocalSettingsFile = 'design-documents.local.json';

/**
 * Defines the file extension a code block stands for when its tag names no programming language.
 */
export const UnknownExtension = '';

/**
 * Defines the tools whose calls write a file.
 */
export const WriteTool = Object.freeze({
  Edit: 'Edit',
  MultiEdit: 'MultiEdit',
  Write: 'Write',
} as const);

export type WriteTool = (typeof WriteTool)[keyof typeof WriteTool];
