import type { FieldSpec, ListSpec, MapSpec, ScalarSpec, StringSpec } from './types.mts';

import {
  ActionNames,
  CandidateKeyPattern,
  CandidateRelations,
  CommitPattern,
  DefaultSettings,
  DefaultSightingWindowMinutes,
  DocumentKind,
  FocusStatuses,
  ObservationKinds,
  ResearchStates,
  ResolutionKinds,
  ResolutionSources,
  RetiredIgnoreKind,
  SessionIdPattern,
  SettingValues,
  SkillNamePattern,
  SlugPattern,
  TrackingKinds,
} from './constants.mts';

const text = (extra: Omit<StringSpec, 'type'> = {}): StringSpec => ({
  minLength: 1,
  type: 'string',
  ...extra,
});

const timestamp = (extra: Omit<ScalarSpec, 'type'> = {}): ScalarSpec => ({
  type: 'timestamp',
  ...extra,
});

const required = (spec: FieldSpec): FieldSpec => ({ ...spec, required: true });

const optional = (spec: FieldSpec): FieldSpec => ({ ...spec, required: false });

const map = (
  orderedFields: readonly (readonly [string, FieldSpec])[],
  extra: Omit<MapSpec, 'fields' | 'type'> = {},
): MapSpec => ({
  fields: Object.fromEntries(orderedFields),
  type: 'map',
  ...extra,
});

const list = (items: FieldSpec, extra: Omit<ListSpec, 'items' | 'type'>): ListSpec => ({
  items,
  type: 'list',
  ...extra,
});

const openMap = (extra: Omit<ScalarSpec, 'type'>): ScalarSpec => ({
  type: 'open-map',
  ...extra,
});

const OptionSpec = map([
  ['id', required(text({ maxLength: 60, pattern: SlugPattern }))],
  ['summary', required(text())],
  ['touches', required(list(text(), { default: [], flow: true }))],
  ['recommended', required({ default: false, type: 'boolean' })],
]);

const FocusNameField = required(text());
const FocusStatusField = required({ default: 'active', enum: FocusStatuses, type: 'string' });
const FocusWatchField = required(text());
const FocusExamplesField = required(list(text(), { default: [] }));
const FocusNotField = required(text());
const FocusTriggersField = optional(
  list(
    map([
      ['skill', optional(text({ pattern: SkillNamePattern }))],
      ['tool', optional(text())],
    ]),
    {},
  ),
);

export const SettingsFocusEntrySpec = map([
  ['name', FocusNameField],
  ['watch', FocusWatchField],
  ['not', FocusNotField],
  ['examples', optional(FocusExamplesField)],
  ['status', optional(FocusStatusField)],
  ['triggers', FocusTriggersField],
]);

const SettingNames = ['raise', 'log', 'focus'] as const;

export const Shapes: Record<DocumentKind, MapSpec> = {
  [DocumentKind.Config]: map([
    ['version', required({ default: 1, enum: [1], type: 'integer' })],
    ['created', required(timestamp())],
    [
      'actions',
      required(
        map(
          ActionNames.map(name => [
            name,
            required(text({ default: null, nullable: true, pattern: SkillNamePattern })),
          ]),
          { default: Object.fromEntries(ActionNames.map(name => [name, null])) },
        ),
      ),
    ],
    ['tracker', required(text({ default: null, nullable: true }))],
    [
      'sightingWindowMinutes',
      optional({ default: DefaultSightingWindowMinutes, minimum: 0, type: 'integer' }),
    ],
  ]),
  [DocumentKind.Focus]: map([
    [
      'id',
      required(
        text({
          default: context => context.name,
          maxLength: 40,
          minLength: 3,
          pattern: SlugPattern,
        }),
      ),
    ],
    ['name', FocusNameField],
    ['status', FocusStatusField],
    ['created', required(timestamp())],
    ['watch', FocusWatchField],
    ['examples', FocusExamplesField],
    ['not', FocusNotField],
    ['triggers', FocusTriggersField],
  ]),
  [DocumentKind.Observation]: map([
    [
      'id',
      required(
        text({
          default: context => context.name,
          maxLength: 60,
          minLength: 3,
          pattern: SlugPattern,
        }),
      ),
    ],
    ['focus', required(text({ default: context => context.dir, pattern: SlugPattern }))],
    ['title', required(text())],
    ['description', required(text())],
    ['notes', optional(text())],
    ['options', required(list(OptionSpec, { default: [] }))],
    ['related', required(list(text({ pattern: SlugPattern }), { default: [], flow: true }))],
    [
      'tracking',
      required(
        list(
          map([
            ['kind', required({ enum: TrackingKinds, type: 'string' })],
            ['ref', required(text())],
            ['url', optional(text({ default: null, nullable: true }))],
            ['at', required(timestamp())],
          ]),
          { default: [] },
        ),
      ),
    ],
    [
      'disposition',
      optional(
        map([
          ['kind', required({ enum: [...ObservationKinds, RetiredIgnoreKind], type: 'string' })],
          ['until', optional({ default: null, nullable: true, type: 'until' })],
          ['record', optional({ type: 'boolean' })],
          ['at', required(timestamp())],
          ['session', required(text({ pattern: SessionIdPattern }))],
        ]),
      ),
    ],
    [
      'research',
      optional(
        map([
          ['state', required({ enum: ResearchStates, type: 'string' })],
          ['started', required(timestamp())],
          ['agent', required(text({ default: null, nullable: true }))],
          ['completed', required(timestamp({ default: null, nullable: true }))],
          ['raised', required({ default: false, type: 'boolean' })],
        ]),
      ),
    ],
    [
      'resolution',
      optional(
        map([
          ['kind', required({ enum: ResolutionKinds, type: 'string' })],
          ['pr', optional(text({ default: null, nullable: true }))],
          ['commit', optional(text({ nullable: true, pattern: CommitPattern }))],
          ['at', required(timestamp())],
          ['source', required({ enum: ResolutionSources, type: 'string' })],
        ]),
      ),
    ],
    [
      'history',
      required(
        list(
          map([
            ['at', required(timestamp())],
            ['session', required(text({ pattern: SessionIdPattern }))],
            ['branch', required(text({ default: null, nullable: true }))],
            ['pr', optional(text({ default: null, nullable: true }))],
            [
              'mainCommit',
              required(text({ default: null, nullable: true, pattern: CommitPattern })),
            ],
            ['details', required(openMap({ default: {}, flow: true }))],
            ['count', required({ default: 1, type: 'integer' })],
            ['lastSeen', required(timestamp())],
          ]),
          { default: [] },
        ),
      ),
    ],
    ['mergedFrom', required(list(text({ pattern: SlugPattern }), { default: [], flow: true }))],
    ['created', required(timestamp())],
    ['updated', required(timestamp())],
  ]),
  [DocumentKind.Session]: map([
    ['session', required(text({ default: context => context.name, pattern: SessionIdPattern }))],
    ['started', required(timestamp())],
    ['ended', optional(timestamp())],
    ['cwd', required(text())],
    [
      'settings',
      required(
        map(
          SettingNames.map(name => [
            name,
            required({ default: DefaultSettings[name], enum: SettingValues[name], type: 'string' }),
          ]),
          { default: Object.fromEntries(SettingNames.map(name => [name, DefaultSettings[name]])) },
        ),
      ),
    ],
    [
      'candidates',
      required(
        list(
          map([
            ['key', required(text({ pattern: CandidateKeyPattern }))],
            ['focus', required(text({ default: null, nullable: true, pattern: SlugPattern }))],
            ['match', required(text({ default: null, nullable: true, pattern: SlugPattern }))],
            [
              'issue',
              optional(
                map([
                  ['ref', required(text())],
                  ['url', optional(text({ default: null, nullable: true }))],
                ]),
              ),
            ],
            ['relation', optional({ enum: CandidateRelations, type: 'string' })],
            ['slug', optional(text({ maxLength: 60, minLength: 3, pattern: SlugPattern }))],
            ['title', required(text())],
            ['description', optional(text())],
            ['details', optional(openMap({ default: {}, flow: true }))],
            ['options', required(list(OptionSpec, { default: [] }))],
            ['staged', required(timestamp())],
            ['raised', required({ default: false, type: 'boolean' })],
            [
              'observation',
              required(text({ default: null, nullable: true, pattern: SlugPattern })),
            ],
            ['handled', required({ default: false, type: 'boolean' })],
          ]),
          { default: [] },
        ),
      ),
    ],
  ]),
};
