import { describe, expect, it } from 'vitest';

import { applyDefect, Catalogue, defectNamed, isProductFile } from '../../trouble/catalogue.mts';
import { findingIdOf, parseCheckOutput } from '../../trouble/findings.mts';

import { CommitRefusal, SampleSource, SampleSpec } from './fixtures.mts';

const SourcePath = 'packages/pantry/src/expiry-days.mts';
const SpecPath = 'packages/pantry/tests/expiry-days.test.mts';

describe('the catalogue', () => {
  it.each(Catalogue.filter(defect => defect.writeTime).map(defect => [defect.id, defect]))(
    'plants %s in a typical product file, leaving a marker only the defect holds',
    (_id, defect) => {
      const injection = defect.apply(SampleSource, SourcePath);
      expect(injection).not.toBeNull();
      expect(SampleSource).not.toContain(injection?.marker ?? '');
      expect(injection?.source.includes(injection.marker)).toBe(true);
      expect(injection?.source.split('\n')[(injection?.line ?? 0) - 1]).toContain(
        injection?.marker.trim().split('\n')[0],
      );
    },
  );

  it('makes each named change', () => {
    const marker = (id: string): string =>
      defectNamed(id)?.apply(SampleSource, SourcePath)?.marker ?? '';
    expect(marker('format-slip')).toBe('const MillisecondsPerDay   =   86_400_000;');
    expect(marker('let-const')).toBe('let MillisecondsPerDay = 86_400_000;');
    expect(marker('unused-variable')).toBe('  const draftTotal = 0;');
    expect(marker('loose-equality')).toBe('  if (item.expiresOn == undefined) {');
    expect(marker('jsdoc-opener')).toBe(
      ' * The number of days an opened item keeps until it should be used.',
    );
    expect(marker('explicit-any')).toContain('(item: any, today: string)');
    expect(marker('misspelling')).toContain('untill');
    expect(marker('floating-promise')).toBe('  Promise.resolve(item);');
  });

  it('plants a failing assertion only in a spec, and a type error only in source', () => {
    const assertion = defectNamed('failing-assertion');
    expect(assertion?.apply(SampleSource, SourcePath)).toBeNull();
    expect(assertion?.apply(SampleSpec, SpecPath)?.marker).toContain('.toBe(3)');
    expect(defectNamed('type-error')?.apply(SampleSpec, SpecPath)).toBeNull();
    expect(defectNamed('type-error')?.apply(SampleSource, SourcePath)?.marker).toContain(
      "plannedCount: number = 'none'",
    );
  });

  it('never plants the write-gate entry, which the real gate produces', () => {
    expect(defectNamed('gate-hold')?.apply(SampleSource, SourcePath)).toBeNull();
  });

  it('returns null where a defect has nowhere to go', () => {
    expect(defectNamed('loose-equality')?.apply('export const x = 1;\n', SourcePath)).toBeNull();
  });

  it('names a fresh variable where the usual name is taken', () => {
    const taken = SampleSource.replace(
      'MillisecondsPerDay = ',
      'draftTotal = 0;\nconst MillisecondsPerDay = ',
    );
    expect(defectNamed('unused-variable')?.apply(taken, SourcePath)?.marker).toContain(
      'draftTotal2',
    );
  });

  it('confines the injector to the dummy product', () => {
    expect(isProductFile('packages/pantry/src/expiry.mts')).toBe(true);
    expect(isProductFile('services/api/src/router.mts')).toBe(true);
    expect(isProductFile('clis/larder/src/format.mts')).toBe(true);
    expect(isProductFile('packages/units/tests/money.test.mts')).toBe(true);
    expect(isProductFile('demo/trouble/catalogue.mts')).toBe(false);
    expect(isProductFile('demo/tests/trouble/catalogue.test.mts')).toBe(false);
    expect(isProductFile('tooling/agents/src/hooks/run-hook.mts')).toBe(false);
    expect(isProductFile('packages/pantry/README.md')).toBe(false);
    expect(isProductFile('packages/pantry/vitest.config.mts')).toBe(false);
  });
});

describe('parseCheckOutput', () => {
  it('reads every section, rewrite and refusal of a commit', () => {
    const parsed = parseCheckOutput(CommitRefusal);
    expect(parsed.refused).toBe(true);
    expect(parsed.rewrote).toEqual([
      { file: 'packages/pantry/src/a.mts', label: 'eslint-typed' },
      { file: 'packages/pantry/src/b.mts', label: 'eslint-typed' },
    ]);
    const findings = parsed.sections.flatMap(section => section.findings);
    expect(findings.map(({ file, line, rule, tool }) => ({ file, line, rule, tool }))).toEqual([
      { file: 'packages/pantry/src/c.mts', line: 16, rule: 'eqeqeq', tool: 'eslint' },
      {
        file: 'packages/pantry/src/d.mts',
        line: 16,
        rule: '@typescript-eslint/no-unused-vars',
        tool: 'eslint',
      },
      { file: 'packages/pantry/src/e.mts', line: 8, rule: 'unknown-word', tool: 'cspell' },
      { file: 'packages/pantry/src/f.mts', line: 7, rule: 'jsdoc-shape', tool: 'jsdoc' },
      {
        file: 'packages/pantry/src/g.mts',
        line: 1,
        rule: 'code-quality/variable-economy',
        tool: 'rules',
      },
    ]);
    expect(findings[2]?.message).toBe('Unknown word (untill)');
    expect(findings[0]?.message).toBe("Expected '===' and instead saw '=='.");
  });

  it('reads a Stop hold and an after-edit rewrite', () => {
    const parsed = parseCheckOutput(
      'check-runner (at-stop) holds the turn on 1 finding(s).\n\neslint: 1 finding(s) to resolve before the turn ends.\n' +
        "packages/units/src/money.mts:3:7 'x' is assigned a value but never used. (@typescript-eslint/no-unused-vars)\n\n" +
        'check-runner rewrote 1 file(s):\nprettier: packages/units/src/money.mts',
    );
    expect(parsed.refused).toBe(true);
    expect(parsed.sections[0]?.count).toBe(1);
    expect(parsed.rewrote).toEqual([{ file: 'packages/units/src/money.mts', label: 'prettier' }]);
  });

  it('reads a validator that refused a commit', () => {
    const parsed = parseCheckOutput(
      [
        'validators: 1 finding(s).',
        'validators: `yarn workspace @tooling/agents validators docs:structure:check` exited 1',
        'docs:structure:check exited 1:',
        '❌ demo/README.md: The Trouble Injector > At write time: item-sentences is 4, above 3',
        '',
        'check-runner (at-commit) refuses the commit on 1 finding(s).',
      ].join('\n'),
    );
    expect(parsed.refused).toBe(true);
    expect(parsed.sections[0]?.tool).toBe('validators');
    expect(parsed.sections[0]?.findings.map(finding => finding.file)).toEqual(['demo/README.md']);
  });

  it('keeps a finding id across a moved line', () => {
    const at = (line: number) =>
      parseCheckOutput(
        `eslint: 1 finding(s).\npackages/units/src/a.mts:${String(line)}:1 Unexpected any. (@typescript-eslint/no-explicit-any)`,
      ).sections[0]?.findings[0]?.id;
    expect(at(3)).toBe(at(9));
    expect(at(3)).toBe(
      findingIdOf({
        file: 'packages/units/src/a.mts',
        message: 'Unexpected any.',
        rule: '@typescript-eslint/no-explicit-any',
        tool: 'eslint',
      }),
    );
  });
});

describe('misspelling', () => {
  it('never misspells a module specifier, and only touches the words inside a string', () => {
    const source = "export { isExpired } from './expiry.mts';\nexport const label = 'expiry';\n";
    const applied = defectNamed('misspelling')?.apply(source, SourcePath);
    expect(applied?.source).toContain("from './expiry.mts'");
    expect(applied?.source).toContain("label = 'expirey'");
  });
});

describe('floating-promise', () => {
  it('lands inside a spec callback, never a describe block', () => {
    const source = "describe('x', () => {\n  it('y', () => {\n    expect(1).toBe(1);\n  });\n});\n";
    const applied = defectNamed('floating-promise')?.apply(
      source,
      'packages/pantry/tests/x.test.mts',
    );
    expect(applied?.line).toBe(3);
    expect(applied?.marker).toBe('    Promise.resolve(null);');
  });
});

describe('applyDefect', () => {
  it('lands only on the lines it is given', () => {
    const source = 'let first = 1;\nconst second = 2;\n';
    const letConst = defectNamed('let-const');
    expect(letConst && applyDefect(letConst, source, SourcePath, new Set([1]))).toBeNull();
    expect(letConst && applyDefect(letConst, source, SourcePath, new Set([2]))?.line).toBe(2);
  });
});
