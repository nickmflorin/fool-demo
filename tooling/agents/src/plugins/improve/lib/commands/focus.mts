import fs from 'node:fs';

import type { Args, CommandResult, OpenedLedger } from '../cli/types.mts';
import type {
  FocusSettings,
  FocusSource,
  SettingsEntry,
  SettingsFile,
} from '../focus-areas/types.mts';
import type { Ledger, ObservationEntry, UsableArea } from '../ledger/types.mts';

import {
  briefLine,
  byUpdatedDescending,
  defineCommand,
  moveDocument,
  noExtraPositionals,
  open,
  positional,
  refuse,
  repeatedOption,
  requiredOption,
  save,
  stringOption,
  succeed,
  summarizeObservation,
  usableArea,
  withSkipped,
} from '../cli/command.mts';
import { committedFocusAreaFile, settingsFiles } from '../focus-areas/focus-settings.mts';
import {
  insertSettingsFocusArea,
  replaceSuppressedFocusAreas,
} from '../focus-areas/settings-insert.mts';
import { stringifyYaml, writeFileAtomic } from '../formats/yaml.mts';
import { isOneOf } from '../guards.mts';
import {
  areaDefinition,
  deriveStatus,
  findArea,
  formatTimestamp,
  isUsable,
  isUsableArea,
} from '../ledger/ledger.mts';
import { focusConfigPath, observationPath, observationsDir, relativeTo } from '../ledger/paths.mts';
import { defaultFocus } from '../ledger/templates.mts';
import { flowPredicate } from '../schema/fields.mts';
import { hasErrorFindings } from '../schema/findings.mts';
import { isFocusId } from '../schema/predicates.mts';
import { validateSettingsFocusEntry } from '../schema/validate-document.mts';

type FocusSubcommand = (args: Args, opened: OpenedLedger, now: Date) => CommandResult;

type LedgerUsableArea = Extract<UsableArea, { readonly source: 'ledger' }>;

const FocusScopes = ['ledger', 'local', 'committed'] as const;

const DefinitionKeys = ['id', 'name', 'watch', 'not', 'examples', 'status'];

interface ByHandHint {
  readonly json: string;
  readonly yaml: string;
}

const MergeHint: ByHandHint = { json: 'merge it by hand', yaml: 'merge it by hand' };

export const booleans = ['force', 'clear-examples'];

export const help = [
  {
    prints:
      'id, name, status, open count and source (`committed`, `committed-file`, `local-settings` ' +
      'or `ledger`) per focus area, followed by `suppressed` for an area ' +
      '`improve.suppressedFocusAreas` suppresses',
    section: 'Focus Areas',
    usage: 'focus list',
    writes: 'Nothing',
  },
  {
    prints:
      '`suppressed <id> in <path>`, or `<id> is already suppressed in <path>; nothing written`',
    section: 'Focus Areas',
    usage: 'focus suppress <id>',
    writes:
      'Adds the id to `improve.suppressedFocusAreas` in `.claude/settings.local.json`, creating ' +
      'the key or the file, and leaving every other byte unchanged. A suppressed area still ' +
      'records its candidates, but the Stop hook marks them raised without saying anything, and ' +
      '`/improve:handle` does not ask about them. Refuses an unknown id and an area that is not ' +
      'active or enabled',
  },
  {
    prints: '`unsuppressed <id> in <path>`, or `<id> is not suppressed in <path>; nothing written`',
    section: 'Focus Areas',
    usage: 'focus unsuppress <id>',
    writes:
      'Removes the id from `improve.suppressedFocusAreas` in `.claude/settings.local.json`, ' +
      'leaving every other byte unchanged. Refuses an id that is neither listed nor a focus area',
  },
  {
    prints: 'The definition and its source, and its observations in brief',
    section: 'Focus Areas',
    usage: 'focus show <id>',
    writes: 'Nothing',
  },
  {
    prints: 'The path',
    section: 'Focus Areas',
    usage:
      'focus new <id> --name <text> --watch <text> --not <text> [--example <text>]... [--scope ' +
      'ledger|local|committed]',
    writes:
      'Under `--scope ledger` (the default), `focus-areas/<id>/config.yaml` from the template, ' +
      'and `observations/`, refusing an existing ledger id. Under `local`, the entry under ' +
      '`improve.focusAreas` of `.claude/settings.local.json`, inserting only the new entry, at ' +
      'the indent and line endings the file already uses, and leaving every other byte ' +
      'unchanged, refusing, writing nothing, a file that is not a JSON object and an id the file ' +
      'already holds. Under `committed`, the new file `.claude/improve/focus-areas/<id>.yaml`, ' +
      'refusing, writing nothing, an id that already has a file or that `.claude/settings.json` ' +
      'already defines. `edit`, `retire` and `merge` refuse an area a settings file or a ' +
      'committed YAML file defines',
  },
  {
    prints: 'The path',
    section: 'Focus Areas',
    usage:
      'focus edit <id> [--name <text>] [--watch <text>] [--not <text>] [--example <text>]... ' +
      '[--clear-examples]',
    writes:
      'The config; `--clear-examples` empties the examples before any `--example` is appended',
  },
  {
    prints: 'The count left',
    section: 'Focus Areas',
    usage: 'focus retire <id> [--force]',
    writes:
      '`status: retired`; refuses while any observation is `open`, `logged` or `handled` unless ' +
      '`--force`, which leaves them in place',
  },
  {
    prints: 'The moved ids',
    section: 'Focus Areas',
    usage: 'focus merge <a> <b> --into <id>',
    writes:
      "Moves every observation of `a` and `b` into `<id>` (creating it from `a`'s config when it " +
      'does not exist), rewrites their `focus`, retires `a` and `b`; refuses while either holds ' +
      'a corrupted observation',
  },
];

const observationsOf = (ledger: Ledger, id: string): ObservationEntry[] =>
  ledger.observations.filter(entry => entry.context.dir === id);

const HintFormats = {
  committed: 'json',
  'committed-file': 'yaml',
  'local-settings': 'json',
} as const satisfies Record<Exclude<FocusSource, 'ledger'>, keyof ByHandHint>;

const ledgerOnly = (area: UsableArea, how: ByHandHint): LedgerUsableArea =>
  area.source === 'ledger'
    ? area
    : refuse(
        `${area.id} is defined in ${area.rel} (${area.source}), not the ledger; ` +
          `${how[HintFormats[area.source]]}`,
      );

const list: FocusSubcommand = (args, { ledger }, now) => {
  noExtraPositionals(args, 1);
  const areas = ledger.areas.filter(isUsableArea).map(area => ({
    id: area.id,
    name: areaDefinition(area).name,
    open: observationsOf(ledger, area.id).filter(
      entry => entry.usable && deriveStatus(entry.document, now) === 'open',
    ).length,
    source: area.source,
    status: areaDefinition(area).status,
    suppressed: ledger.suppressedAreas.has(area.id),
  }));
  const lines = areas.map(
    area =>
      `${area.id}  ${area.name}  [${area.status}]  ${area.open} open  ${area.source}` +
      (area.suppressed ? '  suppressed' : ''),
  );
  return withSkipped(ledger, lines.length > 0 ? lines.join('\n') : 'no focus areas', { areas });
};

const areaText = (area: UsableArea): string =>
  area.source === 'ledger'
    ? area.entry.text.replace(/\n$/, '')
    : `${area.rel} (${area.source}):\n${JSON.stringify(area.definition, DefinitionKeys, 2)}`;

const show: FocusSubcommand = (args, { ledger }, now) => {
  noExtraPositionals(args, 2);
  const area = usableArea(ledger, positional(args, 1, 'a focus area id'));
  const observations = observationsOf(ledger, area.id)
    .filter(isUsable)
    .map(entry => summarizeObservation(entry, now))
    .sort(byUpdatedDescending);
  const lines = [
    areaText(area),
    '',
    observations.length > 0 ? observations.map(briefLine).join('\n') : 'no observations',
  ];
  return withSkipped(ledger, lines.join('\n'), {
    config: areaDefinition(area),
    observations,
    source: area.source,
  });
};

const writeSettingsArea = (
  target: SettingsFile,
  id: string,
  entry: SettingsEntry,
): CommandResult => {
  const text = fs.existsSync(target.file) ? fs.readFileSync(target.file, 'utf8') : '{}\n';
  const inserted = insertSettingsFocusArea(text, { entry, id, rel: target.rel });
  if (!inserted.ok) {
    refuse(`refused, nothing written: ${inserted.message}`);
  }
  writeFileAtomic(target.file, inserted.text);
  return succeed(target.file, { id, path: target.file, source: target.source });
};

interface WriteCommittedAreaArgs {
  readonly entry: SettingsEntry;
  readonly id: string;
  readonly settings: FocusSettings;
  readonly workTree: string;
}

const writeCommittedArea = ({
  entry,
  id,
  settings,
  workTree,
}: WriteCommittedAreaArgs): CommandResult => {
  const target = committedFocusAreaFile(workTree, id);
  const defined = settings.areas.find(area => area.id === id && area.source === 'committed');
  if (defined !== undefined) {
    refuse(`refused, nothing written: ${id} is already defined in ${defined.rel}`);
  }
  if (fs.existsSync(target.file)) {
    refuse(`refused, nothing written: ${id} already has ${target.rel}`);
  }
  const document = {
    examples: entry.examples ?? [],
    name: entry.name,
    not: entry.not,
    status: 'active',
    watch: entry.watch,
  };
  const findings = validateSettingsFocusEntry(document, { file: target.rel, parts: [] });
  if (hasErrorFindings(findings)) {
    refuse(`refused, nothing written: ${findings.map(finding => finding.message).join('; ')}`);
  }
  writeFileAtomic(target.file, stringifyYaml(document, flowPredicate('focus')));
  return succeed(target.file, { id, path: target.file, source: target.source });
};

const create: FocusSubcommand = (args, { checkout, ledger, root, settings, workTree }, now) => {
  noExtraPositionals(args, 2);
  const id = positional(args, 1, 'a focus area id');
  if (!isFocusId(id)) {
    refuse(`${id} is not a focus area id: kebab-case, 3 to 40 characters`);
  }
  const scope = stringOption(args, 'scope') ?? 'ledger';
  if (!isOneOf(FocusScopes, scope)) {
    refuse(`--scope must be one of ${FocusScopes.join(', ')}`);
  }
  const name = requiredOption(args, 'name');
  const watch = requiredOption(args, 'watch');
  const not = requiredOption(args, 'not');
  const examples = repeatedOption(args, 'example');
  const entry: SettingsEntry = {
    examples: examples.length > 0 ? examples : undefined,
    name,
    not,
    watch,
  };
  if (scope === 'committed') {
    return writeCommittedArea({ entry, id, settings, workTree });
  }
  if (scope === 'local') {
    return writeSettingsArea(settingsFiles({ checkout, workTree })['local-settings'], id, entry);
  }
  const existing = ledger.areas.find(area => area.id === id);
  if (existing?.source === 'ledger' && existing.entry !== null) {
    refuse(`the focus area ${id} already exists`);
  }
  const file = focusConfigPath(root, id);
  save(root, {
    document: defaultFocus(id, { now, overrides: { examples, not, watch }, values: { name } }),
    file,
    kind: 'focus',
  });
  fs.mkdirSync(observationsDir(root, id), { recursive: true });
  return succeed(file, { id, path: file, source: 'ledger' });
};

const edit: FocusSubcommand = (args, { ledger, root }) => {
  noExtraPositionals(args, 2);
  const area = ledgerOnly(usableArea(ledger, positional(args, 1, 'a focus area id')), {
    json: 'edit the JSON by hand',
    yaml: 'edit the YAML by hand',
  });
  const name = stringOption(args, 'name');
  const watch = stringOption(args, 'watch');
  const not = stringOption(args, 'not');
  const clearExamples = args.has('clear-examples');
  const added = repeatedOption(args, 'example');
  if (
    name === undefined &&
    watch === undefined &&
    not === undefined &&
    !clearExamples &&
    added.length === 0
  ) {
    refuse('nothing to change: pass --name, --watch, --not, --example or --clear-examples');
  }
  const kept = clearExamples ? [] : area.entry.document.examples;
  save(root, {
    document: {
      ...area.entry.document,
      ...(name === undefined ? {} : { name }),
      ...(watch === undefined ? {} : { watch }),
      ...(not === undefined ? {} : { not }),
      examples: [...kept, ...added],
    },
    file: area.file,
    kind: 'focus',
  });
  return succeed(area.file, { id: area.id, path: area.file });
};

const retire: FocusSubcommand = (args, { ledger, root }, now) => {
  noExtraPositionals(args, 2);
  const area = ledgerOnly(usableArea(ledger, positional(args, 1, 'a focus area id')), {
    json: 'retire it by setting "status": "retired" in the JSON by hand',
    yaml: 'retire it by setting `status: retired` in the YAML by hand',
  });
  const live = observationsOf(ledger, area.id)
    .filter(isUsable)
    .filter(entry => ['handled', 'logged', 'open'].includes(deriveStatus(entry.document, now)));
  if (live.length > 0 && !args.has('force')) {
    refuse(
      `${area.id} has ${live.length} open, logged or handled ` +
        `observation${live.length === 1 ? '' : 's'}; handle them first or pass --force`,
      { data: { id: area.id, ids: live.map(entry => entry.document.id), left: live.length } },
    );
  }
  save(root, {
    document: { ...area.entry.document, status: 'retired' },
    file: area.file,
    kind: 'focus',
  });
  return succeed(
    `retired ${area.id}; ${live.length} open, logged or handled ` +
      `observation${live.length === 1 ? '' : 's'} left`,
    { id: area.id, left: live.length },
  );
};

const merge: FocusSubcommand = (args, { ledger, root }, now) => {
  noExtraPositionals(args, 3);
  const first = ledgerOnly(
    usableArea(ledger, positional(args, 1, 'the first focus area id')),
    MergeHint,
  );
  const second = ledgerOnly(
    usableArea(ledger, positional(args, 2, 'the second focus area id')),
    MergeHint,
  );
  if (first.id === second.id) {
    refuse('focus merge needs two different focus areas');
  }
  const target = requiredOption(args, 'into');
  if (!isFocusId(target)) {
    refuse(`${target} is not a focus area id: kebab-case, 3 to 40 characters`);
  }
  const sources = [first, second];
  const corrupted = sources
    .flatMap(area => observationsOf(ledger, area.id))
    .filter(entry => !entry.usable);
  if (corrupted.length > 0) {
    refuse(
      `refused, corrupted observations would be stranded: ` +
        `${corrupted.map(entry => entry.rel).join(', ')}; run improve doctor`,
    );
  }

  const existing = ledger.areas.find(area => area.id === target);
  if (existing !== undefined && existing.entry !== null) {
    usableArea(ledger, target);
  } else {
    save(root, {
      document: {
        ...first.entry.document,
        created: formatTimestamp(now),
        id: target,
        status: 'active',
      },
      file: focusConfigPath(root, target),
      kind: 'focus',
    });
  }
  const moved: string[] = [];
  for (const area of sources.filter(item => item.id !== target)) {
    for (const entry of observationsOf(ledger, area.id).filter(isUsable)) {
      const document = { ...entry.document, focus: target, updated: formatTimestamp(now) };
      moveDocument(root, {
        document,
        from: entry.file,
        kind: 'observation',
        to: observationPath(root, target, document.id),
      });
      moved.push(document.id);
    }
    save(root, {
      document: { ...area.entry.document, status: 'retired' },
      file: area.file,
      kind: 'focus',
    });
  }
  return succeed(
    moved.length > 0
      ? `moved into ${target}: ${moved.join(', ')}`
      : `nothing to move into ${target}`,
    {
      into: target,
      moved,
      path: relativeTo(root, focusConfigPath(root, target)),
      retired: sources.filter(item => item.id !== target).map(item => item.id),
    },
  );
};

interface SuppressionWrite {
  readonly id: string;
  readonly ids: readonly string[];
  readonly suppressed: boolean;
  readonly target: SettingsFile;
}

const writeSuppressedAreas = ({ id, ids, suppressed, target }: SuppressionWrite): CommandResult => {
  const text = fs.existsSync(target.file) ? fs.readFileSync(target.file, 'utf8') : '{}\n';
  const replaced = replaceSuppressedFocusAreas(text, { ids, rel: target.rel });
  if (!replaced.ok) {
    refuse(`refused, nothing written: ${replaced.message}`);
  }
  writeFileAtomic(target.file, replaced.text);
  return succeed(`${suppressed ? 'suppressed' : 'unsuppressed'} ${id} in ${target.file}`, {
    changed: true,
    id,
    path: target.file,
    suppressed,
  });
};

const suppress: FocusSubcommand = (args, { checkout, ledger, settings, workTree }) => {
  noExtraPositionals(args, 2);
  const area = usableArea(ledger, positional(args, 1, 'a focus area id'));
  if (areaDefinition(area).status !== 'active') {
    refuse(`the focus area ${area.id} is not active; enable it before suppressing it`);
  }
  const target = settingsFiles({ checkout, workTree })['local-settings'];
  if (settings.suppressed.includes(area.id)) {
    return succeed(`${area.id} is already suppressed in ${target.file}; nothing written`, {
      changed: false,
      id: area.id,
      path: target.file,
      suppressed: true,
    });
  }
  return writeSuppressedAreas({
    id: area.id,
    ids: [...settings.suppressed, area.id],
    suppressed: true,
    target,
  });
};

const unsuppress: FocusSubcommand = (args, { checkout, ledger, settings, workTree }) => {
  noExtraPositionals(args, 2);
  const id = positional(args, 1, 'a focus area id');
  const listed = settings.suppressed.includes(id);
  if (!listed && findArea(ledger, id) === null) {
    refuse(`no focus area ${id}`);
  }
  const target = settingsFiles({ checkout, workTree })['local-settings'];
  if (!listed) {
    return succeed(`${id} is not suppressed in ${target.file}; nothing written`, {
      changed: false,
      id,
      path: target.file,
      suppressed: false,
    });
  }
  return writeSuppressedAreas({
    id,
    ids: settings.suppressed.filter(item => item !== id),
    suppressed: false,
    target,
  });
};

const Subcommands = {
  edit,
  list,
  merge,
  new: create,
  retire,
  show,
  suppress,
  unsuppress,
};

const isSubcommand = (name: string): name is keyof typeof Subcommands =>
  Object.hasOwn(Subcommands, name);

export const run = defineCommand({
  options: ['name', 'watch', 'not', 'example', 'clear-examples', 'force', 'into', 'scope'],
  run: (args, io) => {
    const action = positional(
      args,
      0,
      'a subcommand (list, show, new, edit, retire, merge, suppress, unsuppress)',
    );
    if (!isSubcommand(action)) {
      refuse(`unknown focus subcommand ${action}`);
    }
    return Subcommands[action](args, open(io), io.now());
  },
});
