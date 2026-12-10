import type { FeedbackItem } from './feedback-item.mts';
import type { FeedbackSource, ReviewLead } from './model.mts';
import type {
  CommentBodyOptions,
  DetailOptions,
  RenderedReviewCell,
  RenderedReviewComment,
  RenderedReviewItem,
  RenderedReviewOptions,
  RenderedReviewPartition,
  ThreadedReviewItem,
} from './types.mts';
import type { FeedbackAffect } from '../../../../config/pull-requests/feedback/rating.mts';
import type { FeedbackRenderingColumn } from '../../../../config/pull-requests/feedback/rendering.mts';

import {
  FeedbackAffectBadges,
  FeedbackImpactBadges,
  FeedbackLikelihoodBadges,
} from '../../../../config/pull-requests/feedback/rating.mts';
import {
  AddressedWordings,
  FeedbackAddressedState,
  FeedbackRenderingCellAttributes,
  FeedbackRenderingColumns,
  FeedbackRenderingHeadings,
  FeedbackRenderingNoFindings,
  FeedbackRenderingSeparator,
  FeedbackRenderingVerbosity,
  FeedbackReviewTemplate,
} from '../../../../config/pull-requests/feedback/rendering.mts';
import { Lazy } from '../../../base/lazy.mts';

import {
  AbsentCell,
  AffirmativeCell,
  BlockingSeverity,
  FeedbackPlacement,
  FeedbackRelationsToLead,
  LeadIdSeparator,
  MinimumFenceLength,
  ParagraphSeparator,
  PlainCodeInfoString,
  QuestionableLabel,
  ReviewBodyCellLineBreak,
  ReviewBodyQuestionableMark,
  ReviewBodyRowspanAttribute,
  ReviewBodyTableClosing,
  ReviewBodyTableOpening,
  SuggestionInfoString,
  UnrefutedBlockingLine,
} from './constants.mts';
import {
  FeedbackKind,
  FeedbackRelationToLead,
  FeedbackSourceKind,
  FeedbackVerdict,
} from './model.mts';

const BacktickRun = /`+/g;

const CodeSpan = /`([^`]+)`/g;

/**
 * Renders feedback items as a review body and the comments that accompany it.
 *
 * Each item posts by the {@link FeedbackPlacement} it takes in the diff:
 *
 * 1. **A line the diff holds**: a comment on that line.
 * 2. **A file the diff holds, on a line the diff does not hold or on no line**: a comment on the
 *    file.
 * 3. **A file the diff does not hold**: a row of the review body's Other feedback table, which
 *    gives its location and summary, rather than dropped.
 *
 * A comment on a line posts an item's snippet in a GitHub `suggestion` fence and a comment on the
 * file posts it in a plain fence, because GitHub applies a `suggestion` fence to the lines a
 * comment is anchored to, and a file comment has none.
 *
 * A proposal listed in the Other feedback table also takes a block of its own below the body's
 * tables, because GitHub renders no markdown inside an HTML cell. The block posts the snippet in a
 * plain fence, because a review body is anchored to no lines, so a `suggestion` fence there would
 * have nothing to replace.
 *
 * A review given a lead section opens its body with it, followed by the ids of its items grouped by
 * their relation to the lead, apart from the lead's own item and any note that holds no relation.
 * Each item listed as moot if the lead's ask is adopted also says so at the close of its comment.
 *
 * A single-line column opens its cells as `<td nowrap>`, while the Type column and the detail cell
 * wrap and the Source cell puts one label on each line.
 */
export class RenderedReview {
  readonly #options: RenderedReviewOptions;
  readonly #partition = new Lazy(() =>
    this.#options.items.reduce<RenderedReviewPartition>(
      (partition, entry) => {
        const placement = entry.item.placementIn(this.#options.diffLines);
        switch (placement.placement) {
          case FeedbackPlacement.Body:
            return { ...partition, other: [...partition.other, entry] };
          case FeedbackPlacement.File:
            return RenderedReview.#threadedOf(partition, {
              comment: {
                body: this.#fileCommentBodyOf(entry),
                path: entry.item.path,
                subject: FeedbackPlacement.File,
              },
              entry,
            });
          case FeedbackPlacement.Line:
            return RenderedReview.#threadedOf(partition, {
              comment: {
                body: this.#commentBodyOf(entry.item, { infoString: SuggestionInfoString }),
                line: placement.line,
                path: entry.item.path,
                subject: FeedbackPlacement.Line,
              },
              entry,
            });
        }
      },
      { comments: new Map(), other: [], threaded: [] },
    ),
  );
  readonly #body = new Lazy(() =>
    [
      ...(this.#options.lead === undefined ? [] : [this.#leadSectionOf(this.#options.lead)]),
      ...(this.#options.summary === undefined ? [] : [this.#options.summary]),
      ...(this.#options.items.length === 0 && this.#options.lead === undefined
        ? [FeedbackRenderingNoFindings]
        : []),
      ...this.#sectionOf(FeedbackRenderingHeadings.Inline, this.#partition.value.threaded, {
        detailed: false,
      }),
      ...this.#sectionOf(FeedbackRenderingHeadings.Other, this.#partition.value.other, {
        detailed: true,
      }),
      ...this.#partition.value.other.flatMap(RenderedReview.#proposalBlocksOf),
      ...(this.#options.marker === undefined ? [] : [this.#options.marker.text]),
    ].join(ParagraphSeparator),
  );
  readonly #comments = new Lazy((): readonly RenderedReviewComment[] => [
    ...this.#partition.value.comments.values(),
  ]);
  readonly #hasSource = new Lazy(() =>
    this.#options.items.some(entry =>
      entry.item.sources.some(source => source.kind !== FeedbackSourceKind.Unknown),
    ),
  );
  readonly #leadIds = new Lazy(() =>
    this.#options.items.reduce<Record<FeedbackRelationToLead, readonly string[]>>(
      (ids, { id, item }) => {
        const relation = RenderedReview.#listedRelationOf(item);
        return relation === null ? ids : { ...ids, [relation]: [...ids[relation], id] };
      },
      {
        [FeedbackRelationToLead.HoldsEitherWay]: [],
        [FeedbackRelationToLead.IsLead]: [],
        [FeedbackRelationToLead.MootIfAdopted]: [],
      },
    ),
  );

  private constructor(options: RenderedReviewOptions) {
    this.#options = options;
  }

  public get body(): string {
    return this.#body.value;
  }

  public get comments(): readonly RenderedReviewComment[] {
    return this.#comments.value;
  }

  static #absentCellsOf(
    columns: readonly FeedbackRenderingColumn[],
  ): readonly RenderedReviewCell[] {
    return columns.map(column => ({ column, content: AbsentCell }));
  }

  static #affectBadgesOf(affects: readonly FeedbackAffect[], separator: string): string {
    return affects.map(affect => FeedbackAffectBadges[affect]).join(separator);
  }

  static #attributeCellsOf(item: FeedbackItem): readonly RenderedReviewCell[] {
    switch (item.record.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return [
          { column: FeedbackRenderingColumns.Severity, content: item.label },
          {
            column: FeedbackRenderingColumns.Type,
            content:
              item.record.classification === undefined
                ? AbsentCell
                : RenderedReview.#htmlOf(item.record.classification),
          },
          {
            column: FeedbackRenderingColumns.Affects,
            content: RenderedReview.#affectBadgesOf(item.record.affects, ReviewBodyCellLineBreak),
          },
          {
            column: FeedbackRenderingColumns.Likelihood,
            content:
              item.record.rating === undefined
                ? AbsentCell
                : FeedbackLikelihoodBadges[item.record.rating.likelihood],
          },
          {
            column: FeedbackRenderingColumns.Impact,
            content:
              item.record.rating === undefined
                ? AbsentCell
                : FeedbackImpactBadges[item.record.rating.impact],
          },
        ];
      case FeedbackKind.Note:
        return RenderedReview.#absentCellsOf([
          FeedbackRenderingColumns.Severity,
          FeedbackRenderingColumns.Type,
          FeedbackRenderingColumns.Affects,
          FeedbackRenderingColumns.Likelihood,
          FeedbackRenderingColumns.Impact,
        ]);
      case FeedbackKind.Proposal:
        return [
          { column: FeedbackRenderingColumns.Severity, content: item.label },
          ...RenderedReview.#absentCellsOf([
            FeedbackRenderingColumns.Type,
            FeedbackRenderingColumns.Affects,
            FeedbackRenderingColumns.Likelihood,
            FeedbackRenderingColumns.Impact,
          ]),
        ];
    }
  }

  static #cellHtmlOf({ column, content }: RenderedReviewCell): string {
    return `<td${FeedbackRenderingCellAttributes[column]}>${content}</td>`;
  }

  static #fencedCodeOf(item: FeedbackItem, infoString: string): string[] {
    if (item.suggestion === undefined) {
      return [];
    }
    const fence = '`'.repeat(
      Math.max(
        MinimumFenceLength,
        ...[...item.suggestion.matchAll(BacktickRun)].map(([run]) => run.length + 1),
      ),
    );
    return [`${fence}${infoString}\n${item.suggestion}\n${fence}`];
  }

  /**
   * Escapes text for an HTML table cell and turns its backtick code spans into code elements.
   *
   * GitHub renders no markdown inside an HTML cell, so a code span stays literal backticks unless
   * it is converted here.
   */
  static #htmlOf(text: string): string {
    return text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll(CodeSpan, '<code>$1</code>');
  }

  static #idCellOf(entry: RenderedReviewItem, { detailed }: DetailOptions): string {
    const attribute = FeedbackRenderingCellAttributes[FeedbackRenderingColumns.Item];
    const opening = detailed
      ? `<td ${ReviewBodyRowspanAttribute}${attribute}>`
      : `<td${attribute}>`;
    const questionableMark =
      detailed || entry.item.questionable === undefined ? '' : ReviewBodyQuestionableMark;
    const label = `${RenderedReview.#htmlOf(entry.id)}${questionableMark}`;
    if (entry.link === undefined) {
      return `${opening}${label}</td>`;
    }
    const href = entry.link.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    return `${opening}<a href="${href}">${label}</a></td>`;
  }

  /**
   * Renders the leading line of an inline comment, which badges a finding's or a question's
   * severity, affects, likelihood and impact and names its classification, and labels a note or
   * a proposal by its kind alone.
   *
   * A finding with several affects values lists them on a second line, because they would crowd
   * the leading line.
   */
  static #introOf(item: FeedbackItem): string {
    switch (item.record.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question: {
        const { affects, classification, rating } = item.record;
        const affectsBadge = `[affects: ${RenderedReview.#affectBadgesOf(
          affects,
          FeedbackRenderingSeparator,
        )}]`;
        return [
          [
            `**${item.label}**`,
            ...(affects.length > 1 ? [] : [affectsBadge]),
            `[likelihood: ${
              rating === undefined ? AbsentCell : FeedbackLikelihoodBadges[rating.likelihood]
            }]`,
            `[impact: ${rating === undefined ? AbsentCell : FeedbackImpactBadges[rating.impact]}]`,
            ...(classification === undefined ? [] : [`[class: ${classification}]`]),
          ].join(' '),
          ...(affects.length > 1 ? [affectsBadge] : []),
        ].join('\n');
      }
      case FeedbackKind.Note:
      case FeedbackKind.Proposal:
        return `**${item.label}**`;
    }
  }

  static #isUnrefutedBlocking(item: FeedbackItem): boolean {
    switch (item.record.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return (
          item.record.severity === BlockingSeverity &&
          item.record.verdict === FeedbackVerdict.Unrefuted
        );
      case FeedbackKind.Note:
      case FeedbackKind.Proposal:
        return false;
    }
  }

  static #listedRelationOf(item: FeedbackItem): FeedbackRelationToLead | null {
    switch (item.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Proposal:
      case FeedbackKind.Question:
        return item.relationToLead ?? FeedbackRelationToLead.HoldsEitherWay;
      case FeedbackKind.Note:
        return item.relationToLead ?? null;
    }
  }

  static #proposalBlockOf({ id, item }: RenderedReviewItem, infoString: string): string {
    return [
      `**${item.label}** ${id} \`${item.place}\``,
      ...RenderedReview.#questionableLinesOf(item),
      item.body,
      ...RenderedReview.#fencedCodeOf(item, infoString),
    ].join(ParagraphSeparator);
  }

  static #proposalBlocksOf(entry: RenderedReviewItem): string[] {
    switch (entry.item.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Note:
      case FeedbackKind.Question:
        return [];
      case FeedbackKind.Proposal:
        return [RenderedReview.#proposalBlockOf(entry, PlainCodeInfoString)];
    }
  }

  /**
   * Renders the line that gives the reason the review doubts an item, or none where the item
   * carries no such reason.
   */
  static #questionableLinesOf(item: FeedbackItem): string[] {
    return item.questionable === undefined
      ? []
      : [`**${QuestionableLabel}:** ${item.questionable}`];
  }

  static #relationLinesOf(item: FeedbackItem): readonly string[] {
    return FeedbackRelationsToLead[item.relationToLead ?? FeedbackRelationToLead.HoldsEitherWay]
      .commentLines;
  }

  static #sourceCellOf(item: FeedbackItem): RenderedReviewCell {
    const labels = item.sources.flatMap(RenderedReview.#sourceLabelsOf);
    return {
      column: FeedbackRenderingColumns.Source,
      content:
        labels.length === 0
          ? AbsentCell
          : [...new Set(labels)].map(RenderedReview.#htmlOf).join(ReviewBodyCellLineBreak),
    };
  }

  static #sourceLabelsOf(source: FeedbackSource): readonly string[] {
    switch (source.kind) {
      case FeedbackSourceKind.Bot:
      case FeedbackSourceKind.BuiltIn:
      case FeedbackSourceKind.Human:
      case FeedbackSourceKind.Own:
        return [source.identity];
      case FeedbackSourceKind.Request:
      case FeedbackSourceKind.ThirdParty:
        return [source.kind];
      case FeedbackSourceKind.Unknown:
        return [];
    }
  }

  static #threadedOf(
    partition: RenderedReviewPartition,
    { comment, entry }: ThreadedReviewItem,
  ): RenderedReviewPartition {
    return {
      ...partition,
      comments: new Map([...partition.comments, [entry.id, comment]]),
      threaded: [...partition.threaded, entry],
    };
  }

  #commentBodyOf(item: FeedbackItem, { infoString }: CommentBodyOptions): string {
    return [
      RenderedReview.#introOf(item),
      ...RenderedReview.#questionableLinesOf(item),
      this.#explanationOf(item),
      ...RenderedReview.#fencedCodeOf(item, infoString),
      ...(RenderedReview.#isUnrefutedBlocking(item) ? [UnrefutedBlockingLine] : []),
      ...RenderedReview.#relationLinesOf(item),
    ].join(ParagraphSeparator);
  }

  #explanationOf(item: FeedbackItem): string {
    switch (this.#options.verbosity ?? FeedbackRenderingVerbosity.Full) {
      case FeedbackRenderingVerbosity.Brief:
        return item.summary;
      case FeedbackRenderingVerbosity.Full:
        return item.body;
    }
  }

  #extraCellsOf(entry: RenderedReviewItem): readonly RenderedReviewCell[] {
    switch (this.#options.template) {
      case FeedbackReviewTemplate.FirstReview:
        return [];
      case FeedbackReviewTemplate.ReReview:
        return [
          {
            column: FeedbackRenderingColumns.New,
            content: entry.isNew === true ? AffirmativeCell : AbsentCell,
          },
          {
            column: FeedbackRenderingColumns.Addressed,
            content: AddressedWordings[entry.addressed ?? FeedbackAddressedState.None],
          },
          {
            column: FeedbackRenderingColumns.Replied,
            content: entry.replied === true ? AffirmativeCell : AbsentCell,
          },
        ];
    }
  }

  #extraHeadersOf(): readonly string[] {
    switch (this.#options.template) {
      case FeedbackReviewTemplate.FirstReview:
        return [];
      case FeedbackReviewTemplate.ReReview:
        return [
          FeedbackRenderingColumns.New,
          FeedbackRenderingColumns.Addressed,
          FeedbackRenderingColumns.Replied,
        ];
    }
  }

  #fileCommentBodyOf(entry: RenderedReviewItem): string {
    switch (entry.item.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Note:
      case FeedbackKind.Question:
        return entry.item.line === undefined
          ? this.#commentBodyOf(entry.item, { infoString: PlainCodeInfoString })
          : [
              `**Line ${entry.item.line}**`,
              this.#commentBodyOf(entry.item, { infoString: PlainCodeInfoString }),
            ].join(ParagraphSeparator);
      case FeedbackKind.Proposal:
        return [
          RenderedReview.#proposalBlockOf(entry, PlainCodeInfoString),
          ...RenderedReview.#relationLinesOf(entry.item),
        ].join(ParagraphSeparator);
    }
  }

  #headersOf(): readonly string[] {
    return [
      FeedbackRenderingColumns.Item,
      FeedbackRenderingColumns.Severity,
      FeedbackRenderingColumns.Type,
      FeedbackRenderingColumns.Affects,
      FeedbackRenderingColumns.Likelihood,
      FeedbackRenderingColumns.Impact,
      ...(this.#hasSource.value ? [FeedbackRenderingColumns.Source] : []),
      ...this.#extraHeadersOf(),
    ];
  }

  #leadLinesOf(
    relation: Exclude<FeedbackRelationToLead, typeof FeedbackRelationToLead.IsLead>,
  ): readonly string[] {
    const ids = this.#leadIds.value[relation];
    return ids.length === 0
      ? []
      : [`- ${FeedbackRelationsToLead[relation].label}: ${ids.join(LeadIdSeparator)}`];
  }

  #leadSectionOf({ body }: ReviewLead): string {
    const lines = [
      ...this.#leadLinesOf(FeedbackRelationToLead.MootIfAdopted),
      ...this.#leadLinesOf(FeedbackRelationToLead.HoldsEitherWay),
    ];
    return [body, ...(lines.length === 0 ? [] : [lines.join('\n')])].join(ParagraphSeparator);
  }

  #rowsOf(entry: RenderedReviewItem, options: DetailOptions): readonly string[] {
    const cells = [
      ...RenderedReview.#attributeCellsOf(entry.item),
      ...(this.#hasSource.value ? [RenderedReview.#sourceCellOf(entry.item)] : []),
      ...this.#extraCellsOf(entry),
    ];
    const idCell = RenderedReview.#idCellOf(entry, options);
    const lines = [
      `<code>${RenderedReview.#htmlOf(entry.item.place)}</code>`,
      RenderedReview.#htmlOf(entry.item.summary),
      ...(entry.item.questionable === undefined
        ? []
        : [
            [
              `<strong>${QuestionableLabel}:</strong>`,
              RenderedReview.#htmlOf(entry.item.questionable),
            ].join(' '),
          ]),
    ];
    return [
      `<tr>${idCell}${cells.map(RenderedReview.#cellHtmlOf).join('')}</tr>`,
      ...(options.detailed
        ? [`<tr><td colspan="${cells.length}">${lines.join(ReviewBodyCellLineBreak)}</td></tr>`]
        : []),
    ];
  }

  #sectionOf(
    heading: string,
    entries: readonly RenderedReviewItem[],
    options: DetailOptions,
  ): readonly string[] {
    return entries.length === 0
      ? []
      : [
          [
            heading,
            '',
            ReviewBodyTableOpening,
            `<tr>${this.#headersOf()
              .map(header => `<th>${header}</th>`)
              .join('')}</tr>`,
            ...entries.flatMap(entry => this.#rowsOf(entry, options)),
            ReviewBodyTableClosing,
          ].join('\n'),
        ];
  }

  public static of(options: RenderedReviewOptions): RenderedReview {
    return new RenderedReview(options);
  }

  public commentOf(id: string): RenderedReviewComment | undefined {
    return this.#partition.value.comments.get(id);
  }
}
