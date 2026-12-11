import { basename, relative } from 'node:path';

import { z } from 'zod';

import type { Failure } from './types.mts';

export const SimulatedSuffix = ' (simulated CI)';

export const DescriptionLimit = 140;

const VitestReportSchema = z.object({
  testResults: z.array(
    z.object({
      assertionResults: z.array(
        z.object({
          failureMessages: z.array(z.string()).nullable().optional(),
          fullName: z.string(),
          status: z.string(),
        }),
      ),
      message: z.string().optional(),
      name: z.string(),
      status: z.string(),
    }),
  ),
});

const EslintReportSchema = z.array(
  z.object({
    filePath: z.string(),
    messages: z.array(
      z.object({
        line: z.number().optional(),
        message: z.string(),
        ruleId: z.string().nullable().optional(),
        severity: z.number(),
      }),
    ),
  }),
);

const ExpectationPattern = /^AssertionError: expected (.+?) to (?:strictly |deeply )?(?:equal|be|deeply equal|match|contain) (.+)$/;

const stripAnsi = (text: string): string => text.replace(/\u001b\[[0-9;]*m/g, '');

const relativeTo = (root: string, path: string): string =>
  path.startsWith('/') ? relative(root, path) : path;

export const testFailuresOf = (reportText: string, root: string): readonly Failure[] => {
  const report = VitestReportSchema.parse(JSON.parse(reportText));
  return report.testResults.flatMap(file => {
    const path = relativeTo(root, file.name);
    const failedAssertions = file.assertionResults.filter(({ status }) => status === 'failed');
    if (failedAssertions.length === 0 && file.status === 'failed') {
      return [
        { expected: null, file: path, kind: 'test' as const, message: stripAnsi(file.message ?? 'the spec file failed to run').split('\n')[0] ?? '', name: '(file)', received: null },
      ];
    }
    return failedAssertions.map(assertion => {
      const message = stripAnsi(assertion.failureMessages?.[0] ?? '').split('\n')[0] ?? '';
      const expectation = ExpectationPattern.exec(message);
      return {
        expected: expectation?.[2]?.replace(/ \/\/ .+$/, '') ?? null,
        file: path,
        kind: 'test' as const,
        message,
        name: assertion.fullName,
        received: expectation?.[1] ?? null,
      };
    });
  });
};

export const lintFailuresOf = (reportText: string, root: string): readonly Failure[] =>
  EslintReportSchema.parse(JSON.parse(reportText)).flatMap(file =>
    file.messages
      .filter(({ severity }) => severity === 2)
      .map(message => ({
        file: relativeTo(root, file.filePath),
        kind: 'lint' as const,
        line: message.line ?? 0,
        message: message.message,
        rule: message.ruleId ?? null,
      })),
  );

const TypeErrorPattern = /^(.+?)\((\d+),\d+\): error (TS\d+: .+)$/;

export const typeFailuresOf = (output: string, workspaceDirectory: string): readonly Failure[] =>
  stripAnsi(output)
    .split('\n')
    .flatMap(line => {
      const match = TypeErrorPattern.exec(line.trim());
      return match === null
        ? []
        : [{ file: `${workspaceDirectory}/${match[1] ?? ''}`, kind: 'type' as const, line: Number(match[2]), message: match[3] ?? '' }];
    });

const FormatPattern = /^\[warn\] (?!Code style issues)(.+)$/;

export const formatFailuresOf = (output: string): readonly Failure[] =>
  stripAnsi(output)
    .split('\n')
    .flatMap(line => {
      const match = FormatPattern.exec(line.trim());
      return match === null ? [] : [{ file: match[1] ?? '', kind: 'format' as const }];
    });

const SpellingPattern = /^(.+?):(\d+):\d+ - Unknown word \((.+?)\)/;

export const spellingFailuresOf = (output: string, root: string): readonly Failure[] =>
  stripAnsi(output)
    .split('\n')
    .flatMap(line => {
      const match = SpellingPattern.exec(line.trim());
      return match === null
        ? []
        : [{ file: relativeTo(root, match[1] ?? ''), kind: 'spelling' as const, line: Number(match[2]), word: match[3] ?? '' }];
    });

export const failureLine = (failure: Failure): string => {
  switch (failure.kind) {
    case 'test':
      return failure.expected === null
        ? `FAIL ${failure.file} > ${failure.name}: ${failure.message}`
        : `FAIL ${failure.file} > ${failure.name}: expected ${failure.expected}, received ${failure.received ?? '?'}`;
    case 'lint':
      return `${failure.file}:${failure.line} ${failure.message}${failure.rule === null ? '' : ` (${failure.rule})`}`;
    case 'type':
      return `${failure.file}:${failure.line} ${failure.message}`;
    case 'format':
      return `${failure.file} is not formatted by Prettier`;
    case 'spelling':
      return `${failure.file}:${failure.line} unknown word "${failure.word}"`;
    case 'error':
    case 'forced':
      return failure.message;
  }
};

const Nouns: Record<Failure['kind'], [string, string]> = {
  error: ['step error', 'step errors'],
  forced: ['failure', 'failures'],
  format: ['unformatted file', 'unformatted files'],
  lint: ['lint error', 'lint errors'],
  spelling: ['unknown word', 'unknown words'],
  test: ['failing test', 'failing tests'],
  type: ['type error', 'type errors'],
};

const KindOrder: readonly Failure['kind'][] = ['test', 'lint', 'type', 'format', 'spelling', 'error', 'forced'];

const fileOf = (failure: Failure): null | string => ('file' in failure ? basename(failure.file) : null);

const singleDetailOf = (failure: Failure): string => {
  switch (failure.kind) {
    case 'test':
      return `in ${basename(failure.file)} (${failure.name})`;
    case 'lint':
      return `in ${basename(failure.file)}:${failure.line}${failure.rule === null ? '' : ` (${failure.rule})`}`;
    case 'type':
      return `in ${basename(failure.file)}:${failure.line} (${failure.message.split(':')[0] ?? ''})`;
    case 'spelling':
      return `in ${basename(failure.file)}:${failure.line} (${failure.word})`;
    case 'format':
      return basename(failure.file);
    case 'error':
    case 'forced':
      return failure.message;
  }
};

export const summaryOf =(failures: readonly Failure[]): string =>
  KindOrder.flatMap(kind => {
    const ofKind = failures.filter(failure => failure.kind === kind);
    if (ofKind.length === 0) {
      return [];
    }
    if (kind === 'error' || kind === 'forced') {
      return ofKind.map(failure => failureLine(failure));
    }
    const [one, many] = Nouns[kind];
    const [only] = ofKind;
    if (ofKind.length === 1 && only !== undefined) {
      return [`1 ${one} ${singleDetailOf(only)}`];
    }
    const files = [...new Set(ofKind.flatMap(failure => fileOf(failure) ?? []))];
    const where = files.length === 0 ? '' : ` in ${files.slice(0, 2).join(', ')}${files.length > 2 ? ` and ${files.length - 2} more` : ''}`;
    return [`${ofKind.length} ${ofKind.length === 1 ? one : many}${where}`];
  }).join('; ');

export const describeStatus = (body: string): string => {
  const room = DescriptionLimit - SimulatedSuffix.length;
  const trimmed = body.length > room ? `${body.slice(0, room - 1).trimEnd()}…` : body;
  return `${trimmed}${SimulatedSuffix}`;
};
