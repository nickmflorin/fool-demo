import type { LocalSettings } from './types.mts';

/**
 * Builds the dotted path of a key inside the object at a parent path, where an empty parent path is
 * the root.
 */
export const keyPathOf = (parent: string, key: string): string =>
  parent === '' ? key : `${parent}.${key}`;

/**
 * Narrows a loaded value to settings the conversion can read as plain data.
 */
export const isPlainSettings = (value: unknown): value is LocalSettings => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};
