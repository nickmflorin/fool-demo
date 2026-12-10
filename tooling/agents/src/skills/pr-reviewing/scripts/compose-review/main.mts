import type { ArgumentsWriter } from '@larder/node-lib/cli';
import { ArgumentsError, ArgumentsErrorKind, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import type { Result } from '@tooling/lib/errors';
import { CompositionPart, PartStatus } from '@tooling/monorepo/config/pull-requests/composition';
import type { FeedbackDraft, ReviewLead, ReviewPart } from '@tooling/monorepo/model';
import {
  CorrectnessProvenance,
  OpenEarlierFindings,
  ReviewComposer,
  ReviewLeadFile,
  ReviewPartFile,
} from '@tooling/monorepo/model';

import type {
  ComposePartArgument,
  ComposeReviewEnvironment,
  ComposeReviewFailure,
  CompositionFileReadOptions,
  FiledPartArgument,
} from './types.mts';

import { parseComposeReviewArguments } from './arguments.mts';
import {
  ExitStatus,
  LeadFileFlag,
  UnledFeedbackGuidance,
  UnprovenCorrectnessGuidance,
} from './constants.mts';

const StdoutWriter: ArgumentsWriter = Object.freeze({
  error: (text: string) => stdout.error(text),
  out: (text: string) => stdout.write(text),
});

const fileOf = <Model,>(
  path: string,
  { readText, toModel }: CompositionFileReadOptions<Model>,
): Result<Model, ComposeReviewFailure> => {
  const text = readText(path);
  return text.error === undefined ? toModel({ path, text: text.data }) : { error: text.error };
};

const filedPartOf = <Item,>(
  { path, status }: FiledPartArgument,
  options: CompositionFileReadOptions<ReviewPartFile<Item>>,
): Result<ReviewPart<Item>, ComposeReviewFailure> => {
  const file = fileOf(path, options);
  return file.error === undefined ? file.data.partWith(status) : { error: file.error };
};

const partOf = <Item,>(
  argument: ComposePartArgument,
  options: CompositionFileReadOptions<ReviewPartFile<Item>>,
): Result<ReviewPart<Item>, ComposeReviewFailure> => {
  switch (argument.status) {
    case PartStatus.Failed:
    case PartStatus.TurnedOff:
      return argument.file === undefined
        ? { data: { status: argument.status } }
        : filedPartOf({ path: argument.file, status: argument.status }, options);
    case PartStatus.Returned:
      return filedPartOf({ path: argument.file, status: argument.status }, options);
  }
};

const requestedOf = (
  path: null | string,
  readText: ComposeReviewEnvironment['readText'],
): Result<readonly FeedbackDraft[], ComposeReviewFailure> => {
  if (path === null) {
    return { data: [] };
  }
  const file = fileOf(path, { readText, toModel: text => ReviewPartFile.ofDrafts(text) });
  return file.error === undefined ? { data: file.data.items } : { error: file.error };
};

const leadOf = (
  path: null | string,
  readText: ComposeReviewEnvironment['readText'],
): Result<ReviewLead | undefined, ComposeReviewFailure> => {
  if (path === null) {
    return { data: undefined };
  }
  const file = fileOf(path, { readText, toModel: text => ReviewLeadFile.of(text) });
  return file.error === undefined ? { data: file.data.lead } : { error: file.error };
};

/**
 * Merges the rules, lens and correctness parts into one composed item list, with the lens part over
 * the rules part over the correctness part where they overlap, writes the composed items to
 * `--output-file` for `submit-review --items-file`, records the composition in the review procedure
 * log, and returns the exit status without posting.
 *
 * Drafts passed through `--requested-file` compose beside the correctness drafts, marked as the
 * developer's request, whatever status the correctness part ended with. A correctness draft that no
 * feedback-triager returned in the session is refused, with nothing written or recorded.
 *
 * A lead section passed through `--lead-file` is written beside the composed items, for the review
 * body to open with. An item that carries a relation to the lead is refused where no lead section
 * is passed, with nothing written or recorded.
 *
 * A proposal in the rules or lens part is refused, because a proposal is added at the developer's
 * request and never by a review agent.
 *
 * The earlier review rounds' open findings can hold the composed event at `REQUEST_CHANGES`, so
 * the run fails where the origin remote names no GitHub repository or where the pull request's
 * review state cannot be read from GitHub. A review ledger that cannot be read is noted on
 * standard error, and the run then counts no open earlier finding.
 */
export const main = (
  argv: readonly string[],
  {
    correctnessProvenance,
    git,
    github,
    readLedger,
    readText,
    recordComposed,
    writeText,
  }: ComposeReviewEnvironment,
): ExitStatus | ReturnType<typeof exitStatusOf> => {
  const { data, error } = parseComposeReviewArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, StdoutWriter);
  }
  const rules = partOf(data.rules, { readText, toModel: file => ReviewPartFile.ofItems(file) });
  if (rules.error !== undefined) {
    stdout.error(`compose-review: ${rules.error.message}`);
    return ExitStatus.Failed;
  }
  const lenses = partOf(data.lenses, { readText, toModel: file => ReviewPartFile.ofItems(file) });
  if (lenses.error !== undefined) {
    stdout.error(`compose-review: ${lenses.error.message}`);
    return ExitStatus.Failed;
  }
  const correctness = partOf(data.correctness, {
    readText,
    toModel: file => ReviewPartFile.ofDrafts(file),
  });
  if (correctness.error !== undefined) {
    stdout.error(`compose-review: ${correctness.error.message}`);
    return ExitStatus.Failed;
  }
  const requested = requestedOf(data.requestedFile, readText);
  if (requested.error !== undefined) {
    stdout.error(`compose-review: ${requested.error.message}`);
    return ExitStatus.Failed;
  }
  const lead = leadOf(data.leadFile, readText);
  if (lead.error !== undefined) {
    stdout.error(`compose-review: ${lead.error.message}`);
    return ExitStatus.Failed;
  }
  const originUrl = git.getOriginUrl();
  const repository = originUrl === null ? null : gitHubRepositoryOf(originUrl);
  if (repository === null) {
    stdout.error('compose-review: the origin remote does not name a GitHub repository.');
    return ExitStatus.Failed;
  }
  const { failure, findings } = OpenEarlierFindings.read({
    coordinates: {
      owner: repository.owner,
      pullRequest: data.pullRequest,
      repo: repository.repository,
    },
    github,
    readLedger,
  });
  if (failure !== null) {
    stdout.error(`compose-review: ${failure.message} Reading without the ledger.`);
  }
  if (findings.error !== undefined) {
    stdout.error(`compose-review: ${findings.error.message}`);
    return ExitStatus.Failed;
  }
  const composer = ReviewComposer.of({
    correctness: correctness.data,
    defectsSource: data.defectsSource,
    lead: lead.data,
    lenses: lenses.data,
    openEarlierFindings: findings.data,
    requested: requested.data,
    rules: rules.data,
  });
  if (composer.agentProposalRefusal !== null) {
    stdout.error(`compose-review: ${composer.agentProposalRefusal.message}`);
    return ExitStatus.Failed;
  }
  const unproven = CorrectnessProvenance.refusalIn(
    correctnessProvenance,
    correctness.data.items ?? [],
  );
  if (unproven !== null) {
    stdout.error(`compose-review: ${unproven.message}\n${UnprovenCorrectnessGuidance}`);
    return ExitStatus.Failed;
  }
  const unled = composer.unledRefusal(LeadFileFlag);
  if (unled !== null) {
    return exitStatusOf(
      new ArgumentsError({
        detail: `${unled.message}\n${UnledFeedbackGuidance}`,
        kind: ArgumentsErrorKind.Invalid,
      }),
      StdoutWriter,
    );
  }
  const itemsFile = writeText({ path: data.outputFile, text: composer.postedFileText });
  if (itemsFile.error !== undefined) {
    stdout.error(`compose-review: ${itemsFile.error.message}`);
    return ExitStatus.Failed;
  }
  const recorded = recordComposed({
    defects: composer.composition.parts[CompositionPart.Defects],
    pullRequest: data.pullRequest,
  });
  stdout.write(
    composer.reportText({ itemsFile: itemsFile.data, pullRequest: data.pullRequest, recorded }),
  );
  if (!recorded) {
    stdout.error(
      'compose-review: the composition was not recorded because CLAUDE_CODE_SESSION_ID is unset, ' +
        'so the compose step stays unsettled, and the review-procedure Stop hook holds the ' +
        'review until a run inside a session records it.',
    );
    return ExitStatus.Unrecorded;
  }
  return ExitStatus.Succeeded;
};
