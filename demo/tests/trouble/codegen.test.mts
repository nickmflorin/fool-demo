import { describe, expect, it } from 'vitest';

import type { CodeEvent } from '../../trouble/codegen.mts';
import type { Ledger, LedgerInjection } from '../../trouble/ledger.mts';

import { checkPass, gitPass, held, written } from '../../trouble/codegen.mts';
import { emptyLedger } from '../../trouble/ledger.mts';

const File = 'packages/pantry/src/expiry-days.mts';

const planted = (change: Partial<LedgerInjection>): LedgerInjection => ({
  agentId: 'agent-1',
  at: '2026-12-11T00:00:00.000Z',
  by: 'autofix',
  defect: 'let-const',
  file: File,
  findingId: null,
  fixedBy: null,
  id: 'inj1',
  line: 5,
  marker: 'let MillisecondsPerDay = 86_400_000;',
  rule: 'prefer-const',
  stage: 'stop',
  status: 'planted',
  tool: 'eslint',
  toolUseId: 'toolu_1',
  ...change,
});

const kinds = (events: readonly CodeEvent[]): string[] =>
  events.map(event =>
    event.kind === 'finding.fixed'
      ? `fixed:${event.by}@${event.stage}`
      : event.kind === 'finding.raised'
        ? `raised:${event.tool}${event.injected ? '*' : ''}@${event.stage}`
        : event.kind === 'check.run'
          ? `check:${event.check}:${event.state}@${event.stage}`
          : `written:${event.stage}`,
  );

const reader =
  (files: Record<string, string>) =>
  (file: string): null | string =>
    files[file] ?? null;

describe('the code-generation events', () => {
  it('records a formatting slip raised and fixed by the formatter after the write', () => {
    const ledger: Ledger = {
      ...emptyLedger('s'),
      injections: [
        planted({
          by: 'formatter',
          defect: 'format-slip',
          marker: 'const MillisecondsPerDay   =   86_400_000;',
          rule: 'prettier',
          stage: 'after-write',
          tool: 'prettier',
        }),
      ],
    };
    const { events, ledger: after } = checkPass(ledger, {
      agentId: 'agent-1',
      files: [File],
      read: reader({ [File]: 'const MillisecondsPerDay = 86_400_000;\n' }),
      stage: 'after-write',
      text: `check-runner rewrote 1 file(s):\nprettier: ${File}`,
    });
    expect(kinds(events)).toEqual([
      'check:format:passed@after-write',
      'raised:prettier*@after-write',
      'fixed:formatter@after-write',
    ]);
    expect(after.injections[0]?.status).toBe('fixed');
  });

  it('records an autofix at Stop for a planted let', () => {
    const { events } = checkPass(
      { ...emptyLedger('s'), injections: [planted({})] },
      {
        agentId: null,
        files: null,
        read: reader({ [File]: 'const MillisecondsPerDay = 86_400_000;\n' }),
        stage: 'stop',
        text: `check-runner rewrote 1 file(s):\neslint: ${File}`,
      },
    );
    expect(kinds(events)).toEqual([
      'check:lint:passed@stop',
      'raised:eslint*@stop',
      'fixed:autofix@stop',
    ]);
  });

  it('records nothing for a planted defect the agent removed before any check reported it', () => {
    const { events, ledger } = written(
      { ...emptyLedger('s'), injections: [planted({ by: 'agent', defect: 'unused-variable' })] },
      {
        agentId: null,
        file: File,
        lines: 1,
        read: reader({ [File]: 'const MillisecondsPerDay = 86_400_000;\n' }),
        tool: 'Edit',
      },
    );
    expect(events.filter(event => event.kind !== 'code.written')).toEqual([]);
    expect(ledger.injections[0]?.status).toBe('withdrawn');
  });

  it('raises a held finding at Stop, marks the planted one, and records the agent fixing it', () => {
    const ledger: Ledger = {
      ...emptyLedger('s'),
      injections: [
        planted({
          by: 'agent',
          defect: 'unused-variable',
          marker: '  const draftTotal = 0;',
          rule: '@typescript-eslint/no-unused-vars',
        }),
      ],
    };
    const stop = checkPass(ledger, {
      agentId: null,
      files: null,
      read: reader({ [File]: 'x\n  const draftTotal = 0;\n' }),
      stage: 'stop',
      text:
        'check-runner (at-stop) holds the turn on 2 finding(s).\n\neslint: 2 finding(s) to resolve before the turn ends.\n' +
        `${File}:6:9 'draftTotal' is assigned a value but never used. (@typescript-eslint/no-unused-vars)\n` +
        'services/api/src/router.mts:3:1 Unexpected any. Specify a different type. (@typescript-eslint/no-explicit-any)',
    });
    expect(kinds(stop.events)).toEqual([
      'check:lint:failed@stop',
      'raised:eslint*@stop',
      'raised:eslint@stop',
    ]);
    expect(stop.ledger.injections[0]?.status).toBe('raised');
    expect(stop.ledger.open).toHaveLength(2);

    const edit = written(stop.ledger, {
      agentId: null,
      file: File,
      lines: 1,
      read: reader({ [File]: 'x\n' }),
      tool: 'Edit',
    });
    expect(kinds(edit.events)).toEqual(['written:written', 'fixed:agent@stop']);

    const clean = checkPass(edit.ledger, {
      agentId: null,
      files: null,
      read: reader({ [File]: 'x\n' }),
      stage: 'stop',
      text: '',
    });
    expect(kinds(clean.events)).toEqual(['check:lint:passed@stop', 'fixed:agent@stop']);
    expect(clean.ledger.open).toEqual([]);
  });

  it('never counts a finding fixed by a pass that does not run its tool', () => {
    const stop = checkPass(emptyLedger('s'), {
      agentId: null,
      files: null,
      read: reader({}),
      stage: 'stop',
      text: `cspell: 1 finding(s).\n${File}:8:52 - Unknown word (untill) fix: (until)`,
    });
    const afterWrite = checkPass(stop.ledger, {
      agentId: null,
      files: [File],
      read: reader({}),
      stage: 'after-write',
      text: '',
    });
    expect(kinds(afterWrite.events)).toEqual(['check:format:passed@after-write']);
    expect(afterWrite.ledger.open).toHaveLength(1);
  });

  it('records a refused commit and the passing one after it', () => {
    const text =
      `eslint-typed: 1 finding(s).\n${File}:16:22 Expected '===' and instead saw '=='. (eqeqeq)\n` +
      'check-runner (at-commit) refuses the commit on 1 finding(s).';
    const refused = gitPass(emptyLedger('s'), {
      agentId: null,
      committed: null,
      failed: true,
      read: reader({}),
      stage: 'commit',
      text,
    });
    expect(kinds(refused.events)).toEqual([
      'check:lint:failed@commit',
      'raised:eslint@commit',
      'check:lint:failed@commit',
    ]);
    const passed = gitPass(refused.ledger, {
      agentId: null,
      committed: [File],
      failed: false,
      read: reader({}),
      stage: 'commit',
      text: 'pre-commit: 3s\n[feat/x 1234567] feat: add it',
    });
    expect(kinds(passed.events)).toEqual(['fixed:agent@commit', 'check:lint:passed@commit']);
  });

  it('records a held write', () => {
    expect(kinds(held({ agentId: 'a', file: File, lines: 20, rules: 3, tool: 'Write' }))).toEqual([
      'written:held',
      'check:rules:failed@write-gate',
    ]);
  });
});
