import { z } from 'zod';

import type { ApiContext } from './api.mts';
import type { Finding } from '../../index.mts';

import { AnnotationsPerRequest } from '../../index.mts';

import { request } from './api.mts';

const CheckRunSchema = z.object({ id: z.number().int() });

/**
 * Splits findings into request-sized groups.
 *
 * @param {readonly Finding[]} findings The findings to publish.
 *
 * @returns {Finding[][]} Groups of at most {@link AnnotationsPerRequest} findings.
 */
export const batchAnnotations = (findings: readonly Finding[]): Finding[][] =>
  [...Array(Math.ceil(findings.length / AnnotationsPerRequest)).keys()].map(group =>
    findings.slice(group * AnnotationsPerRequest, (group + 1) * AnnotationsPerRequest),
  );

const toAnnotation = (finding: Finding) => ({
  annotation_level: finding.level,
  end_column: finding.column,
  end_line: finding.line,
  message: finding.message,
  path: finding.path,
  start_column: finding.column,
  start_line: finding.line,
  title: finding.rule,
});

/**
 * Defines what the finished check run reports.
 *
 * The run reports neutral rather than success, because it is a reporting channel and not a gate:
 * the lint job beside it is what goes red, and a success tick carrying twenty warnings misreports
 * them.
 */
const CheckRunConclusion = 'neutral';

/**
 * Publishes findings as annotations on one check run against the branch's head.
 *
 * @param {ApiContext} context How the API is reached.
 * @param {{ findings: readonly Finding[], headSha: string, name: string, summary: string }} report
 *   The check run's name and summary, the commit it is attached to, and what to annotate.
 *
 * @returns {Promise<number>} The id of the check run that was created.
 */
export const publishAnnotations = async (
  context: ApiContext,
  report: {
    readonly findings: readonly Finding[];
    readonly headSha: string;
    readonly name: string;
    readonly summary: string;
  },
): Promise<number> => {
  const batches = batchAnnotations(report.findings);
  const output = {
    annotations: (batches.at(0) ?? []).map(toAnnotation),
    summary: report.summary,
    title: report.name,
  };
  const created = CheckRunSchema.parse(
    await request(context, `/repos/${context.repository}/check-runs`, {
      body: JSON.stringify({
        conclusion: CheckRunConclusion,
        head_sha: report.headSha,
        name: report.name,
        output,
        status: 'completed',
      }),
      method: 'POST',
    }),
  );

  for (const group of batches.slice(1)) {
    await request(context, `/repos/${context.repository}/check-runs/${created.id}`, {
      body: JSON.stringify({
        output: { ...output, annotations: group.map(toAnnotation) },
      }),
      method: 'PATCH',
    });
  }
  return created.id;
};
