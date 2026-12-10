import { extname } from 'node:path';

/**
 * Defines the extensions of a TypeScript file, without the leading dot.
 */
export const TypeScriptExtensions = ['ts', 'tsx', 'mts', 'cts'] as const;

/**
 * Defines one of the {@link TypeScriptExtensions}.
 */
export type TypeScriptExtension = (typeof TypeScriptExtensions)[number];

/**
 * Defines the extensions of a JavaScript file, without the leading dot.
 */
export const JavaScriptExtensions = ['js', 'jsx', 'mjs', 'cjs'] as const;

export type JavaScriptExtension = (typeof JavaScriptExtensions)[number];

/**
 * Defines the extensions of a stylesheet, without the leading dot.
 */
export const StylesheetExtensions = ['css', 'scss', 'sass'] as const;

/**
 * Defines the extensions of a markdown file, without the leading dot.
 */
export const MarkdownExtensions = ['md', 'mdx', 'markdown'] as const;

const JsxExtensions = ['jsx', 'tsx'] as const;

const hasExtensionIn = <E extends string>(path: string, extensions: readonly E[]): boolean =>
  extensions.includes(extname(path).slice(1) as E);

/**
 * Reports whether a path names a TypeScript file, by {@link TypeScriptExtensions}.
 */
export const isTypeScriptPath = (path: string): boolean =>
  hasExtensionIn(path, TypeScriptExtensions);

/**
 * Reports whether a path names a TypeScript or JavaScript file.
 */
export const isScriptPath = (path: string): boolean =>
  isTypeScriptPath(path) || hasExtensionIn(path, JavaScriptExtensions);

/**
 * Reports whether a path names a file whose extension admits JSX, a `.jsx` or a `.tsx`.
 */
export const isJsxPath = (path: string): boolean => hasExtensionIn(path, JsxExtensions);

/**
 * Reports whether a path names a stylesheet, by {@link StylesheetExtensions}.
 */
export const isStylesheetPath = (path: string): boolean =>
  hasExtensionIn(path, StylesheetExtensions);

/**
 * Reports whether a path names a markdown file, by {@link MarkdownExtensions}.
 *
 * The extension matches in any case, as Prettier matches it.
 */
export const isMarkdownPath = (path: string): boolean =>
  hasExtensionIn(path.toLowerCase(), MarkdownExtensions);

/**
 * Defines the extensions the lint delta is handed a changed file for.
 */
export const LintableExtensions = [
  '.cjs',
  '.cts',
  '.js',
  '.json',
  '.jsonc',
  '.jsx',
  '.mjs',
  '.mts',
  '.ts',
  '.tsx',
  '.yaml',
  '.yml',
] as const;
