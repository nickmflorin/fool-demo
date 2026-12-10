import { relative, sep } from 'node:path';

/**
 * Computes the relative path between two paths, written with forward slashes.
 *
 * Node's `relative` returns backslash-separated paths on Windows, so the separators are rewritten
 * to the POSIX form.
 *
 * @param {string} from The path the result is relative to.
 * @param {string} to The path the result leads to.
 *
 * @returns {string} The relative path, forward-slash separated.
 */
export const posixRelative = (from, to) => relative(from, to).split(sep).join('/');
