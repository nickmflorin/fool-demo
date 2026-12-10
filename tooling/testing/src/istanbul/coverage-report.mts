import { z } from 'zod';

const LocationSchema = z.object({
  skip: z.boolean().optional(),
  start: z.object({ line: z.number().optional() }),
});

const FileCoverageSchema = z.object({
  b: z.record(z.string(), z.array(z.number())),
  branchMap: z.record(
    z.string(),
    z.object({
      loc: LocationSchema.optional(),
      locations: z.array(LocationSchema),
      skip: z.boolean().optional(),
    }),
  ),
  f: z.record(z.string(), z.number()),
  fnMap: z.record(
    z.string(),
    z.object({ decl: LocationSchema, name: z.string(), skip: z.boolean().optional() }),
  ),
  path: z.string(),
  s: z.record(z.string(), z.number()),
  statementMap: z.record(z.string(), LocationSchema),
});

export const CoverageReportSchema = z.record(z.string(), FileCoverageSchema);

export type FileCoverage = z.infer<typeof FileCoverageSchema>;

/**
 * Compresses line numbers into ascending ranges, such as `12-14, 30`.
 *
 * @param {readonly number[]} lines The lines, in any order and with repeats.
 *
 * @returns {string} The distinct lines as ranges.
 */
export const lineRanges = (lines: readonly number[]): string => {
  const distinct = new Set(lines);
  return [...distinct]
    .sort((left, right) => left - right)
    .filter(line => !distinct.has(line - 1))
    .map(start => {
      let end = start;
      while (distinct.has(end + 1)) {
        end += 1;
      }
      return end === start ? String(start) : `${start}-${end}`;
    })
    .join(', ');
};

/**
 * Summarizes one file's uncovered statements, branches and functions by the line each starts on,
 * leaving out whatever an ignore hint excluded.
 *
 * @param {FileCoverage} coverage The file's entry in an istanbul `coverage-final.json`.
 *
 * @returns {string | null} The gaps as one line, or null when the file is fully covered.
 */
export const gapsOf = (coverage: FileCoverage): null | string => {
  const statements = new Map(Object.entries(coverage.statementMap));
  const branches = new Map(Object.entries(coverage.branchMap));
  const functions = new Map(Object.entries(coverage.fnMap));

  const statementLines = Object.entries(coverage.s).flatMap(([id, hits]) => {
    const statement = statements.get(id);
    return hits === 0 && statement?.skip !== true ? (statement?.start.line ?? []) : [];
  });

  const branchLines = Object.entries(coverage.b).flatMap(([id, counts]) => {
    const branch = branches.get(id);
    return branch === undefined || branch.skip === true
      ? []
      : [...counts.entries()].flatMap(([index, hits]) => {
          const location = branch.locations.at(index);
          return hits === 0 && location?.skip !== true
            ? (location?.start.line ?? branch.loc?.start.line ?? [])
            : [];
        });
  });

  const uncalled = Object.entries(coverage.f).flatMap(([id, hits]) => {
    const declared = functions.get(id);
    return hits === 0 && declared !== undefined && declared.skip !== true
      ? [`${declared.name} (${declared.decl.start.line ?? '?'})`]
      : [];
  });

  const parts = [
    statementLines.length === 0 ? null : `lines ${lineRanges(statementLines)}`,
    branchLines.length === 0 ? null : `branches at ${lineRanges(branchLines)}`,
    uncalled.length === 0 ? null : `functions ${uncalled.join(', ')}`,
  ].filter(part => part !== null);
  return parts.length === 0 ? null : parts.join('; ');
};

/**
 * Defines one file a coverage report holds below the bar, by its repository-relative path, with its
 * gaps as one line.
 */
export interface CoverageGap {
  readonly gap: string;
  readonly path: string;
}

/**
 * Formats one {@link CoverageGap} as an indented report line.
 */
export const gapLineOf = ({ gap, path }: CoverageGap): string => `  ${path}: ${gap}`;
