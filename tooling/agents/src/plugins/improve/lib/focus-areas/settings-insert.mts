import { isDeepStrictEqual } from 'node:util';

import type { SettingsEntry } from './types.mts';

import { parseJson } from '../formats/json.mts';
import { isPlainObject } from '../guards.mts';

import { isStringArray } from './focus-settings.mts';

type JsonFragment = JsonObjectFragment | readonly string[] | string;

interface JsonObjectFragment {
  readonly members: readonly (readonly [string, JsonFragment | undefined])[];
}

interface JsonSpan {
  readonly end: number;
  readonly members: readonly JsonMember[];
  readonly start: number;
}

interface JsonMember {
  readonly key: string;
  readonly value: JsonSpan;
}

interface Layout {
  readonly eol: string;
  readonly text: string;
  readonly unit: string;
}

interface ValuePlace {
  readonly layout: Layout;
  readonly level: number;
  readonly used: number;
}

interface MemberPlace {
  readonly layout: Layout;
  readonly level: number;
  readonly trailing: string;
}

interface InsertedMember {
  readonly key: string;
  readonly layout: Layout;
  readonly level: number;
  readonly value: JsonFragment;
}

interface InsertSettingsFocusAreaOptions {
  readonly entry: SettingsEntry;
  readonly id: string;
  readonly rel: string;
}

interface ReplacedValue {
  readonly layout: Layout;
  readonly level: number;
  readonly value: JsonFragment;
}

interface ReplaceSuppressedFocusAreasOptions {
  readonly ids: readonly string[];
  readonly rel: string;
}

type InsertedSettings =
  | { readonly message: string; readonly ok: false; readonly text?: never }
  | { readonly message?: never; readonly ok: true; readonly text: string };

type ParsedImprove =
  | { readonly improve: Record<string, unknown>; readonly message?: never; readonly ok: true }
  | { readonly improve?: never; readonly message: string; readonly ok: false };

const PrintWidth = 100;
const SettingsEntryKeys = ['name', 'watch', 'not', 'examples'] as const;
const WhitespaceCharacter = /\s/;
const LiteralStop = /[\s,\]}]/;
const FirstIndent = /^([ \t]+)\S/m;

const skipWhitespace = (text: string, index: number): number => {
  let next = index;
  while (next < text.length && WhitespaceCharacter.test(text.charAt(next))) {
    next += 1;
  }
  return next;
};

const stringEnd = (text: string, start: number): number => {
  let index = start + 1;
  while (text.charAt(index) !== '"') {
    index += text.charAt(index) === '\\' ? 2 : 1;
  }
  return index + 1;
};

const scanValue = (text: string, start: number): JsonSpan => {
  const opener = text.charAt(start);
  if (opener === '{' || opener === '[') {
    return scanCollection(text, start, opener === '{');
  }
  if (opener === '"') {
    return { end: stringEnd(text, start), members: [], start };
  }
  let end = start;
  while (end < text.length && !LiteralStop.test(text.charAt(end))) {
    end += 1;
  }
  return { end, members: [], start };
};

const scanCollection = (text: string, start: number, keyed: boolean): JsonSpan => {
  const close = keyed ? '}' : ']';
  const members: JsonMember[] = [];
  let index = skipWhitespace(text, start + 1);
  while (text.charAt(index) !== close) {
    let key = '';
    if (keyed) {
      const keyEnd = stringEnd(text, index);
      key = String(JSON.parse(text.slice(index, keyEnd)));
      index = skipWhitespace(text, skipWhitespace(text, keyEnd) + 1);
    }

    const value = scanValue(text, index);
    members.push({ key, value });
    index = skipWhitespace(text, value.end);
    if (text.charAt(index) === ',') {
      index = skipWhitespace(text, index + 1);
    }
  }
  return { end: index + 1, members, start };
};

const isStringList = (value: JsonFragment): value is readonly string[] => Array.isArray(value);

const valueText = (value: JsonFragment, { layout, level, used }: ValuePlace): string => {
  const indent = (depth: number): string => layout.unit.repeat(depth);
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (isStringList(value)) {
    const items = value.map(item => JSON.stringify(item));
    const flat = `[${items.join(', ')}]`;
    if (used + flat.length <= PrintWidth) {
      return flat;
    }
    const itemLines = items.map(item => `${indent(level + 1)}${item}`);
    return `[${layout.eol}${itemLines.join(`,${layout.eol}`)}${layout.eol}${indent(level)}]`;
  }
  const entries = value.members.filter(
    (pair): pair is readonly [string, JsonFragment] => pair[1] !== undefined,
  );
  const lines = entries.map(([key, item], index) => {
    const trailing = index < entries.length - 1 ? ',' : '';
    return `${indent(level + 1)}${memberText(key, item, { layout, level: level + 1, trailing })}`;
  });
  return `{${layout.eol}${lines.join(layout.eol)}${layout.eol}${indent(level)}}`;
};

const memberText = (
  key: string,
  value: JsonFragment,
  { layout, level, trailing }: MemberPlace,
): string => {
  const head = `${JSON.stringify(key)}: `;
  const used = layout.unit.length * level + head.length + trailing.length;
  return `${head}${valueText(value, { layout, level, used })}${trailing}`;
};

const insertMember = (object: JsonSpan, { key, layout, level, value }: InsertedMember): string => {
  const rendered = memberText(key, value, { layout, level, trailing: '' });
  const member = `${layout.unit.repeat(level)}${rendered}`;
  const last = object.members.at(-1);
  if (last === undefined) {
    const before = layout.text.slice(0, object.start + 1);
    const close = `${layout.eol}${layout.unit.repeat(level - 1)}`;
    return `${before}${layout.eol}${member}${close}${layout.text.slice(object.end - 1)}`;
  }
  const head = layout.text.slice(0, last.value.end);
  return `${head},${layout.eol}${member}${layout.text.slice(last.value.end)}`;
};

const valueAt = (value: unknown, keys: readonly string[]): unknown =>
  keys.reduce<unknown>((node, key) => Reflect.get(Object(node), key), value);

const memberNamed = (object: JsonSpan | undefined, key: string): JsonSpan | undefined =>
  object?.members.find(member => member.key === key)?.value;

const parseImprove = (text: string, rel: string): ParsedImprove => {
  const parsed = parseJson(text);
  if (!parsed.ok) {
    return { message: `${rel} is not valid JSON (${parsed.message})`, ok: false };
  }
  if (!isPlainObject(parsed.value)) {
    return { message: `${rel} is not a JSON object`, ok: false };
  }
  const improve = parsed.value.improve ?? {};
  if (!isPlainObject(improve)) {
    return { message: `improve in ${rel} is not a JSON object`, ok: false };
  }
  return { improve, ok: true };
};

const layoutOf = (text: string): Layout => ({
  eol: text.includes('\r\n') ? '\r\n' : '\n',
  text,
  unit: FirstIndent.exec(text)?.at(1) ?? '  ',
});

const replaceValue = (span: JsonSpan, { layout, level, value }: ReplacedValue): string => {
  const used = span.start - (layout.text.lastIndexOf('\n', span.start - 1) + 1);
  const rendered = valueText(value, { layout, level, used });
  return `${layout.text.slice(0, span.start)}${rendered}${layout.text.slice(span.end)}`;
};

/**
 * Replaces the suppressed focus area list in the text of a local settings file, changing only the
 * list's own span, and fails with the reason where the result would not parse back to the given
 * list.
 *
 * The file belongs to the developer, so rewriting it whole would reformat it and could lose its
 * other content.
 */
export const replaceSuppressedFocusAreas = (
  text: string,
  { ids, rel }: ReplaceSuppressedFocusAreasOptions,
): InsertedSettings => {
  const parsed = parseImprove(text, rel);
  if (!parsed.ok) {
    return { message: parsed.message, ok: false };
  }
  const current = parsed.improve.suppressedFocusAreas;
  if (current !== undefined && !isStringArray(current)) {
    return {
      message: `improve.suppressedFocusAreas in ${rel} is not a JSON array of focus area ids`,
      ok: false,
    };
  }
  const layout = layoutOf(text);
  const root = scanValue(text, skipWhitespace(text, 0));
  const improveSpan = memberNamed(root, 'improve');
  const listSpan = memberNamed(improveSpan, 'suppressedFocusAreas');
  const written =
    improveSpan === undefined
      ? insertMember(root, {
          key: 'improve',
          layout,
          level: 1,
          value: { members: [['suppressedFocusAreas', ids]] },
        })
      : listSpan === undefined
        ? insertMember(improveSpan, { key: 'suppressedFocusAreas', layout, level: 2, value: ids })
        : replaceValue(listSpan, { layout, level: 2, value: ids });
  const readBack = parseJson(written);
  const listed = readBack.ok
    ? valueAt(readBack.value, ['improve', 'suppressedFocusAreas'])
    : undefined;
  if (!isDeepStrictEqual(listed, [...ids])) {
    return { message: `${rel} could not take the list without changing its meaning`, ok: false };
  }
  return { ok: true, text: written };
};

export const insertSettingsFocusArea = (
  text: string,
  { entry, id, rel }: InsertSettingsFocusAreaOptions,
): InsertedSettings => {
  const parsed = parseImprove(text, rel);
  if (!parsed.ok) {
    return { message: parsed.message, ok: false };
  }
  const focusAreas = parsed.improve.focusAreas ?? {};
  if (!isPlainObject(focusAreas)) {
    return { message: `improve.focusAreas in ${rel} is not a JSON object`, ok: false };
  }
  if (Object.hasOwn(focusAreas, id)) {
    return { message: `the focus area ${id} already exists in ${rel}`, ok: false };
  }
  const layout = layoutOf(text);
  const root = scanValue(text, skipWhitespace(text, 0));
  const improveSpan = memberNamed(root, 'improve');
  const focusSpan = memberNamed(improveSpan, 'focusAreas');
  const entryFragment: JsonObjectFragment = {
    members: SettingsEntryKeys.map(key => [key, entry[key]]),
  };
  const areasFragment: JsonObjectFragment = { members: [[id, entryFragment]] };
  const inserted =
    improveSpan === undefined
      ? insertMember(root, {
          key: 'improve',
          layout,
          level: 1,
          value: { members: [['focusAreas', areasFragment]] },
        })
      : focusSpan === undefined
        ? insertMember(improveSpan, { key: 'focusAreas', layout, level: 2, value: areasFragment })
        : insertMember(focusSpan, { key: id, layout, level: 3, value: entryFragment });
  const written = parseJson(inserted);
  const readBack = written.ok ? valueAt(written.value, ['improve', 'focusAreas', id]) : undefined;
  if (!isDeepStrictEqual(readBack, JSON.parse(JSON.stringify(entry)))) {
    return { message: `${rel} could not take the entry without changing its meaning`, ok: false };
  }
  return { ok: true, text: inserted };
};
