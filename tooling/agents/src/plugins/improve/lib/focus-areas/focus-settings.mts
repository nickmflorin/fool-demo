import fs from 'node:fs';
import path from 'node:path';

import { readJsonFile } from '@tooling/lib/json-file';

import type {
  FocusDefinition,
  FocusDefinitionFile,
  FocusEntries,
  FocusSettings,
  SettingsFile,
  SettingsSource,
} from './types.mts';
import type { JsonParse, PathPart } from '../formats/types.mts';
import type { SettingsRoots } from '../git/types.mts';
import type { Finding } from '../schema/types.mts';

import { readYamlFile } from '../formats/yaml.mts';
import { isPlainObject } from '../guards.mts';
import { listYamlFiles } from '../ledger/paths.mts';
import { hasErrorFindings, makeFinding } from '../schema/findings.mts';
import { isFocusId } from '../schema/predicates.mts';
import { validateSettingsFocusEntry } from '../schema/validate-document.mts';

type SettingsFocusEntry = Partial<Pick<FocusDefinition, 'examples' | 'status' | 'triggers'>> &
  Pick<FocusDefinition, 'name' | 'not' | 'watch'>;

const CommittedRel = '.claude/settings.json';
const ByHand = 'fix the JSON by hand; improve never edits it';
const YamlByHand = 'fix the YAML by hand; improve never edits it';

/**
 * Defines the path of the developer's local settings file, relative to the checkout root.
 */
export const LocalSettingsRel = '.claude/settings.local.json';

export const CommittedFocusAreasRel = '.claude/improve/focus-areas';

export const NoFocusSettings: FocusSettings = { areas: [], findings: [], suppressed: [] };

const NoFocusEntries: FocusEntries = { areas: [], findings: [] };

export const FocusAreasPath = ['improve', 'focusAreas'] as const;

/**
 * Defines the path, within a settings file, of the list of focus areas the developer suppresses.
 */
export const SuppressedFocusAreasPath = ['improve', 'suppressedFocusAreas'] as const;

export const settingsFiles = ({
  checkout,
  workTree,
}: SettingsRoots): Record<SettingsSource, SettingsFile> => {
  const local = path.join(workTree, LocalSettingsRel);
  return {
    committed: { file: path.join(workTree, CommittedRel), rel: CommittedRel, source: 'committed' },
    'local-settings': {
      file: fs.existsSync(local) ? local : path.join(checkout, LocalSettingsRel),
      rel: LocalSettingsRel,
      source: 'local-settings',
    },
  };
};

const readSettingsJson = (file: string): JsonParse => {
  const { data, error } = readJsonFile(file);
  return error === undefined
    ? { ok: true, value: data }
    : { message: String(Reflect.get(Object(error.cause), 'message')), ok: false };
};

const ByHandBySource = {
  committed: ByHand,
  'committed-file': YamlByHand,
  'local-settings': ByHand,
} as const satisfies Record<FocusDefinitionFile['source'], string>;

const byHand = (target: FocusDefinitionFile): string => ByHandBySource[target.source];

interface SettingsFindingFacts {
  readonly code: string;
  readonly message: string;
  readonly parts: PathPart[];
}

const settingsFinding = (
  target: FocusDefinitionFile,
  { code, message, parts }: SettingsFindingFacts,
): Finding =>
  makeFinding({
    code,
    file: target.rel,
    kind: 'schema',
    message: `${message}; ${byHand(target)}`,
    parts,
    repairable: false,
  });

const isValidEntry = (
  findings: readonly Finding[],
  _value: unknown,
): _value is SettingsFocusEntry => !hasErrorFindings(findings);

const readFocusEntry = (
  target: FocusDefinitionFile,
  id: string,
  value: unknown,
  parts: PathPart[],
): FocusEntries => {
  if (!isFocusId(id)) {
    return {
      areas: [],
      findings: [
        settingsFinding(target, {
          code: 'settings-focus-id',
          message: `${id} is not a focus area id: kebab-case, 3 to 40 characters`,
          parts,
        }),
      ],
    };
  }
  const findings = validateSettingsFocusEntry(value, { file: target.rel, parts }).map(finding => ({
    ...finding,
    message: `${finding.message}; ${byHand(target)}`,
    repairable: false,
  }));
  if (!isValidEntry(findings, value)) {
    return { areas: [], findings };
  }
  const definition: FocusDefinition = {
    examples: value.examples ?? [],
    id,
    name: value.name,
    not: value.not,
    status: value.status ?? 'active',
    watch: value.watch,
    ...(value.triggers === undefined ? {} : { triggers: value.triggers }),
  };
  return {
    areas: [{ definition, file: target.file, id, rel: target.rel, source: target.source }],
    findings,
  };
};

const shapeFinding = (target: SettingsFile, parts: PathPart[], what: string): FocusEntries => ({
  areas: [],
  findings: [
    settingsFinding(target, {
      code: 'settings-shape',
      message: `${what} must be a JSON object`,
      parts,
    }),
  ],
});

const readSettingsFile = (target: SettingsFile): FocusEntries => {
  if (!fs.existsSync(target.file)) {
    return NoFocusEntries;
  }
  const read = readSettingsJson(target.file);
  if (!read.ok) {
    return {
      areas: [],
      findings: [
        settingsFinding(target, {
          code: 'settings-unparseable',
          message: `${target.rel} is not valid JSON (${read.message})`,
          parts: [],
        }),
      ],
    };
  }
  if (!isPlainObject(read.value)) {
    return shapeFinding(target, [], target.rel);
  }
  const improve = read.value.improve;
  if (improve === undefined) {
    return NoFocusEntries;
  }
  if (!isPlainObject(improve)) {
    return shapeFinding(target, ['improve'], 'improve');
  }
  const focusAreas = improve.focusAreas;
  if (focusAreas === undefined) {
    return NoFocusEntries;
  }
  if (!isPlainObject(focusAreas)) {
    return shapeFinding(target, [...FocusAreasPath], 'improve.focusAreas');
  }
  const entries = Object.entries(focusAreas).map(([id, value]) =>
    readFocusEntry(target, id, value, [...FocusAreasPath, id]),
  );
  return {
    areas: entries.flatMap(entry => entry.areas),
    findings: entries.flatMap(entry => entry.findings),
  };
};

export const committedFocusAreaFile = (workTree: string, id: string): FocusDefinitionFile => {
  const rel = `${CommittedFocusAreasRel}/${id}.yaml`;
  return { file: path.join(workTree, rel), rel, source: 'committed-file' };
};

const readFocusFile = (workTree: string, name: string): FocusEntries => {
  const id = path.basename(name, '.yaml');
  const target = committedFocusAreaFile(workTree, id);
  const read = readYamlFile(target.file);
  if (!read.parsed.ok) {
    return {
      areas: [],
      findings: [
        settingsFinding(target, {
          code: 'settings-unparseable',
          message: `${target.rel} is not valid YAML (${read.parsed.error.message})`,
          parts: [],
        }),
      ],
    };
  }
  if (!isPlainObject(read.parsed.value)) {
    return {
      areas: [],
      findings: [
        settingsFinding(target, {
          code: 'settings-shape',
          message: `${target.rel} must be a YAML mapping`,
          parts: [],
        }),
      ],
    };
  }
  return readFocusEntry(target, id, read.parsed.value, []);
};

const readFocusFiles = (workTree: string): FocusEntries => {
  const entries = listYamlFiles(path.join(workTree, CommittedFocusAreasRel)).map(name =>
    readFocusFile(workTree, name),
  );
  return {
    areas: entries.flatMap(entry => entry.areas),
    findings: entries.flatMap(entry => entry.findings),
  };
};

interface FocusIdList {
  readonly findings: readonly Finding[];
  readonly ids: readonly string[];
}

const NoFocusIds: FocusIdList = { findings: [], ids: [] };

export const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string');

const readFocusIdList = (
  target: SettingsFile,
  key: 'enabledFocusAreas' | 'suppressedFocusAreas',
): FocusIdList => {
  if (!fs.existsSync(target.file)) {
    return NoFocusIds;
  }
  const read = readSettingsJson(target.file);
  if (!read.ok || !isPlainObject(read.value)) {
    return NoFocusIds;
  }
  const improve = read.value.improve;
  if (!isPlainObject(improve)) {
    return NoFocusIds;
  }
  const ids = improve[key];
  if (ids === undefined) {
    return NoFocusIds;
  }
  if (!isStringArray(ids)) {
    return {
      findings: [
        settingsFinding(target, {
          code: 'settings-shape',
          message: `improve.${key} must be a JSON array of focus area ids`,
          parts: ['improve', key],
        }),
      ],
      ids: [],
    };
  }
  return { findings: [], ids };
};

export const readFocusSettings = (roots: SettingsRoots): FocusSettings => {
  const files = settingsFiles(roots);
  const committed = readSettingsFile(files.committed);
  const committedFiles = readFocusFiles(roots.workTree);
  const local = readSettingsFile(files['local-settings']);
  const enabled = readFocusIdList(files['local-settings'], 'enabledFocusAreas');
  const suppressed = readFocusIdList(files['local-settings'], 'suppressedFocusAreas');
  const enabledIds = new Set(enabled.ids);
  const gated = [...committed.areas, ...committedFiles.areas].map(area =>
    enabledIds.has(area.id)
      ? area
      : { ...area, definition: { ...area.definition, status: 'retired' as const } },
  );
  return {
    areas: [...gated, ...local.areas],
    findings: [
      ...committed.findings,
      ...committedFiles.findings,
      ...local.findings,
      ...enabled.findings,
      ...suppressed.findings,
    ],
    suppressed: suppressed.ids,
  };
};
