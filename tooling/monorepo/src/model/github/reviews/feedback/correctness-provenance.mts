import { z } from 'zod';

import type { FeedbackDraft } from './feedback-draft.mts';
import type { SessionTranscript } from '../../../claude/index.mts';

import { AgentId } from '../../../../config/generated/agent-ids.mts';
import {
  ReaderDraftsPart,
  ReaderDraftsRole,
} from '../../../../config/pull-requests/reader-drafts.mts';
import { Lazy } from '../../../base/lazy.mts';
import { DraftsBlocks } from '../reviewer-reports/drafts-blocks.mts';

import { UnprovenCorrectnessRefusal } from './errors.mts';
import { FeedbackItems } from './feedback-items.mts';
import { FeedbackKindSchema, FeedbackSourceSchema } from './model.mts';

const ReturnedDraftSchema = z.object({
  kind: FeedbackKindSchema,
  line: z.number().int().positive().optional(),
  path: z.string().min(1),
  sources: z.array(FeedbackSourceSchema).min(1),
});

/**
 * Resolves which correctness drafts a feedback-triager returned in a session, so a draft no triager
 * returned can be refused.
 */
export class CorrectnessProvenance {
  readonly #handbacks: readonly string[];
  readonly #returnedCounts = new Lazy((): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const draft of this.#handbacks.flatMap(message =>
      CorrectnessProvenance.#draftsOf(message),
    )) {
      const key = CorrectnessProvenance.#keyOf(draft);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  });

  private constructor(handbacks: readonly string[]) {
    this.#handbacks = handbacks;
  }

  /**
   * Reads the correctness drafts a feedback-triager's report hands back.
   */
  static #draftsOf(message: string): z.infer<typeof ReturnedDraftSchema>[] {
    return DraftsBlocks.of(message)
      .readableFor(ReaderDraftsRole.Triager)
      .flatMap(parts =>
        parts[ReaderDraftsPart.Correctness].flatMap(candidate => {
          const draft = ReturnedDraftSchema.safeParse(candidate);
          return draft.success ? [draft.data] : [];
        }),
      );
  }

  static #keyOf({ kind, line, path, sources }: z.infer<typeof ReturnedDraftSchema>): string {
    return JSON.stringify([
      kind,
      path,
      line ?? null,
      sources.map(source => FeedbackItems.sourceKeyOf(source)).toSorted(),
    ]);
  }

  static #lastHandbackOf(transcript: SessionTranscript): [] | [string] {
    if (transcript.contextName !== AgentId.FeedbackTriager) {
      return [];
    }
    return transcript.lastReport === null ? [] : [transcript.lastReport];
  }

  /**
   * Builds the provenance over triager answer messages already read, one message per answer.
   */
  public static of(handbacks: readonly string[]): CorrectnessProvenance {
    return new CorrectnessProvenance(handbacks);
  }

  /**
   * Reads the provenance from session transcripts, taking as each feedback-triager's answer its
   * last handback, or where it made none, its last assistant message that carries text.
   *
   * Claude Code records a background agent's result in the dispatching transcript as a launch line
   * alone, so the answer is read from the triager's own transcript.
   */
  public static ofTranscripts(transcripts: Iterable<SessionTranscript>): CorrectnessProvenance {
    return new CorrectnessProvenance(
      Array.from(transcripts, transcript =>
        CorrectnessProvenance.#lastHandbackOf(transcript),
      ).flat(),
    );
  }

  /**
   * Builds the refusal of the drafts {@link CorrectnessProvenance.unprovenIn} selects, or null
   * where it selects none.
   *
   * @param {() => CorrectnessProvenance | null} provenance
   *   The provenance, built only where `drafts` is not empty, or null where there is none.
   * @param {readonly FeedbackDraft[]} drafts The correctness drafts to check.
   */
  public static refusalIn(
    provenance: () => CorrectnessProvenance | null,
    drafts: readonly FeedbackDraft[],
  ): null | UnprovenCorrectnessRefusal {
    const unproven = CorrectnessProvenance.unprovenIn(provenance, drafts);
    return unproven.length === 0
      ? null
      : new UnprovenCorrectnessRefusal({ items: unproven.map(draft => draft.classified()) });
  }

  /**
   * Selects the drafts that match no draft a feedback-triager returned, as
   * {@link CorrectnessProvenance.unprovenAmong} selects them, or every draft where there is no
   * provenance.
   *
   * @param {() => CorrectnessProvenance | null} provenance
   *   The provenance, built only where `drafts` is not empty, or null where there is none.
   * @param {readonly FeedbackDraft[]} drafts The correctness drafts to check.
   */
  public static unprovenIn(
    provenance: () => CorrectnessProvenance | null,
    drafts: readonly FeedbackDraft[],
  ): readonly FeedbackDraft[] {
    if (drafts.length === 0) {
      return [];
    }
    return provenance()?.unprovenAmong(drafts) ?? drafts;
  }

  /**
   * Selects the drafts that match no draft a feedback-triager returned, each returned draft
   * matching one draft at most, along with every draft that carries the developer-request source.
   */
  public unprovenAmong(drafts: readonly FeedbackDraft[]): FeedbackDraft[] {
    const remaining = new Map(this.#returnedCounts.value);
    return drafts.filter(draft => {
      if (draft.isRequested) {
        return true;
      }
      const key = CorrectnessProvenance.#keyOf(draft.record);
      const count = remaining.get(key) ?? 0;
      remaining.set(key, count - 1);
      return count < 1;
    });
  }
}
