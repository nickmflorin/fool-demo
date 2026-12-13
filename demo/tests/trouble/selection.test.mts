import { describe, expect, it } from 'vitest';

import type { Ledger, LedgerInjection } from '../../trouble/ledger.mts';

import { emptyLedger } from '../../trouble/ledger.mts';
import { chooseDefect, decide, scheduledFor, WriteTimeDefects } from '../../trouble/selection.mts';

import { SampleSource } from './fixtures.mts';

const File = 'packages/pantry/src/expiry-days.mts';

const injection = (change: Partial<LedgerInjection>): LedgerInjection => ({
  agentId: null,
  at: '2026-12-11T00:00:00.000Z',
  by: 'autofix',
  defect: 'let-const',
  file: File,
  findingId: null,
  fixedBy: null,
  id: 'abc',
  line: 1,
  marker: 'x',
  rule: 'prefer-const',
  stage: 'stop',
  status: 'planted',
  tool: 'eslint',
  toolUseId: null,
  ...change,
});

const context = { agentKey: 'agent-1', agentType: 'planned-code-writer', file: File, write: 2 };
const byRate = { maxPerAgent: 3, rate: 0.5, schedule: null };

describe('scheduledFor', () => {
  const schedule = {
    injections: [{ agent: 'planned-code-writer', defect: 'misspelling', write: 2 }, { write: 4 }],
  };

  it('fires on the agent type and write the entry names', () => {
    expect(scheduledFor(schedule, context)?.defect).toBe('misspelling');
    expect(scheduledFor(schedule, { ...context, agentType: 'lead' })).toBeUndefined();
    expect(scheduledFor(schedule, { ...context, write: 3 })).toBeUndefined();
  });

  it('fires an entry with no agent for any agent', () => {
    expect(scheduledFor(schedule, { ...context, agentType: 'lead', write: 4 })).toStrictEqual({
      write: 4,
    });
  });
});

describe('chooseDefect', () => {
  it('takes the named defect where it fits', () => {
    expect(
      chooseDefect(SampleSource, File, { named: 'loose-equality', planted: 0 })?.defect.id,
    ).toBe('loose-equality');
  });

  it('rotates by what the session already planted', () => {
    expect(chooseDefect(SampleSource, File, { planted: 0 })?.defect.id).toBe(
      WriteTimeDefects[0]?.id,
    );
    expect(chooseDefect(SampleSource, File, { planted: 1 })?.defect.id).toBe(
      WriteTimeDefects[1]?.id,
    );
  });

  it('falls through to the next defect that fits', () => {
    const source = 'export const total = (a: number): number => {\n  return a;\n};\n';
    expect(chooseDefect(source, File, { named: 'jsdoc-opener', planted: 0 })?.defect.id).toBe(
      'let-const',
    );
  });
});

describe('decide', () => {
  it('plants by rate below the threshold and not above it', () => {
    const ledger = emptyLedger('s');
    expect(
      decide(SampleSource, context, { ledger, random: () => 0.2, settings: byRate }),
    ).not.toBeNull();
    expect(
      decide(SampleSource, context, { ledger, random: () => 0.7, settings: byRate }),
    ).toBeNull();
  });

  it('stops at the per-agent cap', () => {
    const ledger: Ledger = {
      ...emptyLedger('s'),
      injections: [1, 2, 3].map(index =>
        injection({ agentId: 'agent-1', file: `other-${String(index)}.mts`, status: 'fixed' }),
      ),
    };
    expect(decide(SampleSource, context, { ledger, random: () => 0, settings: byRate })).toBeNull();
  });

  it('leaves a file alone while it holds an open defect', () => {
    const ledger: Ledger = { ...emptyLedger('s'), injections: [injection({})] };
    expect(decide(SampleSource, context, { ledger, random: () => 0, settings: byRate })).toBeNull();
  });

  it('follows the schedule in place of the rate', () => {
    const settings = {
      ...byRate,
      schedule: { injections: [{ defect: 'unused-variable', write: 2 }] },
    };
    const ledger = emptyLedger('s');
    expect(decide(SampleSource, context, { ledger, random: () => 0.99, settings })?.defect.id).toBe(
      'unused-variable',
    );
    expect(
      decide(SampleSource, { ...context, write: 1 }, { ledger, random: () => 0, settings }),
    ).toBeNull();
  });
});
