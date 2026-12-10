import type { DocumentKind } from './constants.mts';
import type { CoercedValue, FieldSpec } from './types.mts';
import type { PathPart } from '../formats/types.mts';

import { isList, isPlainObject } from '../guards.mts';

import { formatFieldPath } from './findings.mts';
import { Shapes } from './shapes.mts';

const IntegerText = /^-?\d+$/;

/**
 * Finds the schema spec of the field at a path in a document kind, or null where the path names no
 * field.
 */
export const fieldSpecAt = (kind: DocumentKind, parts: readonly PathPart[]): FieldSpec | null => {
  let spec: FieldSpec | undefined = Shapes[kind];
  for (const part of parts) {
    if (!spec) {
      return null;
    }
    if (part === '[]' || typeof part === 'number') {
      if (spec.type !== 'list') {
        return null;
      }
      spec = spec.items;
    } else {
      if (spec.type !== 'map') {
        return null;
      }
      spec = Object.hasOwn(spec.fields, part) ? spec.fields[part] : undefined;
    }
  }
  return spec ?? null;
};

/**
 * Builds the predicate that says which paths of a document kind the writer emits in flow style.
 */
export const flowPredicate =
  (kind: DocumentKind) =>
  (keyPath: readonly PathPart[]): boolean => {
    const spec = fieldSpecAt(kind, keyPath);
    return spec !== null && spec.flow === true;
  };

const orderNode = (value: unknown, spec: FieldSpec): unknown => {
  if (spec.type === 'list' && isList(value)) {
    return value.map(item => orderNode(item, spec.items));
  }
  if (spec.type === 'map' && isPlainObject(value)) {
    return Object.fromEntries([
      ...Object.entries(spec.fields)
        .filter(([key]) => Object.hasOwn(value, key) && value[key] !== undefined)
        .map(([key, fieldSpec]): [string, unknown] => [key, orderNode(value[key], fieldSpec)]),
      ...Object.keys(value)
        .filter(key => !Object.hasOwn(spec.fields, key) && value[key] !== undefined)
        .map((key): [string, unknown] => [key, value[key]]),
    ]);
  }
  return value;
};

/**
 * Orders a document's keys as its schema lists them, with unknown keys last.
 */
export const orderDocument = (kind: DocumentKind, document: unknown): unknown =>
  orderNode(document, Shapes[kind]);

const jsonValueOf = (raw: string, parts: readonly PathPart[]): CoercedValue => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { message: `${formatFieldPath(parts)} takes a JSON value`, ok: false };
  }
  return { ok: true, value };
};

/**
 * Coerces raw text into the value its field takes, or reports why it cannot.
 */
export const coerceFieldValue = (
  kind: DocumentKind,
  parts: readonly PathPart[],
  raw: string,
): CoercedValue => {
  const spec = fieldSpecAt(kind, parts);
  if (spec === null) {
    return { message: `no field ${formatFieldPath(parts)} in this schema`, ok: false };
  }
  if (raw === 'null' && spec.nullable) {
    return { ok: true, value: null };
  }
  switch (spec.type) {
    case 'boolean':
      return raw === 'true' || raw === 'false'
        ? { ok: true, value: raw === 'true' }
        : { message: `${raw} is not true or false`, ok: false };
    case 'integer':
      return IntegerText.test(raw)
        ? { ok: true, value: Number(raw) }
        : { message: `${raw} is not an integer`, ok: false };
    case 'list':
    case 'map':
    case 'open-map':
      return jsonValueOf(raw, parts);
    case 'string':
    case 'timestamp':
    case 'until':
      return { ok: true, value: raw };
  }
};
