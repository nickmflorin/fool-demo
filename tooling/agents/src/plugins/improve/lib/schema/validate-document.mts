import type {
  DocumentContext,
  FieldSpec,
  Finding,
  FindingFacts,
  IntegerSpec,
  MapSpec,
  StringSpec,
  ValidateDocumentOptions,
  ValidateSettingsFocusEntryOptions,
} from './types.mts';
import type { PathPart } from '../formats/types.mts';

import { isList, isPlainObject } from '../guards.mts';

import { DocumentKind, FindingKind, RetiredIgnoreKind } from './constants.mts';
import { formatFieldPath, makeFinding } from './findings.mts';
import { isDate, isTimestamp } from './predicates.mts';
import { SettingsFocusEntrySpec, Shapes } from './shapes.mts';

type CheckState = {
  readonly context: DocumentContext;
  readonly file: string;
  readonly kind: DocumentKind;
};

interface StateFindingInput extends FindingFacts {
  readonly code: string;
  readonly kind: FindingKind;
  readonly message: string;
  readonly parts?: PathPart[];
}

interface InconsistencyInput extends FindingFacts {
  readonly code: string;
  readonly message: string;
  readonly parts: PathPart[];
}

interface FieldFactsOptions {
  readonly context: DocumentContext;
  readonly inList: boolean;
}

interface NodeCheck {
  readonly inList: boolean;
  readonly parts: PathPart[];
  readonly state: CheckState;
}

interface IdentityCheck {
  readonly code: string;
  readonly expected: string | undefined;
  readonly key: string;
  readonly label: string;
}

interface Violation {
  readonly code: string;
  readonly message: string;
}

const stateFinding = (
  state: CheckState,
  { code, kind, message, parts, ...facts }: StateFindingInput,
): Finding =>
  makeFinding({ code, docKind: state.kind, file: state.file, kind, message, parts, ...facts });

const inconsistency = (
  state: CheckState,
  { code, message, parts, ...extra }: InconsistencyInput,
): Finding =>
  stateFinding(state, {
    code,
    hasDefault: false,
    inList: false,
    kind: FindingKind.Inconsistent,
    message,
    nullable: false,
    parts,
    required: false,
    ...extra,
  });

const typeName = (value: unknown): string => {
  if (value === null) {
    return 'null';
  }
  if (Array.isArray(value)) {
    return 'list';
  }
  if (typeof value === 'object') {
    return 'mapping';
  }
  return typeof value;
};

const resolveDefault = (
  spec: FieldSpec,
  context: DocumentContext,
): { readonly defaultValue?: unknown; readonly hasDefault: boolean } => {
  if (!Object.hasOwn(spec, 'default')) {
    return { hasDefault: false };
  }
  const value =
    typeof spec.default === 'function' ? spec.default(context) : structuredClone(spec.default);
  return value === undefined ? { hasDefault: false } : { defaultValue: value, hasDefault: true };
};

const fieldFacts = (spec: FieldSpec, { context, inList }: FieldFactsOptions): FindingFacts => ({
  inList,
  nullable: spec.nullable === true,
  required: spec.required !== false,
  ...resolveDefault(spec, context),
});

const describeType = (spec: FieldSpec): string => {
  switch (spec.type) {
    case 'boolean':
    case 'string':
      return `a ${spec.type}`;
    case 'integer':
      return 'an integer';
    case 'list':
      return 'a list';
    case 'map':
    case 'open-map':
      return 'a mapping';
    case 'timestamp':
      return 'an ISO 8601 timestamp with offset';
    case 'until':
      return 'an ISO date (YYYY-MM-DD) or "never"';
  }
};

const integerViolation = (value: unknown, spec: IntegerSpec, label: string): null | Violation => {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return { code: 'type', message: `${label} must be an integer, not ${typeName(value)}` };
  }
  if (spec.enum && !spec.enum.includes(value)) {
    return {
      code: 'enum',
      message: `${label} must be one of ${spec.enum.join(', ')}, not ${value}`,
    };
  }
  return spec.minimum !== undefined && value < spec.minimum
    ? { code: 'range', message: `${label} must be at least ${spec.minimum}, not ${value}` }
    : null;
};

const stringViolation = (value: unknown, spec: StringSpec, label: string): null | Violation => {
  if (typeof value !== 'string') {
    return { code: 'type', message: `${label} must be a string, not ${typeName(value)}` };
  }
  if (spec.enum && !spec.enum.includes(value)) {
    return {
      code: 'enum',
      message: `${label} must be one of ${spec.enum.join(', ')}, not "${value}"`,
    };
  }
  if (spec.minLength !== undefined && value.length < spec.minLength) {
    return { code: 'length', message: `${label} must be at least ${spec.minLength} characters` };
  }
  if (spec.maxLength !== undefined && value.length > spec.maxLength) {
    return { code: 'length', message: `${label} must be at most ${spec.maxLength} characters` };
  }
  return spec.pattern && !spec.pattern.test(value)
    ? { code: 'pattern', message: `${label} "${value}" does not match ${spec.pattern}` }
    : null;
};

const violationOf = (value: unknown, spec: FieldSpec, label: string): null | Violation => {
  switch (spec.type) {
    case 'boolean':
      return typeof value === 'boolean'
        ? null
        : { code: 'type', message: `${label} must be true or false, not ${typeName(value)}` };
    case 'integer':
      return integerViolation(value, spec, label);
    case 'list':
      return isList(value)
        ? null
        : { code: 'type', message: `${label} must be a list, not ${typeName(value)}` };
    case 'map':
    case 'open-map':
      return isPlainObject(value)
        ? null
        : { code: 'type', message: `${label} must be a mapping, not ${typeName(value)}` };
    case 'string':
      return stringViolation(value, spec, label);
    case 'timestamp':
      return isTimestamp(value)
        ? null
        : { code: 'type', message: `${label} must be ${describeType(spec)}` };
    case 'until':
      return value === 'never' || isDate(value)
        ? null
        : { code: 'type', message: `${label} must be ${describeType(spec)}` };
  }
};

const checkNode = (
  value: unknown,
  spec: FieldSpec,
  { inList, parts, state }: NodeCheck,
): Finding[] => {
  const label = formatFieldPath(parts);

  const finding = ({ code, message }: Violation): Finding =>
    stateFinding(state, {
      code,
      kind: FindingKind.Schema,
      message,
      parts,
      ...fieldFacts(spec, { context: state.context, inList }),
    });

  if (value === null) {
    return spec.nullable
      ? []
      : [finding({ code: 'type', message: `${label} must be ${describeType(spec)}, not null` })];
  }
  const violation = violationOf(value, spec, label);
  if (violation !== null) {
    return [finding(violation)];
  }
  if (spec.type === 'list' && isList(value)) {
    return value.flatMap((item, index) =>
      checkNode(item, spec.items, { inList: true, parts: [...parts, index], state }),
    );
  }
  if (spec.type === 'map' && isPlainObject(value)) {
    return checkFields(value, spec, parts, state);
  }
  return [];
};

const checkFields = (
  object: Record<string, unknown>,
  spec: MapSpec,
  parts: PathPart[],
  state: CheckState,
): Finding[] => [
  ...Object.entries(spec.fields).flatMap(([key, fieldSpec]) => {
    const childParts = [...parts, key];
    if (Object.hasOwn(object, key)) {
      return checkNode(object[key], fieldSpec, { inList: false, parts: childParts, state });
    }
    return fieldSpec.required === false
      ? []
      : [
          stateFinding(state, {
            code: 'missing',
            kind: FindingKind.Schema,
            message: `${formatFieldPath(childParts)} is required`,
            parts: childParts,
            ...fieldFacts(fieldSpec, { context: state.context, inList: false }),
          }),
        ];
  }),
  ...Object.keys(object)
    .filter(key => !Object.hasOwn(spec.fields, key))
    .map(key =>
      stateFinding(state, {
        code: 'unknown-key',
        hasDefault: false,
        inList: false,
        kind: FindingKind.Schema,
        message: `${formatFieldPath([...parts, key])} is not a key of this schema`,
        nullable: false,
        parts: [...parts, key],
        required: false,
      }),
    ),
];

const checkIdentity = (
  document: Record<string, unknown>,
  state: CheckState,
  { code, expected, key, label }: IdentityCheck,
): Finding[] => {
  const actual = document[key];
  if (typeof actual !== 'string' || expected === undefined || actual === expected) {
    return [];
  }
  return [
    stateFinding(state, {
      code,
      defaultValue: expected,
      hasDefault: true,
      inList: false,
      kind: FindingKind.Schema,
      message: `${key} "${actual}" differs from the ${label} "${expected}"`,
      nullable: false,
      parts: [key],
      required: true,
    }),
  ];
};

const historyFindings = (history: readonly unknown[], state: CheckState): Finding[] => {
  const times = history.map(entry =>
    isPlainObject(entry) && typeof entry.at === 'string' && isTimestamp(entry.at)
      ? Date.parse(entry.at)
      : null,
  );
  return history.flatMap((entry, index) => {
    if (!isPlainObject(entry)) {
      return [];
    }
    const at = times.at(index) ?? null;
    const previous =
      times.slice(0, index).findLast((time): time is number => time !== null) ?? null;
    return [
      ...(at !== null && previous !== null && at < previous
        ? [
            inconsistency(state, {
              code: 'history-order',
              message: `history[${index}] is earlier than the entry before it`,
              parts: ['history', index, 'at'],
              sortable: true,
            }),
          ]
        : []),
      ...(typeof entry.count === 'number' && Number.isInteger(entry.count) && entry.count < 1
        ? [
            inconsistency(state, {
              code: 'count-below-one',
              defaultValue: 1,
              hasDefault: true,
              message: `history[${index}].count is ${entry.count}, below 1`,
              parts: ['history', index, 'count'],
              required: true,
            }),
          ]
        : []),
      ...(at !== null &&
      typeof entry.lastSeen === 'string' &&
      isTimestamp(entry.lastSeen) &&
      Date.parse(entry.lastSeen) < at
        ? [
            inconsistency(state, {
              code: 'last-seen-before-at',
              defaultValue: entry.at,
              hasDefault: true,
              message: `history[${index}].lastSeen is before its at`,
              parts: ['history', index, 'lastSeen'],
              required: true,
            }),
          ]
        : []),
    ];
  });
};

const isAbsent = (value: unknown): boolean => value === undefined || value === null;

const suppressWithoutUntil = (state: CheckState): Finding =>
  inconsistency(state, {
    code: 'ignore-without-until',
    droppable: ['disposition'],
    message: 'a suppress disposition needs until: a date or "never"',
    parts: ['disposition', 'until'],
  });

const dispositionFindings = (
  disposition: Record<string, unknown>,
  state: CheckState,
): Finding[] => {
  if (disposition.kind === RetiredIgnoreKind) {
    return [
      inconsistency(state, {
        code: 'ignore-disposition',
        defaultValue: { ...disposition, kind: 'suppress', record: true },
        hasDefault: true,
        message: 'the ignore disposition is now suppress, and needs record',
        parts: ['disposition'],
      }),
      ...(isAbsent(disposition.until) ? [suppressWithoutUntil(state)] : []),
    ];
  }
  if (disposition.kind === 'suppress') {
    return [
      ...(isAbsent(disposition.until) ? [suppressWithoutUntil(state)] : []),
      ...(Object.hasOwn(disposition, 'record')
        ? []
        : [
            inconsistency(state, {
              code: 'suppress-without-record',
              droppable: ['disposition'],
              message: 'a suppress disposition needs record: true or false',
              parts: ['disposition', 'record'],
            }),
          ]),
    ];
  }
  return [
    ...(isAbsent(disposition.until)
      ? []
      : [
          inconsistency(state, {
            code: 'until-without-ignore',
            defaultValue: null,
            hasDefault: true,
            message: 'until is set on a disposition that is not suppress',
            parts: ['disposition', 'until'],
          }),
        ]),
    ...(Object.hasOwn(disposition, 'record')
      ? [
          inconsistency(state, {
            code: 'record-without-suppress',
            droppable: ['disposition', 'record'],
            message: 'record is set on a disposition that is not suppress',
            parts: ['disposition', 'record'],
          }),
        ]
      : []),
  ];
};

const observationConsistencyFindings = (
  document: Record<string, unknown>,
  state: CheckState,
): Finding[] => {
  const resolution = isPlainObject(document.resolution) ? document.resolution : null;
  const disposition = isPlainObject(document.disposition) ? document.disposition : null;
  return [
    ...(isList(document.history) ? historyFindings(document.history, state) : []),
    ...(resolution?.kind === 'fixed' &&
    (typeof resolution.commit !== 'string' || resolution.commit === '')
      ? [
          inconsistency(state, {
            code: 'fixed-without-commit',
            droppable: ['resolution'],
            message: 'a fixed resolution needs the commit on main',
            parts: ['resolution', 'commit'],
          }),
        ]
      : []),
    ...(disposition === null ? [] : dispositionFindings(disposition, state)),
    ...(Object.hasOwn(document, 'research') && disposition?.kind !== 'research'
      ? [
          inconsistency(state, {
            code: 'research-without-disposition',
            droppable: ['research'],
            message: 'a research block without a research disposition',
            parts: ['research'],
          }),
        ]
      : []),
  ];
};

const sessionConsistencyFindings = (
  document: Record<string, unknown>,
  state: CheckState,
): Finding[] => {
  const candidates: unknown = document.candidates;
  if (!isList(candidates)) {
    return [];
  }
  const keys = candidates.map(candidate =>
    isPlainObject(candidate) && typeof candidate.key === 'string' ? candidate.key : null,
  );
  return candidates.flatMap((candidate, index) => {
    if (!isPlainObject(candidate)) {
      return [];
    }
    const key = keys.at(index) ?? null;
    return [
      ...(key !== null && keys.indexOf(key) < index
        ? [
            inconsistency(state, {
              code: 'duplicate-key',
              droppable: ['candidates', index],
              message: `candidate key ${key} is used twice`,
              parts: ['candidates', index, 'key'],
            }),
          ]
        : []),
      ...(candidate.match === null &&
      (typeof candidate.description !== 'string' || candidate.description === '')
        ? [
            stateFinding(state, {
              code: 'description-required',
              droppable: ['candidates', index],
              hasDefault: false,
              inList: false,
              kind: FindingKind.Schema,
              message: `candidates[${index}] has no match, so it needs a description`,
              nullable: false,
              parts: ['candidates', index, 'description'],
              required: true,
            }),
          ]
        : []),
    ];
  });
};

const triggerKindFinding = (state: CheckState, parts: PathPart[]): Finding =>
  stateFinding(state, {
    code: 'trigger-kind',
    hasDefault: false,
    inList: true,
    kind: FindingKind.Schema,
    message: `${formatFieldPath(parts)} must name exactly one of skill or tool`,
    nullable: false,
    parts,
    required: true,
  });

const triggerFindings = (triggers: unknown, state: CheckState, parts: PathPart[]): Finding[] =>
  isList(triggers)
    ? triggers.flatMap((trigger, index) =>
        isPlainObject(trigger) && Object.hasOwn(trigger, 'skill') === Object.hasOwn(trigger, 'tool')
          ? [triggerKindFinding(state, [...parts, index])]
          : [],
      )
    : [];

const documentFindings = (
  kind: DocumentKind,
  document: Record<string, unknown>,
  state: CheckState,
): Finding[] => {
  switch (kind) {
    case DocumentKind.Config:
      return [];
    case DocumentKind.Focus:
      return [
        ...checkIdentity(document, state, {
          code: 'id-mismatch',
          expected: state.context.name,
          key: 'id',
          label: 'directory name',
        }),
        ...triggerFindings(document.triggers, state, ['triggers']),
      ];
    case DocumentKind.Observation:
      return [
        ...checkIdentity(document, state, {
          code: 'id-mismatch',
          expected: state.context.name,
          key: 'id',
          label: 'file name',
        }),
        ...checkIdentity(document, state, {
          code: 'focus-mismatch',
          expected: state.context.dir,
          key: 'focus',
          label: 'focus area directory',
        }),
        ...observationConsistencyFindings(document, state),
      ];
    case DocumentKind.Session:
      return [
        ...checkIdentity(document, state, {
          code: 'id-mismatch',
          expected: state.context.name,
          key: 'session',
          label: 'file name',
        }),
        ...sessionConsistencyFindings(document, state),
      ];
  }
};

/**
 * Validates one focus entry of the settings file, returning the findings it raises, among them a
 * `trigger-kind` finding for each trigger that names both or neither of `skill` and `tool`.
 */
export const validateSettingsFocusEntry = (
  value: unknown,
  { file, parts }: ValidateSettingsFocusEntryOptions,
): Finding[] => {
  const state: CheckState = { context: {}, file, kind: DocumentKind.Focus };
  return [
    ...checkNode(value, SettingsFocusEntrySpec, { inList: false, parts, state }),
    ...(isPlainObject(value) ? triggerFindings(value.triggers, state, [...parts, 'triggers']) : []),
  ];
};

export const validateDocument = (
  kind: DocumentKind,
  value: unknown,
  { context = {}, file }: ValidateDocumentOptions,
): Finding[] => {
  const state: CheckState = { context, file, kind };
  if (!isPlainObject(value)) {
    const held = value === undefined ? 'nothing' : typeName(value);
    return [
      stateFinding(state, {
        code: 'not-a-mapping',
        hasDefault: false,
        inList: false,
        kind: FindingKind.Schema,
        message: `the file holds ${held}, not a mapping`,
        nullable: false,
        required: true,
      }),
    ];
  }
  return [...checkFields(value, Shapes[kind], [], state), ...documentFindings(kind, value, state)];
};
