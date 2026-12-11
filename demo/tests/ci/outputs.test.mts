import { describe, expect, it } from 'vitest';

import {
  DescriptionLimit,
  describeStatus,
  formatFailuresOf,
  lintFailuresOf,
  spellingFailuresOf,
  summaryOf,
  testFailuresOf,
  typeFailuresOf,
} from '../../ci/outputs.mts';

const Root = '/tmp/run';

const VitestReport = JSON.stringify({
  testResults: [
    {
      assertionResults: [
        { failureMessages: [], fullName: 'stockLevelOf reads stock above the threshold', status: 'passed' },
        {
          failureMessages: [
            "AssertionError: expected { label: '0 kg', status: 'low' } to strictly equal { label: '0 kg', status: 'out' }\n    at stack",
          ],
          fullName: 'stockLevelOf reads no stock',
          status: 'failed',
        },
      ],
      name: '/tmp/run/packages/pantry/tests/stock-level.test.mts',
      status: 'failed',
    },
    { assertionResults: [], message: 'Error: Cannot find module x\n  at y', name: '/tmp/run/packages/pantry/tests/broken.test.mts', status: 'failed' },
  ],
});

describe('testFailuresOf', () => {
  it('reads each failing test with its expected and received values', () => {
    const [first, second] = testFailuresOf(VitestReport, Root);
    expect(first).toStrictEqual({
      expected: "{ label: '0 kg', status: 'out' }",
      file: 'packages/pantry/tests/stock-level.test.mts',
      kind: 'test',
      message: "AssertionError: expected { label: '0 kg', status: 'low' } to strictly equal { label: '0 kg', status: 'out' }",
      name: 'stockLevelOf reads no stock',
      received: "{ label: '0 kg', status: 'low' }",
    });
    expect(second).toMatchObject({ file: 'packages/pantry/tests/broken.test.mts', message: 'Error: Cannot find module x', name: '(file)' });
  });
});

describe('lintFailuresOf', () => {
  it('keeps errors and drops warnings', () => {
    const report = JSON.stringify([
      {
        filePath: '/tmp/run/packages/pantry/src/stock-level.mts',
        messages: [
          { line: 18, message: "Expected '===' and instead saw '=='.", ruleId: 'eqeqeq', severity: 2 },
          { line: 3, message: 'a warning', ruleId: 'x', severity: 1 },
        ],
      },
    ]);
    expect(lintFailuresOf(report, Root)).toStrictEqual([
      { file: 'packages/pantry/src/stock-level.mts', kind: 'lint', line: 18, message: "Expected '===' and instead saw '=='.", rule: 'eqeqeq' },
    ]);
  });
});

describe('the text parsers', () => {
  it('reads a type error relative to its workspace', () => {
    expect(typeFailuresOf("src/a.mts(4,7): error TS2322: Type 'string' is not assignable to type 'number'.\nother", 'packages/pantry')).toStrictEqual([
      { file: 'packages/pantry/src/a.mts', kind: 'type', line: 4, message: "TS2322: Type 'string' is not assignable to type 'number'." },
    ]);
  });

  it('reads the files Prettier would change', () => {
    expect(formatFailuresOf('Checking formatting...\n[warn] packages/pantry/src/a.mts\n[warn] Code style issues found in the above file. Run Prettier with --write to fix.')).toStrictEqual([
      { file: 'packages/pantry/src/a.mts', kind: 'format' },
    ]);
  });

  it('reads the unknown words CSpell reports', () => {
    expect(spellingFailuresOf('/tmp/run/packages/pantry/src/a.mts:3:10 - Unknown word (stok)', Root)).toStrictEqual([
      { file: 'packages/pantry/src/a.mts', kind: 'spelling', line: 3, word: 'stok' },
    ]);
  });
});

describe('summaryOf', () => {
  it('counts the failures of each kind and names their files', () => {
    const failures = [...testFailuresOf(VitestReport, Root).slice(0, 1), ...lintFailuresOf(JSON.stringify([{ filePath: '/tmp/run/packages/pantry/src/stock-level.mts', messages: [{ line: 18, message: 'm', ruleId: 'eqeqeq', severity: 2 }] }]), Root)];
    expect(summaryOf(failures)).toBe('1 failing test in stock-level.test.mts (stockLevelOf reads no stock); 1 lint error in stock-level.mts:18 (eqeqeq)');
  });
});

describe('summaryOf with several failures of a kind', () => {
  it('counts them and names their files instead of each one', () => {
    const failure = (file: string, name: string) => ({ expected: null, file, kind: 'test' as const, message: 'm', name, received: null });
    expect(summaryOf([failure('a/x.test.mts', 'one'), failure('a/y.test.mts', 'two'), failure('a/x.test.mts', 'three')])).toBe(
      '3 failing tests in x.test.mts, y.test.mts',
    );
  });
});

describe('describeStatus', () => {
  it('ends every description with the simulated CI marker', () => {
    expect(describeStatus('1 failing test in stock-level.test.mts')).toBe('1 failing test in stock-level.test.mts (simulated CI)');
  });

  it('truncates a long description and keeps the marker', () => {
    const description = describeStatus('x'.repeat(400));
    expect(description).toHaveLength(DescriptionLimit);
    expect(description.endsWith('… (simulated CI)')).toBe(true);
  });
});
