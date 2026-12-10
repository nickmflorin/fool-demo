import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { CORE_SCHEMA, dump, load } from 'js-yaml';

import type {
  FlowPredicate,
  LayoutDoc,
  ParseError,
  ParseResult,
  PathPart,
  YamlFile,
} from './types.mts';

import { isPlainObject } from '../guards.mts';

import {
  fillLayoutWords,
  joinLayouts,
  layoutGroup,
  layoutIfBreak,
  layoutIndent,
  layoutLine,
  layoutSoftline,
  printLayout,
} from './yaml-layout.mts';

type Scalar = boolean | null | number | string;

interface EntryShape {
  readonly singleLine: boolean;
}

interface QuoteOptions {
  readonly quote: string;
}

const ScalarOptions = { lineWidth: -1, noRefs: true, schema: CORE_SCHEMA };
const FlowOptions = { ...ScalarOptions, flowLevel: 0 };
const UnsafeForBlock = /[\u0000-\u0008\u000b-\u001f\u007f﻿]/;
const QuotedScalar = /^(['"])([\s\S]*)\1$/;
const LineEndBackslash = /\\$/m;
const BreakableScalar = /[\n ]/;

const isScalar = (value: unknown): value is Scalar =>
  value === null || ['boolean', 'number', 'string'].includes(typeof value);

const thrownField = (error: unknown, key: string): unknown => Reflect.get(Object(error), key);

const yamlErrorOf = (error: unknown): ParseError => {
  const reason = thrownField(error, 'reason');
  const mark = thrownField(error, 'mark');
  return {
    column: isPlainObject(mark) ? Number(mark.column) + 1 : null,
    line: isPlainObject(mark) ? Number(mark.line) + 1 : null,
    message:
      typeof reason === 'string' && reason !== '' ? reason : String(thrownField(error, 'message')),
  };
};

/**
 * Parses YAML text, returning a failed result that carries the error's line and column rather than
 * throwing.
 */
export const parseYaml = (text: string): ParseResult => {
  try {
    return { ok: true, value: load(text, { json: false, schema: CORE_SCHEMA }) };
  } catch (error) {
    return { error: yamlErrorOf(error), ok: false };
  }
};

/**
 * Reads and parses a YAML file, reporting a file that cannot be read as a failed parse.
 */
export const readYamlFile = (file: string): YamlFile => {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return {
      exists: false,
      parsed: {
        error: {
          column: null,
          line: null,
          message: String(thrownField(error, 'message')),
        },
        ok: false,
      },
      text: null,
    };
  }
  return { exists: true, parsed: parseYaml(text), text };
};

const stripUndefined = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.filter((item: unknown) => item !== undefined).map(stripUndefined);
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, stripUndefined(item)]),
    );
  }
  return value;
};

const scalarText = (value: unknown): string => dump(value, ScalarOptions).replace(/\n$/, '');

const flowScalarText = (value: unknown): string =>
  dump([value], FlowOptions).replace(/\n$/, '').slice(1, -1);

const isSingleLine = (raw: string): boolean =>
  !LineEndBackslash.test(raw) && !BreakableScalar.test(raw);

const quotedDoc = (content: string, { quote }: QuoteOptions): LayoutDoc => [
  quote,
  fillLayoutWords(content),
  quote,
];

const scalarDoc = (raw: string): LayoutDoc => {
  const quoted = QuotedScalar.exec(raw);
  const quote = quoted?.at(1);
  const content = quoted?.at(2);
  if (quote === undefined || content === undefined) {
    return fillLayoutWords(raw);
  }
  if (quote === '"' || content.includes('\\')) {
    return quotedDoc(content, { quote });
  }
  if (content.includes('"')) {
    return quotedDoc(content, { quote: "'" });
  }
  if (content.includes("'")) {
    return quotedDoc(content.replaceAll("''", "'"), { quote: '"' });
  }
  return quotedDoc(content, { quote: "'" });
};

const isEmptyCollection = (value: unknown): boolean =>
  Array.isArray(value)
    ? value.length === 0
    : isPlainObject(value) && Object.keys(value).length === 0;

const entryDoc = (label: string, value: LayoutDoc, { singleLine }: EntryShape): LayoutDoc => {
  if (label === '-') {
    return ['- ', layoutIndent(value)];
  }
  if (singleLine) {
    return [label, ': ', value];
  }
  return layoutGroup([label, layoutIndent([':', layoutLine, value])]);
};

const flowCollection = (
  [open, close]: readonly [string, string],
  edge: LayoutDoc,
  items: readonly LayoutDoc[],
): LayoutDoc =>
  items.length === 0
    ? `${open}${close}`
    : layoutGroup([
        open,
        layoutIndent([
          edge,
          joinLayouts([',', layoutLine], items),
          layoutIfBreak({ broken: ',', flat: '' }),
        ]),
        edge,
        close,
      ]);

const flowDoc = (value: unknown): LayoutDoc => {
  if (Array.isArray(value)) {
    return flowCollection(['[', ']'], layoutSoftline, value.map(flowDoc));
  }
  if (isPlainObject(value)) {
    return flowCollection(
      ['{', '}'],
      layoutLine,
      Object.entries(value).map(([key, item]) =>
        entryDoc(flowScalarText(key), flowDoc(item), {
          singleLine: isScalar(item) ? isSingleLine(flowScalarText(item)) : isEmptyCollection(item),
        }),
      ),
    );
  }
  return scalarDoc(flowScalarText(value));
};

const render = (doc: LayoutDoc, column: number): string[] =>
  `${' '.repeat(column)}${printLayout(doc, column)}`.split('\n');

const isBlockString = (value: string): boolean =>
  value.includes('\n') && !UnsafeForBlock.test(value) && !value.includes('\r');

const blockString = (
  value: string,
  column: number,
): { readonly header: string; readonly lines: string[] } => {
  let chomp = '-';
  let body = value;
  if (value.endsWith('\n\n')) {
    chomp = '+';
    body = value.slice(0, -1);
  } else if (value.endsWith('\n')) {
    chomp = '';
    body = value.slice(0, -1);
  }
  const bodyLines = body.split('\n');
  const firstContent = bodyLines.find(bodyLine => bodyLine.length > 0) ?? '';
  const indicator = firstContent.startsWith(' ') ? '2' : '';
  const pad = ' '.repeat(column);
  return {
    header: `|${indicator}${chomp}`,
    lines: bodyLines.map(bodyLine => (bodyLine.length === 0 ? '' : `${pad}${bodyLine}`)),
  };
};

const readsBackAsBlock = (value: string): boolean => {
  const probe = blockString(value, 2);
  const parsed = parseYaml(`v: ${probe.header}\n${probe.lines.join('\n')}\n`);
  return parsed.ok && isPlainObject(parsed.value) && parsed.value.v === value;
};

const headOf = (label: string, column: number): string =>
  `${' '.repeat(column)}${label === '-' ? '-' : `${label}:`}`;

const isFlowableList = (items: readonly unknown[]): boolean =>
  items.every(item => isScalar(item) && !(typeof item === 'string' && isBlockString(item)));

const emitScalar = (label: string, value: Scalar, column: number): string[] => {
  const head = headOf(label, column);
  if (typeof value === 'string' && isBlockString(value) && readsBackAsBlock(value)) {
    const block = blockString(value, column + 2);
    return [`${head} ${block.header}`, ...block.lines];
  }
  const raw = scalarText(value);
  return raw.includes('\n')
    ? [`${head} ${raw}`]
    : render(entryDoc(label, scalarDoc(raw), { singleLine: isSingleLine(raw) }), column);
};

const emitEntry = (
  label: string,
  value: unknown,
  column: number,
  keyPath: readonly PathPart[],
  flowAt: FlowPredicate,
): string[] => {
  if (isScalar(value)) {
    return emitScalar(label, value, column);
  }
  const head = headOf(label, column);
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return [`${head} []`];
    }
    if (flowAt(keyPath) && isFlowableList(value)) {
      return render(entryDoc(label, flowDoc(value), { singleLine: false }), column);
    }
    return [head, ...emitSequence(value, column + 2, keyPath, flowAt)];
  }
  if (!isPlainObject(value)) {
    throw new TypeError(
      `a ledger document holds only mappings, lists and scalars, not ${typeof value}`,
    );
  }
  if (Object.keys(value).length === 0) {
    return [`${head} {}`];
  }
  if (flowAt(keyPath)) {
    return render(entryDoc(label, flowDoc(value), { singleLine: false }), column);
  }
  if (label === '-') {
    return emitMapping(value, column + 2, keyPath, flowAt).map((line, index) =>
      index === 0 ? `${head} ${line.slice(column + 2)}` : line,
    );
  }
  return [head, ...emitMapping(value, column + 2, keyPath, flowAt)];
};

const emitSequence = (
  items: readonly unknown[],
  column: number,
  keyPath: readonly PathPart[],
  flowAt: FlowPredicate,
): string[] => items.flatMap(item => emitEntry('-', item, column, [...keyPath, '[]'], flowAt));

const emitMapping = (
  object: Record<string, unknown>,
  column: number,
  keyPath: readonly PathPart[],
  flowAt: FlowPredicate,
): string[] =>
  Object.entries(object).flatMap(([key, value]) =>
    emitEntry(scalarText(key), value, column, [...keyPath, key], flowAt),
  );

/**
 * Serializes a ledger document to YAML text, throwing where the text would not read back as the
 * document.
 */
export const stringifyYaml = (document: unknown, flowAt: FlowPredicate = () => false): string => {
  const value = stripUndefined(document);
  if (!isPlainObject(value)) {
    throw new TypeError('a ledger document must be a mapping');
  }
  const text = `${emitMapping(value, 0, [], flowAt).join('\n')}\n`;
  const reparsed = parseYaml(text);
  if (!reparsed.ok || !isDeepStrictEqual(reparsed.value, value)) {
    throw new Error('the serialized document does not read back as written');
  }
  return text;
};

/**
 * Writes a file so that a reader sees either the previous content or the new, never a partial one.
 */
export const writeFileAtomic = (file: string, text: string): void => {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const temporary = path.join(
    dir,
    `.${path.basename(file)}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`,
  );
  try {
    fs.writeFileSync(temporary, text, { flag: 'wx' });
    fs.renameSync(temporary, file);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
};
