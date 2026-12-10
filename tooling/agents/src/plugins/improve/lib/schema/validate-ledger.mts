import type { Finding, FindingFacts, LedgerScan } from './types.mts';
import type { PathPart } from '../formats/types.mts';

import { isList, isPlainObject } from '../guards.mts';

import { FindingKind, Severity } from './constants.mts';
import { makeFinding } from './findings.mts';

const CandidateReferences = ['match', 'observation'] as const;

interface DanglingInput extends FindingFacts {
  readonly code: string;
  readonly file: string;
  readonly message: string;
  readonly parts: PathPart[];
  readonly severity: Severity;
}

interface LedgerFindingScope {
  readonly areaIds: ReadonlySet<string>;
  readonly observationIds: ReadonlySet<string>;
  readonly ownerOf: ReadonlyMap<string, string>;
}

type ScannedObservation = LedgerScan['observations'][number];

type ScannedSession = LedgerScan['sessions'][number];

const dangling = ({ code, file, message, parts, severity, ...extra }: DanglingInput): Finding =>
  makeFinding({
    code,
    file,
    hasDefault: false,
    inList: false,
    kind: FindingKind.Dangling,
    message,
    nullable: false,
    parts,
    required: false,
    severity,
    ...extra,
  });

const mergeUnfinishedMessage = (index: number, slug: string): string =>
  `mergedFrom[${index}] names ${slug}, whose file still exists, so the merge did not finish`;

const observationFindings = (
  entry: ScannedObservation,
  { areaIds, observationIds, ownerOf }: LedgerFindingScope,
): Finding[] => {
  const owner = ownerOf.get(entry.context.name);
  const identityFindings = [
    ...(owner !== undefined && owner !== entry.rel
      ? [
          makeFinding({
            code: 'duplicate-id',
            file: entry.rel,
            hasDefault: false,
            inList: false,
            kind: FindingKind.Schema,
            message: `the id ${entry.context.name} is also used by ${owner}`,
            nullable: false,
            parts: ['id'],
            required: true,
          }),
        ]
      : []),
    ...(areaIds.has(entry.context.dir)
      ? []
      : [
          dangling({
            area: entry.context.dir,
            code: 'dangling-focus',
            file: entry.rel,
            message: `the focus area ${entry.context.dir} has no config.yaml`,
            parts: ['focus'],
            severity: Severity.Error,
          }),
        ]),
  ];
  if (!isPlainObject(entry.document)) {
    return identityFindings;
  }
  return [
    ...identityFindings,
    ...(isList(entry.document.related)
      ? entry.document.related.flatMap((slug, index) =>
          typeof slug !== 'string' || observationIds.has(slug)
            ? []
            : [
                dangling({
                  code: 'dangling-related',
                  file: entry.rel,
                  inList: true,
                  message: `related[${index}] names no observation: ${slug}`,
                  parts: ['related', index],
                  severity: Severity.Warning,
                }),
              ],
        )
      : []),
    ...(isList(entry.document.mergedFrom)
      ? entry.document.mergedFrom.flatMap((slug, index) =>
          typeof slug !== 'string' || !observationIds.has(slug)
            ? []
            : [
                makeFinding({
                  code: 'merge-unfinished',
                  file: entry.rel,
                  hasDefault: false,
                  inList: true,
                  kind: FindingKind.Inconsistent,
                  message: mergeUnfinishedMessage(index, slug),
                  nullable: false,
                  parts: ['mergedFrom', index],
                  required: false,
                  severity: Severity.Warning,
                }),
              ],
        )
      : []),
  ];
};

const sessionFindings = (
  entry: ScannedSession,
  { areaIds, observationIds }: Omit<LedgerFindingScope, 'ownerOf'>,
): Finding[] => {
  if (!isPlainObject(entry.document) || !isList(entry.document.candidates)) {
    return [];
  }
  return entry.document.candidates.flatMap((candidate, index) => {
    if (!isPlainObject(candidate)) {
      return [];
    }
    return [
      ...(typeof candidate.focus === 'string' && !areaIds.has(candidate.focus)
        ? [
            dangling({
              code: 'dangling-candidate-focus',
              defaultValue: null,
              droppable: ['candidates', index],
              file: entry.rel,
              hasDefault: true,
              message: `candidates[${index}].focus names no focus area: ${candidate.focus}`,
              nullable: true,
              parts: ['candidates', index, 'focus'],
              severity: Severity.Error,
            }),
          ]
        : []),
      ...CandidateReferences.flatMap(key => {
        const target = candidate[key];
        return typeof target !== 'string' || observationIds.has(target)
          ? []
          : [
              dangling({
                code: `dangling-${key}`,
                defaultValue: null,
                droppable: ['candidates', index],
                file: entry.rel,
                hasDefault: true,
                message: `candidates[${index}].${key} names no observation: ${target}`,
                nullable: true,
                parts: ['candidates', index, key],
                severity: Severity.Error,
              }),
            ];
      }),
    ];
  });
};

/**
 * Validates the ledger as a whole, reporting duplicate ids and references that name nothing.
 */
export const validateLedger = ({ areaIds, observations, sessions }: LedgerScan): Finding[] => {
  const scope: LedgerFindingScope = {
    areaIds,
    observationIds: new Set(observations.map(entry => entry.context.name)),
    ownerOf: new Map(
      observations.toReversed().map((entry): [string, string] => [entry.context.name, entry.rel]),
    ),
  };
  return [
    ...observations.flatMap(entry => observationFindings(entry, scope)),
    ...sessions.flatMap(entry => sessionFindings(entry, scope)),
  ];
};
