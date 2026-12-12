/**
 * The `trouble` command: switches the write-time injector, lists the catalogue, reports what the
 * sessions met, and plants defects on a branch.
 */
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

import type { PlantOptions, PlantResult } from '../plant.mts';
import type { TroubleSettings } from '../settings.mts';

import { Catalogue } from '../catalogue.mts';
import { listLedgers } from '../ledger.mts';
import {
  clearState,
  DemoModeVariable,
  readSchedule,
  readState,
  resolveSettings,
  troubleDirectoryOf,
  writeState,
} from '../settings.mts';

export const Usage = `Usage: yarn workspace @larder/demo trouble <command> [options]

Commands:
  on                                   switch the write-time injector on
                                       (sessions also need ${DemoModeVariable}=1)
  off                                  switch it off
  rate <0..1>                          the share of product writes that get a defect
  schedule <file>|clear                plant by a schedule instead of by rate (JSON:
                                       {"injections":[{"agent"?,"write","defect"?}]})
  list                                 the catalogue: each defect, the stage that catches it and
                                       who fixes it
  status                               the switches, where each came from, and what each session met
  plant <branch> --defects <ids> [--file <path>] [--message <text>] [--no-push] [--remote <name>]
                                       commit defects onto a branch
  reset                                forget the switches and every session's record

Options: --json prints JSON; --profile <name> reads that run profile instead of the active one.
Precedence: a profile that turns trouble off, then trouble on|off|rate|schedule state, then the
active profile's "trouble", then the defaults.`;

export interface TroubleEnvironment {
  readonly checkoutRoot: string;
  readonly cwd: string;
  readonly mainCheckoutRoot: string;
  readonly plant: (options: PlantOptions) => PlantResult;
  readonly removeDirectory: (path: string) => void;
  readonly writeError: (text: string) => void;
  readonly writeOutput: (text: string) => void;
}

interface Parsed {
  readonly command: string;
  readonly flags: ReadonlyMap<string, string | true>;
  readonly positional: readonly string[];
}

const ValueFlags = new Set(['--defects', '--file', '--message', '--profile', '--remote']);

export const parseArguments = (argv: readonly string[]): Parsed => {
  const [command = 'status', ...rest] = argv;
  const flags = new Map<string, string | true>();
  const positional: string[] = [];
  for (let index = 0; index < rest.length; index += 1) {
    const word = rest[index] ?? '';
    if (ValueFlags.has(word)) {
      flags.set(word, rest[index + 1] ?? '');
      index += 1;
    } else if (word.startsWith('--')) {
      const parts = word.split('=', 2);
      flags.set(parts.at(0) ?? word, parts.at(1) ?? true);
    } else {
      positional.push(word);
    }
  }
  return { command, flags, positional };
};

const onNoteOf = ({ enabled, profile }: TroubleSettings): string =>
  enabled
    ? `; sessions need ${DemoModeVariable}=1`
    : `; nothing is planted while profile ${String(profile)} is active, which turns trouble off`;

const stringFlag = (parsed: Parsed, name: string): string | undefined => {
  const value = parsed.flags.get(name);
  return typeof value === 'string' && value !== '' ? value : undefined;
};

/**
 * Runs one `trouble` command and returns its exit status.
 */
export const main = (argv: readonly string[], environment: TroubleEnvironment): number => {
  const parsed = parseArguments(argv);
  const json = parsed.flags.has('--json');
  const { mainCheckoutRoot, writeError, writeOutput } = environment;
  const print = (value: unknown, text: string): void => {
    writeOutput(json ? `${JSON.stringify(value)}\n` : `${text}\n`);
  };
  const profile = stringFlag(parsed, '--profile');
  const settingsNow = () =>
    resolveSettings(mainCheckoutRoot, profile === undefined ? {} : { profile });

  switch (parsed.command) {
    case 'list': {
      const rows = Catalogue.map(({ by, id, plantable, rule, stage, title, tool, writeTime }) => ({
        by,
        id,
        plantable,
        rule,
        stage,
        title,
        tool,
        writeTime,
      }));
      if (json) {
        for (const row of rows) {
          writeOutput(`${JSON.stringify({ kind: 'trouble.defect', ...row })}\n`);
        }
        return 0;
      }
      const width = Math.max(...rows.map(row => row.id.length));
      writeOutput(
        `${rows
          .map(
            row =>
              `${row.id.padEnd(width)}  ${row.stage.padEnd(11)} ${row.tool.padEnd(10)} ` +
              `fixed by ${row.by.padEnd(9)} ` +
              `${row.writeTime ? 'write' : '     '} ` +
              `${row.plantable ? 'plant' : '     '}  ${row.title}`,
          )
          .join('\n')}\n`,
      );
      return 0;
    }
    case 'off':
    case 'on': {
      writeState(mainCheckoutRoot, {
        ...readState(mainCheckoutRoot),
        enabled: parsed.command === 'on',
      });
      const settings = settingsNow();
      print(
        { enabled: settings.enabled, kind: 'trouble.settings', rate: settings.rate },
        `trouble ${parsed.command}: rate ${String(settings.rate)}` +
          (settings.schedule === null ? '' : `, schedule ${settings.schedulePath ?? ''}`) +
          (parsed.command === 'on' ? onNoteOf(settings) : ''),
      );
      return 0;
    }
    case 'plant': {
      const branch = parsed.positional.at(0);
      const defects = (stringFlag(parsed, '--defects') ?? '')
        .split(',')
        .map(id => id.trim())
        .filter(id => id !== '');
      if (branch === undefined || defects.length === 0) {
        writeError(`${Usage}\n`);
        return 2;
      }
      const file = stringFlag(parsed, '--file');
      const message = stringFlag(parsed, '--message');
      try {
        const result = environment.plant({
          branch,
          cwd: environment.checkoutRoot,
          defects,
          ...(file === undefined ? {} : { file }),
          ...(message === undefined ? {} : { message }),
          push: !parsed.flags.has('--no-push'),
          remote: stringFlag(parsed, '--remote') ?? 'origin',
        });
        print(
          { kind: 'trouble.planted', ...result },
          [
            `${result.branch}: ` +
              (result.planted.length === 0
                ? 'nothing planted'
                : `${result.commit.slice(0, 8)} on ${result.base.slice(0, 8)}`) +
              (result.pushed ? ', pushed' : ''),
            ...result.planted.map(
              entry =>
                `  ${entry.defect} in ${entry.file}:${String(entry.line)} ` +
                `(caught at ${entry.stage})`,
            ),
            ...result.skipped.map(entry => `  skipped ${entry.defect}: ${entry.reason}`),
          ].join('\n'),
        );
        return result.planted.length === 0 ? 1 : 0;
      } catch (error) {
        writeError(`trouble plant: ${error instanceof Error ? error.message : String(error)}\n`);
        return 1;
      }
    }
    case 'reset': {
      clearState(mainCheckoutRoot);
      environment.removeDirectory(join(troubleDirectoryOf(mainCheckoutRoot), 'sessions'));
      print({ kind: 'trouble.reset' }, 'trouble reset: switches and session records cleared');
      return 0;
    }
    case 'rate': {
      const rate = Number(parsed.positional[0]);
      if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
        writeError('trouble rate takes a number from 0 to 1\n');
        return 2;
      }
      writeState(mainCheckoutRoot, { ...readState(mainCheckoutRoot), rate });
      print({ kind: 'trouble.settings', rate }, `trouble rate ${String(rate)}`);
      return 0;
    }
    case 'schedule': {
      const target = parsed.positional.at(0);
      if (target === undefined) {
        writeError(`${Usage}\n`);
        return 2;
      }
      if (target === 'clear') {
        writeState(mainCheckoutRoot, { ...readState(mainCheckoutRoot), schedule: null });
        print({ kind: 'trouble.settings', schedule: null }, 'trouble schedule cleared');
        return 0;
      }
      const path = isAbsolute(target) ? target : resolve(environment.cwd, target);
      if (!existsSync(path)) {
        writeError(`trouble schedule: no file at ${path}\n`);
        return 2;
      }
      try {
        readSchedule(path);
      } catch (error) {
        writeError(`trouble schedule: ${path} is not a schedule: ${String(error)}\n`);
        return 2;
      }
      writeState(mainCheckoutRoot, { ...readState(mainCheckoutRoot), schedule: path });
      print({ kind: 'trouble.settings', schedule: path }, `trouble schedule ${path}`);
      return 0;
    }
    case 'status': {
      const settings = settingsNow();
      const sessions = listLedgers(mainCheckoutRoot).map(ledger => ({
        injections: ledger.injections.map(({ defect, file, fixedBy, line, stage, status }) => ({
          defect,
          file,
          fixedBy,
          line,
          stage,
          status,
        })),
        openFindings: ledger.open.length,
        session: ledger.session,
        writes: ledger.writes,
      }));
      const status = {
        enabled: settings.enabled,
        kind: 'trouble.status',
        maxPerAgent: settings.maxPerAgent,
        profile: settings.profile,
        rate: settings.rate,
        schedule: settings.schedulePath,
        sessions,
        sources: settings.sources,
      };
      print(
        status,
        [
          `injector: ${settings.enabled ? 'on' : 'off'} (${settings.sources.enabled})` +
            `, rate ${String(settings.rate)} (${settings.sources.rate})` +
            `, schedule ${settings.schedulePath ?? 'none'} (${settings.sources.schedule})` +
            `, at most ${String(settings.maxPerAgent)} per agent` +
            (settings.profile === null ? '' : `, profile ${settings.profile}`),
          `sessions also need ${DemoModeVariable}=1 in their environment`,
          ...sessions.flatMap(session => [
            `session ${session.session}: ${String(session.injections.length)} planted, ` +
              `${String(session.openFindings)} finding(s) open`,
            ...session.injections.map(
              injection =>
                `  ${injection.defect} in ${injection.file}:${String(injection.line)}: ` +
                injection.status +
                (injection.fixedBy === null ? '' : ` by ${injection.fixedBy}`),
            ),
          ]),
        ].join('\n'),
      );
      return 0;
    }
    default: {
      writeError(`${Usage}\n`);
      return 2;
    }
  }
};
