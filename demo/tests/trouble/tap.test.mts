import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { TroubleEnvironment } from '../../trouble/command/main.mts';

import { main } from '../../trouble/command/main.mts';
import { editedLinesOf, observeHookRun, observeShell } from '../../trouble/hook-tap.mts';
import { readLedger } from '../../trouble/ledger.mts';
import { resolveSettings, writeState } from '../../trouble/settings.mts';

import { SampleSource } from './fixtures.mts';

const File = 'packages/pantry/src/expiry-days.mts';

let root: string;

const writePayload = (toolUseId: string, file = File) => ({
  agent_id: 'agent-1',
  agent_type: 'planned-code-writer',
  cwd: root,
  hook_event_name: 'PostToolUse',
  session_id: 'session-1',
  tool_input: { content: SampleSource, file_path: join(root, file) },
  tool_name: 'Write',
  tool_use_id: toolUseId,
});

const touched = (payload: unknown, env: Record<string, string>) =>
  observeHookRun(
    {
      checkoutRoot: root,
      hook: 'record-touched-checkout',
      mainCheckoutRoot: root,
      outcome: null,
      payload,
    },
    { env, random: () => 0 },
  );

describe('the trouble tap', () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'trouble-test-'));
    mkdirSync(join(root, 'packages/pantry/src'), { recursive: true });
    mkdirSync(join(root, 'demo/profiles'), { recursive: true });
    writeFileSync(join(root, File), SampleSource);
  });

  afterEach(() => {
    rmSync(root, { force: true, recursive: true });
  });

  describe('the settings', () => {
    it('takes the state over the active profile, and the profile over the defaults', () => {
      expect(resolveSettings(root)).toMatchObject({
        enabled: false,
        rate: 0.35,
        sources: { enabled: 'default' },
      });
      writeFileSync(join(root, 'demo/profiles/active'), 'offline\n');
      writeFileSync(
        join(root, 'demo/profiles/offline.json'),
        JSON.stringify({
          agents: 'live',
          ci: 'simulated',
          description: 'Live agents on the local fake GitHub',
          github: 'simulated',
          name: 'offline',
          pace: 20,
          teammate: true,
          trouble: { enabled: true, rate: 0.6 },
        }),
      );
      expect(resolveSettings(root)).toMatchObject({
        enabled: true,
        profile: 'offline',
        rate: 0.6,
        sources: { enabled: 'profile', rate: 'profile' },
      });
      writeState(root, { enabled: false });
      expect(resolveSettings(root)).toMatchObject({
        enabled: false,
        rate: 0.6,
        sources: { enabled: 'state', rate: 'profile' },
      });
    });
  });

  describe('a profile that turns trouble off', () => {
    beforeEach(() => {
      writeFileSync(join(root, 'demo/profiles/active'), 'live\n');
      writeFileSync(
        join(root, 'demo/profiles/live.json'),
        JSON.stringify({
          agents: 'live',
          ci: 'simulated',
          description: 'Live agents on real GitHub',
          github: 'real',
          name: 'live',
          pace: 20,
          teammate: true,
          trouble: { ciFailures: 1, enabled: false, rate: 0 },
        }),
      );
      writeState(root, { enabled: true, rate: 1 });
    });

    it('keeps it off over a state left switched on', () => {
      expect(resolveSettings(root)).toMatchObject({
        enabled: false,
        sources: { enabled: 'profile' },
      });
    });

    it('leaves a write in a demo session as the agent wrote it', () => {
      touched(writePayload('t1'), { LARDER_DEMO: '1' });

      expect(readFileSync(join(root, File), 'utf8')).toBe(SampleSource);
    });
  });

  describe('the write-time injector', () => {
    it('does nothing in a session without demo mode', () => {
      writeState(root, { enabled: true, rate: 1 });
      const events = touched(writePayload('t1'), {});
      expect(events.map(event => event.kind)).toStrictEqual(['code.written']);
      expect(readFileSync(join(root, File), 'utf8')).toBe(SampleSource);
    });

    it('does nothing while switched off, even in demo mode', () => {
      touched(writePayload('t1'), { LARDER_DEMO: '1' });
      expect(readFileSync(join(root, File), 'utf8')).toBe(SampleSource);
    });

    it('plants once per write, and records it in the session ledger', () => {
      writeState(root, { enabled: true, rate: 1 });
      touched(writePayload('t1'), { LARDER_DEMO: '1' });
      const changed = readFileSync(join(root, File), 'utf8');
      expect(changed).not.toBe(SampleSource);
      const ledger = readLedger(root, 'session-1');
      expect(ledger.injections).toHaveLength(1);
      expect(ledger.injections[0]).toMatchObject({
        agentId: 'agent-1',
        file: File,
        status: 'planted',
      });
      expect(ledger.writes).toStrictEqual({ 'agent-1': 1 });
      touched(writePayload('t1'), { LARDER_DEMO: '1' });
      expect(readLedger(root, 'session-1').injections).toHaveLength(1);
    });

    it('never touches a file outside the dummy product', () => {
      writeState(root, { enabled: true, rate: 1 });
      mkdirSync(join(root, 'demo/trouble'), { recursive: true });
      writeFileSync(join(root, 'demo/trouble/x.mts'), SampleSource);
      touched(writePayload('t2', 'demo/trouble/x.mts'), { LARDER_DEMO: '1' });
      expect(readFileSync(join(root, 'demo/trouble/x.mts'), 'utf8')).toBe(SampleSource);
    });

    it('follows a schedule to the write it names', () => {
      writeFileSync(
        join(root, 'schedule.json'),
        JSON.stringify({
          injections: [{ agent: 'planned-code-writer', defect: 'misspelling', write: 2 }],
        }),
      );
      writeState(root, { enabled: true, schedule: join(root, 'schedule.json') });
      touched(writePayload('t1'), { LARDER_DEMO: '1' });
      expect(readFileSync(join(root, File), 'utf8')).toBe(SampleSource);
      touched(writePayload('t2'), { LARDER_DEMO: '1' });
      expect(readLedger(root, 'session-1').injections[0]?.defect).toBe('misspelling');
    });
  });

  describe('the shell tap', () => {
    it('reads a refused commit from the Bash failure', () => {
      const events = observeShell(
        {
          cwd: root,
          error: [
            'eslint-typed: 1 finding(s).',
            `${File}:16:22 Expected '===' and instead saw '=='. (eqeqeq)`,
            'check-runner (at-commit) refuses the commit on 1 finding(s).',
          ].join('\n'),
          hook_event_name: 'PostToolUseFailure',
          session_id: 'session-1',
          tool_input: { command: "git commit -m 'feat: add it'" },
          tool_name: 'Bash',
        },
        { checkoutRoot: root, mainCheckoutRoot: root },
      );
      expect(
        events.map(event => `${event.kind}:${'stage' in event ? event.stage : ''}`),
      ).toStrictEqual(['check.run:commit', 'finding.raised:commit', 'check.run:commit']);
    });

    it('ignores a command that is no commit or push', () => {
      expect(
        observeShell(
          {
            hook_event_name: 'PostToolUse',
            session_id: 'session-1',
            tool_input: { command: 'git status' },
            tool_name: 'Bash',
          },
          { checkoutRoot: root, mainCheckoutRoot: root },
        ),
      ).toStrictEqual([]);
    });
  });

  describe('the trouble command', () => {
    const run = (argv: readonly string[]) => {
      const output: string[] = [];
      const errors: string[] = [];
      const environment: TroubleEnvironment = {
        checkoutRoot: root,
        cwd: root,
        mainCheckoutRoot: root,
        plant: () => {
          throw new Error('not in this test');
        },
        removeDirectory: path => {
          rmSync(path, { force: true, recursive: true });
        },
        writeError: text => errors.push(text),
        writeOutput: text => output.push(text),
      };
      const status = main(argv, environment);
      return { errors: errors.join(''), output: output.join(''), status };
    };

    it('switches the injector and reports it as JSON', () => {
      expect(run(['on']).status).toBe(0);
      expect(run(['rate', '0.5']).status).toBe(0);
      const status = JSON.parse(run(['status', '--json']).output) as Record<string, unknown>;
      expect(status).toMatchObject({ enabled: true, kind: 'trouble.status', rate: 0.5 });
      run(['off']);
      expect(resolveSettings(root).enabled).toBe(false);
    });

    it('refuses a rate out of range and a schedule that is not one', () => {
      expect(run(['rate', '2']).status).toBe(2);
      writeFileSync(join(root, 'bad.json'), '{"nope":1}');
      expect(run(['schedule', 'bad.json']).status).toBe(2);
    });

    it('lists the catalogue as JSON Lines', () => {
      const lines = run(['list', '--json']).output.trim().split('\n');
      expect(lines.length).toBeGreaterThan(8);
      expect(JSON.parse(lines[0] ?? '{}')).toMatchObject({
        id: 'format-slip',
        kind: 'trouble.defect',
      });
    });
  });

  describe('editedLinesOf', () => {
    it('names the lines an Edit wrote, and none for a Write', () => {
      const source = 'one\ntwo\nthree\nfour\n';
      expect([
        ...(editedLinesOf({ tool_input: { new_string: 'two\nthree', old_string: 'x' } }, source) ??
          []),
      ]).toStrictEqual([2, 3]);
      expect(editedLinesOf({ tool_input: { content: source } }, source)).toBeNull();
      expect([
        ...(editedLinesOf({ tool_input: { edits: [{ new_string: 'four' }] } }, source) ?? []),
      ]).toStrictEqual([4]);
    });
  });
});
