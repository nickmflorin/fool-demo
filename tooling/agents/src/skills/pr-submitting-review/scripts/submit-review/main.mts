import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';
import type { ComposedReviewFile } from '@tooling/monorepo/model';
import { ComposedReviewFileSchema } from '@tooling/monorepo/model';
import { SelectionProvenanceSchema } from '@tooling/monorepo/model/github/reviews/ledger';
import {
  ReviewSubmission,
  UnreconciledReviewError,
} from '@tooling/monorepo/model/github/reviews/submission';

import type { SubmitReviewEnvironment } from './types.mts';
import type { z } from 'zod';

import { originRepositoryOf } from '../../command-options.mts';

import { parseSubmitReviewArguments } from './arguments.mts';
import { ExitStatus, ExitStatusOfOutcome } from './constants.mts';
import { SubmitReviewInputError } from './errors.mts';

interface ParsedFileOptions<Value> {
  readonly path: string;
  readonly readText: SubmitReviewEnvironment['readText'];
  readonly schema: z.ZodType<Value, z.ZodTypeDef, unknown>;
}

const parsedFile = <Value,>({
  path,
  readText,
  schema,
}: ParsedFileOptions<Value>): Result<Value, SubmitReviewInputError> => {
  const text = readText(path);
  if (text.error !== undefined) {
    return { error: text.error };
  }
  const json = parseJson(text.data);
  if (json.error !== undefined) {
    return {
      error: new SubmitReviewInputError({ cause: json.error, detail: json.error.message, path }),
    };
  }
  const parsed = schema.safeParse(json.data);
  if (!parsed.success) {
    return {
      error: new SubmitReviewInputError({
        cause: parsed.error,
        detail: parsed.error.message,
        path,
      }),
    };
  }
  return { data: parsed.data };
};

const composedOf = (
  path: null | string,
  readText: SubmitReviewEnvironment['readText'],
): Result<ComposedReviewFile, SubmitReviewInputError> =>
  path === null
    ? { data: { items: [] } }
    : parsedFile({ path, readText, schema: ComposedReviewFileSchema });

/**
 * Reconciles a pull request's review ledger with GitHub and creates, holds or submits one review
 * round from the submit-review command line, then prints the submission's report and returns the
 * exit status.
 *
 * An items file may carry a lead section, which the round records and its review body opens with.
 * An items file whose items carry a relation to the lead with no lead section is refused.
 *
 * Where the ledger could not adopt a review GitHub accepted, the command also prints, on stderr,
 * the duplicates repaired before that failure.
 */
export const main = (
  argv: readonly string[],
  { dependencies, readText }: SubmitReviewEnvironment,
): ExitStatus | ReturnType<typeof exitStatusOf> => {
  const { data, error } = parseSubmitReviewArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const repository = data.repository ?? originRepositoryOf(dependencies.git);
  if (repository === null) {
    stdout.error(
      'submit-review: the repository is not named by --repository or by the origin remote.',
    );
    return ExitStatus.Failed;
  }
  const composed = composedOf(data.itemsFile, readText);
  if (composed.error !== undefined) {
    stdout.error(`submit-review: ${composed.error.message}`);
    return ExitStatus.Failed;
  }
  const selection = parsedFile({
    path: data.selectionFile,
    readText,
    schema: SelectionProvenanceSchema,
  });
  if (selection.error !== undefined) {
    stdout.error(`submit-review: ${selection.error.message}`);
    return ExitStatus.Failed;
  }
  const report = ReviewSubmission.at(dependencies).run({
    confirmedAbsent: data.confirmedAbsent,
    confirmedEvent: data.confirmedEvent,
    event: data.event,
    force: data.force,
    items: composed.data.items,
    lead: composed.data.lead,
    mode: data.mode,
    owner: repository.owner,
    post: data.post,
    pullRequest: data.pullRequest,
    repo: repository.repository,
    selection: selection.data,
  });
  if (report.error !== undefined) {
    stdout.error(`submit-review: ${report.error.message}`);
    if (report.error instanceof UnreconciledReviewError && report.error.duplicates !== undefined) {
      stdout.error(
        `submit-review: duplicates repaired before the failure: ${JSON.stringify(
          report.error.duplicates,
          null,
          2,
        )}`,
      );
    }
    return ExitStatus.Failed;
  }
  stdout.write(JSON.stringify(report.data, null, 2));
  return ExitStatusOfOutcome[report.data.outcome];
};
