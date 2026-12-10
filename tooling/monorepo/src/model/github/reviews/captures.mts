import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { z } from 'zod';
import { parseJson } from '@tooling/lib/parse-json';

import type { CapturedCall, IReviewCaptures, ReviewCapturesOptions } from './types.mts';

import { ReviewWriteClass } from '../../../config/pull-requests/review-write-classes.mts';

import { pathSegmentOf } from './path-segment.mts';
import { WriteTargetSchema } from './schemas.mts';

const CapturedCallSchema = z.object({
  body: z.string(),
  pullRequest: z.number().int().positive().nullable(),
  target: WriteTargetSchema,
  writeClass: z.nativeEnum(ReviewWriteClass),
}) satisfies z.ZodType<CapturedCall, z.ZodTypeDef, unknown>;

const SessionLevelFileStem = 'session';

/**
 * Keeps one session's denied review-class posts, a file per pull request.
 *
 * A refused GraphQL review names no pull request, so a capture with none is kept in one
 * session-level file beside the per-pull-request files.
 */
export class ReviewCaptures implements IReviewCaptures {
  readonly #directory: string;
  readonly #sessionId: string;

  private constructor({ directory, sessionId }: ReviewCapturesOptions) {
    this.#directory = directory;
    this.#sessionId = sessionId;
  }

  #pathFor(pullRequest: null | number): string {
    const fileStem = pullRequest === null ? SessionLevelFileStem : String(pullRequest);
    return join(
      this.#directory,
      pathSegmentOf(this.#sessionId),
      `${pathSegmentOf(fileStem)}.jsonl`,
    );
  }

  public static at(
    directory: string,
    { sessionId }: Omit<ReviewCapturesOptions, 'directory'>,
  ): ReviewCaptures {
    return new ReviewCaptures({ directory, sessionId });
  }

  public read(pullRequest: null | number): CapturedCall[] {
    const path = this.#pathFor(pullRequest);
    if (!existsSync(path)) {
      return [];
    }
    return readFileSync(path, 'utf8')
      .split('\n')
      .flatMap(line => {
        const { data, error } = parseJson(line);
        if (error) {
          return [];
        }
        const parsed = CapturedCallSchema.safeParse(data);
        return parsed.success ? [parsed.data] : [];
      });
  }

  public record(call: CapturedCall): void {
    const path = this.#pathFor(call.pullRequest);
    const line = JSON.stringify(call);
    if (existsSync(path) && readFileSync(path, 'utf8').split('\n').includes(line)) {
      return;
    }
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${line}\n`);
  }
}
