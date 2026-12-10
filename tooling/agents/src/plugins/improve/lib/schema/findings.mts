import { createHash } from 'node:crypto';

import type { DocumentKind } from './constants.mts';
import type { Finding, FindingInput } from './types.mts';
import type { ParseError, PathPart } from '../formats/types.mts';

import { FindingKind, Severity } from './constants.mts';

/**
 * Formats a field path as dotted keys with bracketed list indexes.
 */
export const formatFieldPath = (parts: readonly PathPart[]): string =>
  parts.reduce<string>(
    (out, part) =>
      typeof part === 'number' ? `${out}[${part}]` : out === '' ? String(part) : `${out}.${part}`,
    '',
  );

/**
 * Derives the stable id of a finding from its file, its field path and its code.
 */
export const findingId = (file: string, fieldPath: string, code: string): string =>
  createHash('sha1').update(`${file}\u0000${fieldPath}\u0000${code}`).digest('hex').slice(0, 8);

/**
 * Builds a finding from its facts, filling in its field path, its id and a default severity of
 * error.
 */
export const makeFinding = ({
  code,
  file,
  kind,
  message,
  parts = [],
  severity = Severity.Error,
  ...rest
}: FindingInput): Finding => {
  const field = formatFieldPath(parts);
  return {
    code,
    field,
    file,
    id: findingId(file, field, code),
    kind,
    message,
    parts,
    severity,
    ...rest,
  };
};

export const unparseableFinding = (
  file: string,
  error: ParseError,
  docKind: DocumentKind,
): Finding => {
  const position = error.line ? ` at line ${error.line}, column ${error.column}` : '';
  return makeFinding({
    code: 'unparseable',
    column: error.column,
    docKind,
    file,
    hasDefault: false,
    inList: false,
    kind: FindingKind.Unparseable,
    line: error.line,
    message: `the YAML does not parse${position}: ${error.message}`,
    nullable: false,
    required: true,
  });
};

export const hasErrorFindings = (findings: readonly Finding[]): boolean =>
  findings.some(finding => finding.severity === Severity.Error);
