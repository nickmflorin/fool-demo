import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseYaml } from '../formats/yaml.mts';
import { isPlainObject } from '../guards.mts';

import { formatTimestamp } from './ledger.mts';

const TemplatesDir = path.join(
  path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url)))),
  'templates',
);
const Placeholder = /^\{\{([a-zA-Z]+)\}\}$/;

const fill = (value: unknown, values: Readonly<Record<string, unknown>>): unknown => {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => fill(item, values));
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fill(item, values)]),
    );
  }
  if (typeof value === 'string') {
    const key = Placeholder.exec(value)?.at(1);
    if (key !== undefined && Object.hasOwn(values, key)) {
      return values[key];
    }
  }
  return value;
};

type TemplateEntries = Readonly<Record<string, unknown>>;

interface RenderTemplateOptions {
  readonly overrides?: TemplateEntries;
  readonly values: TemplateEntries;
}

interface DefaultFocusOptions {
  readonly now: Date;
  readonly overrides?: TemplateEntries;
  readonly values?: TemplateEntries;
}

export const renderTemplate = (
  name: string,
  { overrides = {}, values }: RenderTemplateOptions,
): Record<string, unknown> => {
  const parsed = parseYaml(fs.readFileSync(path.join(TemplatesDir, name), 'utf8'));
  if (!parsed.ok) {
    throw new Error(`the plugin template ${name} does not parse: ${parsed.error.message}`);
  }
  const document = fill(parsed.value, values);
  if (!isPlainObject(document)) {
    throw new TypeError(`the plugin template ${name} is not a mapping`);
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) {
      document[key] = value;
    }
  }
  return document;
};

export const defaultConfig = (now: Date): Record<string, unknown> =>
  renderTemplate('config.yaml', { values: { created: formatTimestamp(now) } });

export const defaultFocus = (
  id: string,
  { now, overrides = {}, values = {} }: DefaultFocusOptions,
): Record<string, unknown> =>
  renderTemplate('focus.yaml', {
    overrides,
    values: { created: formatTimestamp(now), id, name: id, ...values },
  });
