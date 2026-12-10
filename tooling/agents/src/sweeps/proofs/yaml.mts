import { isDeepStrictEqual } from 'node:util';

import { parseAllDocuments } from 'yaml';

import type { ProofInput } from './types.mts';

/**
 * Parses a YAML text into the value of each of its documents, and throws an `Error` joining the
 * parse errors of the first document that fails.
 */
export const yamlDocumentsOf = (text: string): unknown[] => {
  const documents = parseAllDocuments(text);
  const failing = documents.find(document => document.errors.length > 0);
  if (failing !== undefined) {
    throw new Error(failing.errors.map(error => error.message).join('; '));
  }
  return documents.map(document => {
    const value: unknown = document.toJS();
    return value;
  });
};

/**
 * Resolves why the rewritten YAML fails to match the original, or null where both parse equal.
 */
export const yamlProof = ({ afterText, beforeText }: ProofInput): null | string => {
  let before: unknown[];
  try {
    before = yamlDocumentsOf(beforeText);
  } catch (error) {
    return (
      `the original YAML does not parse: ` +
      `${error instanceof Error ? error.message : String(error)}`
    );
  }
  let after: unknown[];
  try {
    after = yamlDocumentsOf(afterText);
  } catch (error) {
    return (
      `the rewritten YAML does not parse: ` +
      `${error instanceof Error ? error.message : String(error)}`
    );
  }
  return isDeepStrictEqual(before, after) ? null : 'the parsed YAML differs';
};
