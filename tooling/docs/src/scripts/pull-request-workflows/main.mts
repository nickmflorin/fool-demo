import { readFileSync } from 'node:fs';

import type { InvalidFileError, Result, UnreadableFileError } from '@tooling/lib/errors';
import { FindingSeverity } from '@tooling/monorepo/config/documentation/diagrams/flow-regions';
import { Paths } from '@tooling/monorepo/config/paths';
import type { GeneratedFilesCheckOutcome, IRepository } from '@tooling/monorepo/model';

import { FlowWeb } from '../../diagrams/pull-request-workflow/flow-web.mts';
import { syncPageRegions } from '../../regions/index.mts';

interface FlowWebCheckOutcome extends GeneratedFilesCheckOutcome {
  readonly warnings: readonly string[];
}

interface PageSyncOutcome extends GeneratedFilesCheckOutcome {
  readonly path: string;
}

const flowWebOf = (
  repository: IRepository,
): Result<FlowWeb, InvalidFileError | UnreadableFileError> =>
  FlowWeb.read(
    readFileSync(repository.resolve(Paths.docs.references.workflows['flow-web'].source), 'utf8'),
  );

const failureLinesOf = ({ code, message }: GeneratedFilesCheckOutcome): string[] => {
  switch (code) {
    case 0:
      return [];
    case 1:
      return [message];
  }
};

const syncPagesOf = ({
  check,
  repository,
  web,
}: {
  readonly check: boolean;
  readonly repository: IRepository;
  readonly web: FlowWeb;
}): Promise<readonly PageSyncOutcome[]> =>
  Promise.all(
    Array.from(
      web.regionBodies(repository.flowRegions(web.subjects)).byPage,
      async ([path, regions]) => ({
        ...(await syncPageRegions({
          check,
          path,
          regions,
          repository,
          runCommand: `yarn ${web.command}`,
          source: web.source,
        })),
        path,
      }),
    ),
  );

/**
 * Writes the flow web's SVGs and the page regions it claims, and returns the path of each file
 * written.
 */
export const writeFlowWeb = async (
  repository: IRepository,
): Promise<Result<readonly string[], InvalidFileError | UnreadableFileError>> => {
  const web = flowWebOf(repository);
  if (web.error !== undefined) {
    return web;
  }
  return {
    data: [
      ...web.data.write(repository),
      ...(await syncPagesOf({ check: false, repository, web: web.data })).map(({ path }) => path),
    ],
  };
};

/**
 * Checks the flow web's SVGs, its claimed page regions and its workflow drawing against their
 * sources, and returns the verdict with the warning findings listed apart from the message.
 */
export const checkFlowWeb = async (repository: IRepository): Promise<FlowWebCheckOutcome> => {
  const web = flowWebOf(repository);
  if (web.error !== undefined) {
    return { code: 1, message: web.error.message, warnings: [] };
  }
  const staleness = web.data.check(repository);
  const pages = await syncPagesOf({ check: true, repository, web: web.data });
  const { findings } = repository.workflowDrawing(web.data.resolution.claims);
  const { findings: claimFindings } = repository.flowRegions(web.data.subjects);
  const failures = [
    ...failureLinesOf(staleness),
    ...pages.flatMap(failureLinesOf),
    ...findings.map(finding => finding.line),
    ...claimFindings
      .filter(finding => finding.severity === FindingSeverity.Error)
      .map(finding => finding.line),
  ];
  const warnings = claimFindings
    .filter(finding => finding.severity === FindingSeverity.Warning)
    .map(finding => finding.line);
  return failures.length === 0
    ? {
        code: 0,
        message: [staleness.message, ...pages.map(page => page.message)].join('\n'),
        warnings,
      }
    : { code: 1, message: failures.join('\n'), warnings };
};
