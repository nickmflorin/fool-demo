import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';
import type { GitHubRateLimit } from '@tooling/monorepo/model/github/client';
import {
  CommandNotStartedError,
  GitHubRefusedError,
  UnreadableResponseError,
} from '@tooling/monorepo/model/github/client';

import type { IncludedResponse, RateLimitOfOptions, SchemaOf } from './types.mts';
import type { CommandError } from '../git/index.mts';
import type { z } from 'zod';

import {
  BodyRateLimitHttpStatuses,
  GhErrorPrefix,
  GhHttpStatusSuffix,
  HeaderLineBreak,
  IncludedResponseParts,
  IncludedStatusLine,
  RateLimitHttpStatuses,
  RateLimitReason,
  RefusedReasonEllipsis,
  RefusedReasonMaxLength,
  RefusedReasonSeparator,
  RetryAfterHeader,
} from './constants.mts';
import {
  ExhaustedRateLimitHeadersSchema,
  GraphqlErrorsSchema,
  NotStartedCauseSchema,
  RateLimitBodySchema,
  RefusedBodySchema,
  RefusedHttpStatusSchema,
  RetryAfterSecondsSchema,
} from './schemas.mts';

const refusedHttpStatusOf = ({ detail, status }: CommandError): null | number => {
  if (status === null) {
    return null;
  }
  const parsed = RefusedHttpStatusSchema.safeParse(GhHttpStatusSuffix.exec(detail)?.at(1));
  return parsed.success ? parsed.data : null;
};

/**
 * Parses a `gh` command's JSON output with the given schema, and fails as an unreadable
 * response where the output is not JSON or does not match the schema.
 */
export const responseOf = <Output,>(
  schema: SchemaOf<Output>,
  output: string,
): Result<Output, UnreadableResponseError> => {
  const { data, error } = parseJson(output);
  if (error !== undefined) {
    return { error: new UnreadableResponseError({ cause: error, detail: error.message }) };
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return {
      error: new UnreadableResponseError({ cause: parsed.error, detail: parsed.error.message }),
    };
  }
  return { data: parsed.data };
};

type RefusedError = NonNullable<z.infer<typeof RefusedBodySchema>['errors']>[number];

const refusedErrorReasonOf = (refusedError: RefusedError): string => {
  if (typeof refusedError === 'string') {
    return refusedError;
  }
  if (refusedError.message !== undefined && refusedError.message !== '') {
    return refusedError.message;
  }
  return [refusedError.resource, refusedError.field, refusedError.code]
    .filter(part => part !== undefined && part !== '')
    .join(' ');
};

const cappedReasonOf = (stated: string): string => {
  if (stated.length <= RefusedReasonMaxLength) {
    return stated;
  }
  const kept = stated.slice(0, RefusedReasonMaxLength - RefusedReasonEllipsis.length);
  return `${kept}${RefusedReasonEllipsis}`;
};

const refusedReasonOf = ({ detail }: CommandError, body: string): string => {
  const { data, error } = responseOf(RefusedBodySchema, body);
  const reason =
    error === undefined
      ? [data.message ?? '', ...(data.errors ?? []).map(refusedErrorReasonOf)]
          .filter(part => part !== '')
          .join(RefusedReasonSeparator)
      : '';
  return cappedReasonOf(
    reason === ''
      ? detail.replace(GhHttpStatusSuffix, '').replace(GhErrorPrefix, '').trim()
      : reason,
  );
};

const headerEntriesOf = (line: string): [string, string][] => {
  const colon = line.indexOf(':');
  if (colon <= 0) {
    return [];
  }
  return [[line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()]];
};

/**
 * Splits the output of `gh api --include` into the response's body and its headers, keyed by the
 * lowercased header name, and reads output that opens on no status line as a body alone.
 *
 * With `--include`, `gh api` prints the status line and the headers before the body, on a success
 * and on a failure alike.
 */
export const includedResponseOf = (output: string): IncludedResponse => {
  const parts = IncludedResponseParts.exec(output);
  if (parts === null) {
    return { body: output, headers: new Map() };
  }
  /* istanbul ignore next -- both groups take part in every match, so no fallback can run */
  const [head, body] = [parts.at(1) ?? '', parts.at(2) ?? ''];
  return {
    body,
    headers: new Map(head.split(HeaderLineBreak).flatMap(headerEntriesOf)),
  };
};

const statedRateLimitOf = (headers: ReadonlyMap<string, string>): GitHubRateLimit => {
  const retryAfter = RetryAfterSecondsSchema.safeParse(headers.get(RetryAfterHeader));
  const reset = ExhaustedRateLimitHeadersSchema.safeParse(Object.fromEntries(headers));
  return {
    resetsAtEpochSeconds: reset.success ? reset.data : null,
    retryAfterSeconds: retryAfter.success ? retryAfter.data : null,
  };
};

const rateLimitOf = ({
  headers,
  httpStatus,
  reason,
}: RateLimitOfOptions): GitHubRateLimit | null => {
  if (!RateLimitHttpStatuses.has(httpStatus) || !RateLimitReason.test(reason)) {
    return null;
  }
  return statedRateLimitOf(headers);
};

const bodyRateLimitReasonOf = (body: string): string => {
  const { data, error } = responseOf(RateLimitBodySchema, body);
  if (error !== undefined) {
    return '';
  }
  const messages = (data.errors ?? []).map(({ message }) => message);
  return messages.length === 0 ? (data.message ?? '') : messages.join(RefusedReasonSeparator);
};

const graphqlRateLimitRefusalOf = (error: CommandError): GitHubRefusedError | null => {
  if (error.status === null) {
    return null;
  }
  const httpStatus = Number(IncludedStatusLine.exec(error.stdout)?.at(1));
  if (!BodyRateLimitHttpStatuses.has(httpStatus)) {
    return null;
  }
  const { body, headers } = includedResponseOf(error.stdout);
  const reason = bodyRateLimitReasonOf(body);
  if (!RateLimitReason.test(reason)) {
    return null;
  }
  return new GitHubRefusedError({
    cause: error,
    httpStatus,
    rateLimit: statedRateLimitOf(headers),
    reason: cappedReasonOf(reason),
  });
};

/**
 * Classifies a failed `gh` command as one that never started, a refusal GitHub answered with a 4xx
 * status or with a body naming a rate limit, or a failure that may have reached GitHub, which is
 * returned as it came.
 *
 * GitHub can refuse a GraphQL write under its rate limit with status 200, and `gh` then may print
 * no `(HTTP NNN)` suffix, so the status alone does not mark that refusal.
 */
export const failureOf = (
  error: CommandError,
): CommandError | CommandNotStartedError | GitHubRefusedError => {
  const notStarted = NotStartedCauseSchema.safeParse(error.cause);
  if (notStarted.success) {
    return new CommandNotStartedError({ cause: error, code: notStarted.data.code });
  }
  const httpStatus = refusedHttpStatusOf(error);
  if (httpStatus === null) {
    return graphqlRateLimitRefusalOf(error) ?? error;
  }
  const { body, headers } = includedResponseOf(error.stdout);
  const reason = refusedReasonOf(error, body);
  return new GitHubRefusedError({
    cause: error,
    httpStatus,
    rateLimit: rateLimitOf({ headers, httpStatus, reason }),
    reason,
  });
};

/**
 * Parses a GraphQL response's JSON with the given schema, and fails as an unreadable response where
 * the output is not JSON, the body reports errors, or the data does not match the schema.
 */
export const graphqlResponseOf = <Output,>(
  schema: SchemaOf<Output>,
  output: string,
): Result<Output, UnreadableResponseError> => {
  const { data, error } = parseJson(output);
  if (error !== undefined) {
    return { error: new UnreadableResponseError({ cause: error, detail: error.message }) };
  }
  const reported = GraphqlErrorsSchema.safeParse(data);
  if (reported.success) {
    return {
      error: new UnreadableResponseError({
        cause: reported.data,
        detail: reported.data.errors.map(({ message }) => message).join('; '),
      }),
    };
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return {
      error: new UnreadableResponseError({ cause: parsed.error, detail: parsed.error.message }),
    };
  }
  return { data: parsed.data };
};
