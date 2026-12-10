import type { RepairResult, ScannedFinding } from '../ledger/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  refuse,
  repeatedOption,
} from '../cli/command.mts';
import { relativeTo, resolveLedgerFile } from '../ledger/paths.mts';
import {
  applyRepairs,
  describeFinding,
  parseRepairChoice,
  publicFinding,
  scanLedger,
} from '../ledger/repair.mts';

export const help = [
  {
    prints: 'Findings with ids, then the repairs applied and what remains',
    section: 'Ledger',
    usage: 'doctor [--file <path>]... [--apply <finding-id>=<repair>]...',
    writes:
      'Without `--apply`, nothing: prints each finding of `check` over the ledger (or the named ' +
      'files) with an id, the file, the field and the repairs on offer. With `--apply`, performs ' +
      'the chosen repairs: `default` (restore the field to its schema default; refused for a ' +
      'required field with none), `set:<value>` (replace the field with a validated value), ' +
      '`drop` (remove an unknown key, a dangling list entry or the block the finding names), ' +
      '`quarantine` (move the file unmodified into `quarantine/<timestamp>-<name>`). Writes only ' +
      'the files an `--apply` names, through a temporary file and a rename, then runs `check` ' +
      'again',
  },
];

const summarize = (findings: readonly ScannedFinding[]): string =>
  findings.length === 0 ? 'no findings' : findings.map(describeFinding).join('\n');

const publicResult = ({ file, findingId, message, name, raw }: RepairResult) => ({
  file,
  findingId,
  message,
  name,
  raw,
});

export const run = defineCommand({
  options: ['file', 'apply'],
  run: (args, io) => {
    noExtraPositionals(args, 0);
    const { git, ledger, root, settings } = open(io);
    const files = repeatedOption(args, 'file').map(given =>
      relativeTo(root, resolveLedgerFile(given, { cwd: io.cwd, root })),
    );
    const choices = repeatedOption(args, 'apply').map(text => {
      const parsed = parseRepairChoice(text);
      if (!parsed.ok) {
        refuse(parsed.message);
      }
      return parsed;
    });

    if (choices.length === 0) {
      const findings = scanLedger(ledger, git, io.now(), {
        files: files.length > 0 ? files : null,
      });
      return {
        data: { findings: findings.map(publicFinding) },
        message: summarize(findings),
        ok: true,
      };
    }

    const { remaining, results } = applyRepairs(root, git, choices, { now: io.now(), settings });
    const scoped =
      files.length > 0 ? remaining.filter(finding => files.includes(finding.file)) : remaining;
    const lines = results.map(
      result =>
        `${result.ok ? 'applied' : 'refused'} ` +
        `${result.findingId}=${result.name}${result.raw === undefined ? '' : `:${result.raw}`}: ` +
        `${result.message}`,
    );
    lines.push(scoped.length === 0 ? 'remaining: none' : `remaining:\n${summarize(scoped)}`);
    return {
      data: {
        applied: results.filter(result => result.ok).map(publicResult),
        refused: results.filter(result => !result.ok).map(publicResult),
        remaining: scoped.map(publicFinding),
      },
      message: lines.join('\n'),
      ok: results.every(result => result.ok),
    };
  },
});
