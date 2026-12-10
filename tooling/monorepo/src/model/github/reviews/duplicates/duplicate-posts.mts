import type {
  BodyRowDuplicate,
  ConversationCommentDuplicate,
  DuplicatePair,
  DuplicatePostFinding,
  DuplicatePostsInputs,
  DuplicatePostsLedger,
  DuplicatePostsRepairPlan,
  DuplicateSelection,
  DuplicateThreadContext,
  ReviewDuplicate,
  RewrittenDuplicate,
  ThreadCommentDuplicate,
  ThreadCommentKind,
} from './types.mts';

import {
  DuplicatePostBodyRowSource,
  DuplicatePostKind,
  DuplicatePostRepair,
  DuplicatePostRepairs,
} from '../../../../config/pull-requests/duplicate-posts.mts';
import { ReviewWriteClass } from '../../../../config/pull-requests/review-write-classes.mts';
import { Lazy } from '../../../base/lazy.mts';
import { AgentReplyMarker } from '../agent-reply-marker.mts';
import { PostedReviewBody } from '../feedback/posted-review-body.mts';
import { WritePayload } from '../write-payload.mts';

import { DuplicatePointer } from './duplicate-pointer.mts';

/**
 * Finds the posts the signed-in viewer repeated on a pull request: body rows, inline comments,
 * replies, conversation comments and submitted reviews.
 */
export class DuplicatePosts {
  readonly #inputs: DuplicatePostsInputs;
  readonly #threadOf = new Lazy(
    (): DuplicateThreadContext['threadOf'] =>
      new Map(
        this.#inputs.threads.flatMap(thread =>
          thread.comments.flatMap(({ id }) => (id === null ? [] : [[id, thread] as const])),
        ),
      ),
  );
  readonly #findings = new Lazy((): readonly DuplicatePostFinding[] => [
    ...DuplicatePosts.#bodyRowsOf(this.#inputs),
    ...DuplicatePosts.#inlineCommentsOf(this.#inputs, this.#threadOf.value),
    ...DuplicatePosts.#repliesOf(this.#inputs, this.#threadOf.value),
    ...DuplicatePosts.#conversationCommentsOf(this.#inputs),
    ...DuplicatePosts.#reviewsOf(this.#inputs),
  ]);

  private constructor(inputs: DuplicatePostsInputs) {
    this.#inputs = inputs;
  }

  public get findings(): readonly DuplicatePostFinding[] {
    return this.#findings.value;
  }

  static #bodyRowPlanned(
    plan: DuplicatePostsRepairPlan,
    finding: BodyRowDuplicate,
  ): DuplicatePostsRepairPlan {
    const rows = plan.bodyRowsByReview.get(finding.repeated.reviewId) ?? [];
    if (rows.some(({ repeated }) => repeated.itemId === finding.repeated.itemId)) {
      return plan;
    }
    return {
      ...plan,
      bodyRowsByReview: new Map([
        ...plan.bodyRowsByReview,
        [finding.repeated.reviewId, [...rows, finding]],
      ]),
    };
  }

  static #bodyRowsOf({ ledger, reviews }: DuplicatePostsInputs): readonly BodyRowDuplicate[] {
    return reviews.flatMap(({ body, id }) => {
      const pairs = [
        ...PostedReviewBody.of(body).repeatedRows.map(pair => ({
          ...pair,
          source: DuplicatePostBodyRowSource.Body,
        })),
        ...ledger.duplicateItemsOf(id).map(pair => ({
          ...pair,
          source: DuplicatePostBodyRowSource.Ledger,
        })),
      ];
      const byRepeated = [...new Map(pairs.map(pair => [pair.repeated, pair] as const)).values()];
      const keptIds = new Set(byRepeated.map(({ kept }) => kept));
      return byRepeated
        .filter(({ repeated }) => !keptIds.has(repeated))
        .map(({ kept, repeated, source }) => ({
          kept: { itemId: kept, reviewId: id },
          kind: DuplicatePostKind.BodyRow,
          repair: DuplicatePostRepairs[DuplicatePostKind.BodyRow],
          repeated: { itemId: repeated, reviewId: id },
          source,
        }));
    });
  }

  static #conversationCommentsOf({
    conversationComments,
    ledger,
    threads,
    viewer,
  }: DuplicatePostsInputs): readonly ConversationCommentDuplicate[] {
    const othersPostedAt = [
      ...conversationComments,
      ...threads.flatMap(({ comments }) => comments),
    ].flatMap(({ author, createdAt }) =>
      DuplicatePosts.#isViewer(author, viewer) ? [] : [createdAt],
    );
    return DuplicatePosts.#repeatsOf(
      conversationComments.flatMap(({ author, body, createdAt, id }) =>
        id === null ||
        !DuplicatePosts.#isViewer(author, viewer) ||
        DuplicatePointer.isPointer(body) ||
        WritePayload.isCommandComment({ body, writeClass: ReviewWriteClass.Comment })
          ? []
          : [{ body, createdAt, id, key: body }],
      ),
      {
        idOf: ({ id }) => id,
        isNamed: member => DuplicatePosts.#isAgentPost(member, ledger),
        isPairable: ({ kept, repeated }) =>
          (DuplicatePosts.#isAgentPost(kept, ledger) ||
            DuplicatePosts.#isAgentPost(repeated, ledger)) &&
          !othersPostedAt.some(moment =>
            DuplicatePosts.#isBetween(moment, kept.createdAt, repeated.createdAt),
          ),
        keyOf: ({ key }) => key,
      },
    ).map(({ kept, repeated }) => ({
      kept: { commentId: kept.id },
      kind: DuplicatePostKind.ConversationComment,
      repair: DuplicatePostRepairs[DuplicatePostKind.ConversationComment],
      repeated: { commentId: repeated.id },
    }));
  }

  static #inlineCommentsOf(
    { ledger, reviews, viewer }: DuplicatePostsInputs,
    threadOf: DuplicateThreadContext['threadOf'],
  ): readonly ThreadCommentDuplicate<typeof DuplicatePostKind.InlineComment>[] {
    return DuplicatePosts.#repeatsOf(
      reviews.flatMap(({ comments, submittedAt }) =>
        submittedAt === null
          ? []
          : comments.flatMap(({ anchor, body, id, isReply }) =>
              isReply || anchor === null || DuplicatePointer.isPointer(body)
                ? []
                : [
                    {
                      body,
                      id,
                      key: JSON.stringify([
                        anchor.commitSha,
                        anchor.path,
                        anchor.line,
                        anchor.side,
                        body,
                      ]),
                    },
                  ],
            ),
      ),
      {
        idOf: ({ id }) => id,
        isNamed: member => DuplicatePosts.#isAgentPost(member, ledger),
        isPairable: pair =>
          threadOf.get(pair.kept.id)?.isResolved !== true &&
          DuplicatePosts.#isPairableThreadPair(pair, { ledger, threadOf, viewer }),
        keyOf: ({ key }) => key,
      },
    ).map(pair =>
      DuplicatePosts.#threadCommentDuplicateOf(DuplicatePostKind.InlineComment, pair, {
        threadOf,
        viewer,
      }),
    );
  }

  static #isAgentPost(
    { body, id }: { readonly body: string; readonly id: number },
    ledger: DuplicatePostsLedger,
  ): boolean {
    return ledger.reviewClaimedCommentIds.has(id) || AgentReplyMarker.of(body).isPresent;
  }

  static #isBetween(moment: string, first: string, second: string): boolean {
    return (first < moment && moment < second) || (second < moment && moment < first);
  }

  static #isInterleaved(
    { kept, repeated }: DuplicatePair<{ readonly id: number }>,
    { threadOf, viewer }: Pick<DuplicateThreadContext, 'threadOf' | 'viewer'>,
  ): boolean {
    const thread = threadOf.get(kept.id);
    if (thread === undefined || thread !== threadOf.get(repeated.id)) {
      return false;
    }
    const positions = [kept.id, repeated.id].map(copyId =>
      thread.comments.findIndex(({ id }) => id === copyId),
    );
    return thread.comments
      .slice(Math.min(...positions) + 1, Math.max(...positions))
      .some(({ author }) => !DuplicatePosts.#isViewer(author, viewer));
  }

  static #isPairableThreadPair(
    pair: DuplicatePair<{ readonly body: string; readonly id: number }>,
    { ledger, threadOf, viewer }: DuplicateThreadContext,
  ): boolean {
    return (
      (DuplicatePosts.#isAgentPost(pair.kept, ledger) ||
        DuplicatePosts.#isAgentPost(pair.repeated, ledger)) &&
      !DuplicatePosts.#isInterleaved(pair, { threadOf, viewer })
    );
  }

  static #isViewer(login: string, viewer: string): boolean {
    return login.toLowerCase() === viewer.toLowerCase();
  }

  static #repeatsOf<Member>(
    members: readonly Member[],
    { idOf, isNamed, isPairable, keyOf }: DuplicateSelection<Member>,
  ): readonly DuplicatePair<Member>[] {
    return [
      ...Map.groupBy(
        members.toSorted((first, second) => idOf(first) - idOf(second)),
        keyOf,
      ).values(),
    ].flatMap(group => {
      const kept = group.find(member => isNamed(member)) ?? group.at(0);
      return group.flatMap(member =>
        kept === undefined || member === kept || !isPairable({ kept, repeated: member })
          ? []
          : [{ kept, repeated: member }],
      );
    });
  }

  static #repliesOf(
    { ledger, threads, viewer }: DuplicatePostsInputs,
    threadOf: DuplicateThreadContext['threadOf'],
  ): readonly ThreadCommentDuplicate<typeof DuplicatePostKind.Reply>[] {
    return threads.flatMap(({ comments }) =>
      DuplicatePosts.#repeatsOf(
        comments
          .slice(1)
          .flatMap(({ author, body, id }) =>
            id === null ||
            !DuplicatePosts.#isViewer(author, viewer) ||
            DuplicatePointer.isPointer(body) ||
            WritePayload.isCommandComment({ body, writeClass: ReviewWriteClass.Comment })
              ? []
              : [{ body, id, key: body }],
          ),
        {
          idOf: ({ id }) => id,
          isNamed: member => DuplicatePosts.#isAgentPost(member, ledger),
          isPairable: pair =>
            DuplicatePosts.#isPairableThreadPair(pair, { ledger, threadOf, viewer }),
          keyOf: ({ key }) => key,
        },
      ).map(pair =>
        DuplicatePosts.#threadCommentDuplicateOf(DuplicatePostKind.Reply, pair, {
          threadOf,
          viewer,
        }),
      ),
    );
  }

  static #reviewsOf({ ledger, reviews }: DuplicatePostsInputs): readonly ReviewDuplicate[] {
    return DuplicatePosts.#repeatsOf(
      reviews.flatMap(({ body, comments, id, submittedAt }) =>
        submittedAt === null ||
        DuplicatePointer.isPointer(body) ||
        (body.trim() === '' && comments.every(({ isReply }) => isReply))
          ? []
          : [
              {
                id,
                key: JSON.stringify([
                  body,
                  comments.map(comment => [
                    comment.anchor?.commitSha ?? null,
                    comment.anchor?.path ?? null,
                    comment.anchor?.line ?? null,
                    comment.anchor?.side ?? null,
                    comment.body,
                  ]),
                ]),
              },
            ],
      ),
      {
        idOf: ({ id }) => id,
        isNamed: ({ id }) => ledger.recordedReviewIds.has(id),
        isPairable: () => true,
        keyOf: ({ key }) => key,
      },
    ).map(({ kept, repeated }) => ({
      kept: { reviewId: kept.id },
      kind: DuplicatePostKind.Review,
      repair: DuplicatePostRepairs[DuplicatePostKind.Review],
      repeated: { reviewId: repeated.id },
    }));
  }

  static #rewritePlanned(
    plan: DuplicatePostsRepairPlan,
    finding: RewrittenDuplicate,
  ): DuplicatePostsRepairPlan {
    switch (finding.kind) {
      case DuplicatePostKind.InlineComment:
      case DuplicatePostKind.Reply:
        return { ...plan, commentRewrites: [...plan.commentRewrites, finding] };
      case DuplicatePostKind.Review:
        return { ...plan, reviewRewrites: [...plan.reviewRewrites, finding] };
    }
  }

  static #threadCommentDuplicateOf<Kind extends ThreadCommentKind>(
    kind: Kind,
    { kept, repeated }: DuplicatePair<{ readonly body: string; readonly id: number }>,
    { threadOf, viewer }: Pick<DuplicateThreadContext, 'threadOf' | 'viewer'>,
  ): ThreadCommentDuplicate<Kind> {
    const refs = { kept: { commentId: kept.id }, kind, repeated: { commentId: repeated.id } };
    const thread = threadOf.get(repeated.id);
    if (thread === undefined) {
      return { ...refs, repair: DuplicatePostRepair.Rewrite };
    }
    return thread.comments
      .slice(thread.comments.findIndex(({ id }) => id === repeated.id) + 1)
      .some(
        ({ author, body }) => !DuplicatePosts.#isViewer(author, viewer) || body !== repeated.body,
      )
      ? { ...refs, repair: DuplicatePostRepair.Rewrite }
      : { ...refs, repair: DuplicatePostRepairs[kind] };
  }

  public static of(inputs: DuplicatePostsInputs): DuplicatePosts {
    return new DuplicatePosts(inputs);
  }

  /**
   * Groups findings into the repairs to make, by how each is made, keeping one body-row finding per
   * item id in a review.
   */
  public static planOf(findings: readonly DuplicatePostFinding[]): DuplicatePostsRepairPlan {
    return findings.reduce<DuplicatePostsRepairPlan>(
      (plan, finding) => {
        switch (finding.repair) {
          case DuplicatePostRepair.Delete:
            return { ...plan, deletions: [...plan.deletions, finding] };
          case DuplicatePostRepair.EditBody:
            return DuplicatePosts.#bodyRowPlanned(plan, finding);
          case DuplicatePostRepair.Rewrite:
            return DuplicatePosts.#rewritePlanned(plan, finding);
        }
      },
      { bodyRowsByReview: new Map(), commentRewrites: [], deletions: [], reviewRewrites: [] },
    );
  }

  /**
   * Words the post a finding repeats by its kind and id, naming the review for a body row.
   */
  public static subjectOf(finding: DuplicatePostFinding): string {
    switch (finding.kind) {
      case DuplicatePostKind.BodyRow:
        return `${finding.kind} ${finding.repeated.itemId} of review ${finding.repeated.reviewId}`;
      case DuplicatePostKind.ConversationComment:
      case DuplicatePostKind.InlineComment:
      case DuplicatePostKind.Reply:
        return `${finding.kind} ${finding.repeated.commentId}`;
      case DuplicatePostKind.Review:
        return `${finding.kind} ${finding.repeated.reviewId}`;
    }
  }
}
