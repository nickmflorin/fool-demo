/**
 * Proves that the files changed against a base ref differ from it only in what a sweep may touch,
 * and prints a verdict per file with the counts.
 *
 * The command exits with a failure code when any file fails its proof or is skipped.
 *
 * Arguments:
 * - `--base <ref>`: the ref to compare against, `HEAD` by default.
 * - `--scope <paths…>`: limits the proof to these paths.
 * - `--kind <kind>`: names the kind of sweep, one of `jsdoc`, `comments`, `prose` or `markdown`.
 * - `--durable`: lets a markdown file differ in a number, and in an identifier or inline code that
 *   holds no `/`, as a durable sweep's rewrite does.
 *
 * @example
 * yarn workspace @tooling/agents sweeps:prove
 *
 * @example
 * yarn workspace @tooling/agents sweeps:prove --base origin/main
 *
 * @example
 * yarn workspace @tooling/agents sweeps:prove --scope services/api/src docs/wiki
 *
 * @example
 * yarn workspace @tooling/agents sweeps:prove --kind markdown
 *
 * @example
 * yarn workspace @tooling/agents sweeps:prove --kind markdown --durable
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { Repository } from '@tooling/monorepo/model';

import { proofReportSummaryOf, proveArgumentsOf, proveChangedFiles } from '../../proofs/prove.mts';

const { root } = Repository.current();
const report = proveChangedFiles({ ...proveArgumentsOf(process.argv.slice(2)), root });
for (const line of proofReportSummaryOf(report)) {
  stdout.write(line);
}
if (report.failed > 0 || report.skipped > 0) {
  process.exitCode = 1;
}
