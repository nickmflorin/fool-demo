import { defineCommand, noExtraPositionals, open } from '../cli/command.mts';
import { describeFinding, publicFinding, scanLedger } from '../ledger/repair.mts';

export const help = [
  {
    prints:
      'Every finding (unparseable YAML, schema violations, dangling references, inconsistent ' +
      'history) by file and field, or `ok`; exits 1 on any `error` finding. The read-only ' +
      'detection half of `doctor`',
    section: 'Ledger',
    usage: 'check',
    writes: 'Nothing',
  },
];

export const run = defineCommand({
  run: (args, io) => {
    noExtraPositionals(args, 0);
    const { git, ledger } = open(io);
    const findings = scanLedger(ledger, git, io.now());
    const errors = findings.filter(finding => finding.severity === 'error').length;
    const data = {
      errors,
      findings: findings.map(publicFinding),
      warnings: findings.length - errors,
    };
    if (findings.length === 0) {
      return { data, message: 'ok', ok: true };
    }
    const lines = [
      ...findings.map(describeFinding),
      `${errors} error${errors === 1 ? '' : 's'}, ${data.warnings} ` +
        `warning${data.warnings === 1 ? '' : 's'}; run improve doctor for the repairs`,
    ];
    return { data, message: lines.join('\n'), ok: errors === 0 };
  },
});
