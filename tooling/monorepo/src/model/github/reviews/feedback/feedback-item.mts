import { isDeepStrictEqual } from 'node:util';

import { nearMatches } from '@tooling/lib/duplicates';
import type { Result } from '@tooling/lib/errors';

import type { FeedbackRelationToLead, FeedbackSource } from './model.mts';
import type {
  AssessedFeedbackItemRecord,
  FeedbackClassification,
  FeedbackItemPlacement,
  FeedbackItemRecord,
  SeverityRefusalCheck,
  SummaryMatchingOptions,
} from './types.mts';
import type { FeedbackSeverity } from '../../../../config/pull-requests/feedback/rating.mts';
import type { DiffLines } from '../../unified-diff.mts';

import { DuplicateTitleThreshold } from '../../../../config/pull-requests/duplicate-titles.mts';
import { FeedbackColocationWindow } from '../../../../config/pull-requests/feedback/colocation.mts';
import {
  FeedbackProposalBadge,
  FeedbackSeverityBadges,
  feedbackSeverityRankOf,
} from '../../../../config/pull-requests/feedback/rating.mts';
import { Model } from '../../../base/index.mts';
import { Lazy } from '../../../base/lazy.mts';
import { ClassificationRegistry } from '../classifications/index.mts';

import {
  ContradictionTier,
  FailingInputTierByVerdict,
  FeedbackPlacement,
  NoteLabel,
  NoteRank,
  RequestChangesRank,
  SameLineSummaryThreshold,
  VerdictLabelSuffixes,
} from './constants.mts';
import { FeedbackSeverityRefusal } from './errors.mts';
import { FeedbackRating } from './feedback-rating.mts';
import {
  FeedbackAuthority,
  FeedbackKind,
  FeedbackRelationKind,
  FeedbackSeverityRefusalReason,
  FeedbackVerdict,
} from './model.mts';

/**
 * Owns one item of a review's feedback once it is rated: a finding, a question, a note or a
 * proposal.
 */
export class FeedbackItem extends Model<FeedbackItemRecord> {
  readonly #assessed = new Lazy((): AssessedFeedbackItemRecord | null =>
    FeedbackItem.#assessedOf(this.raw),
  );

  private constructor(record: FeedbackItemRecord) {
    super(record);
  }

  /**
   * The item's record where the item carries an assessment, or null for a note or a proposal, which
   * carry none.
   */
  public get assessed(): AssessedFeedbackItemRecord | null {
    return this.#assessed.value;
  }

  public get body(): string {
    return this.raw.body;
  }

  /**
   * The {@link ContradictionTier} the item falls in when it contradicts another subject, settled
   * from its evidence, or null for an item that carries no assessment.
   *
   * An item with a failing input is never overruled, since no rule can settle a failing input.
   */
  public get contradictionTier(): ContradictionTier | null {
    if (this.assessed === null) {
      return null;
    }
    return this.assessed.failingInput
      ? FailingInputTierByVerdict[this.assessed.verdict]
      : ContradictionTier.Overruled;
  }

  /**
   * The subject the item is marked as duplicating, or null where it marks none.
   */
  public get duplicateTarget(): null | string {
    const relation = this.assessed?.relation;
    if (relation === undefined) {
      return null;
    }
    switch (relation.kind) {
      case FeedbackRelationKind.Contradicts:
        return null;
      case FeedbackRelationKind.Duplicate:
        return relation.target;
    }
  }

  public get id(): string | undefined {
    return this.raw.id;
  }

  /**
   * The text of the inline review comment the item is posted as.
   */
  public get inlineText(): string {
    return `**${this.label}**: ${this.raw.body}`;
  }

  /**
   * Whether the item is marked as contradicting another subject.
   */
  public get isContradicting(): boolean {
    const relation = this.assessed?.relation;
    if (relation === undefined) {
      return false;
    }
    switch (relation.kind) {
      case FeedbackRelationKind.Contradicts:
        return true;
      case FeedbackRelationKind.Duplicate:
        return false;
    }
  }

  public get kind(): FeedbackKind {
    return this.raw.kind;
  }

  /**
   * The label the item opens with when it is published.
   */
  public get label(): string {
    switch (this.raw.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return FeedbackItem.#assessedLabelOf(this.raw);
      case FeedbackKind.Note:
        return NoteLabel;
      case FeedbackKind.Proposal:
        return FeedbackProposalBadge;
    }
  }

  public get line(): number | undefined {
    return this.raw.line;
  }

  /**
   * The line that lists the item in a review's body when it is not posted as an inline comment.
   */
  public get listedLine(): string {
    return `- \`${this.place}\` (${this.label}) ${this.raw.body}`;
  }

  public get path(): string {
    return this.raw.path;
  }

  /**
   * The place the item names, as the `path:line` a review prints, or the path alone for an item on
   * no line.
   */
  public get place(): string {
    return this.raw.line === undefined ? this.raw.path : `${this.raw.path}:${this.raw.line}`;
  }

  public get questionable(): string | undefined {
    return this.raw.questionable;
  }

  /**
   * The item's rank by its severity, below every rated item for a note or a proposal.
   */
  public get rank(): number {
    switch (this.raw.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return feedbackSeverityRankOf(this.raw.severity);
      case FeedbackKind.Note:
      case FeedbackKind.Proposal:
        return NoteRank;
    }
  }

  public get record(): FeedbackItemRecord {
    return this.raw;
  }

  public get relationToLead(): FeedbackRelationToLead | undefined {
    return this.raw.relationToLead;
  }

  /**
   * Whether the item calls for its review to request changes, which a note, a proposal and an item
   * resting on preference alone never do.
   */
  public get requestsChanges(): boolean {
    switch (this.raw.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return FeedbackItem.#assessedRequestsChanges(this.raw);
      case FeedbackKind.Note:
      case FeedbackKind.Proposal:
        return false;
    }
  }

  /**
   * The item's rated severity, or null for a note or a proposal, which carry none.
   */
  public get severity(): FeedbackSeverity | null {
    return this.assessed === null ? null : this.assessed.severity;
  }

  public get sources(): readonly FeedbackSource[] {
    return this.raw.sources;
  }

  public get suggestion(): string | undefined {
    return this.raw.suggestion;
  }

  public get summary(): string {
    return this.raw.summary;
  }

  static #assessedLabelOf({ severity, verdict }: AssessedFeedbackItemRecord): string {
    return `${FeedbackSeverityBadges[severity]}${VerdictLabelSuffixes[verdict]}`;
  }

  static #assessedOf(record: FeedbackItemRecord): AssessedFeedbackItemRecord | null {
    switch (record.kind) {
      case FeedbackKind.Finding:
      case FeedbackKind.Question:
        return record;
      case FeedbackKind.Note:
      case FeedbackKind.Proposal:
        return null;
    }
  }

  static #assessedRequestsChanges(assessed: AssessedFeedbackItemRecord): boolean {
    switch (assessed.verdict) {
      case FeedbackVerdict.Confirmed:
      case FeedbackVerdict.Contested:
      case FeedbackVerdict.Latent:
      case FeedbackVerdict.Unrefuted:
        return FeedbackItem.#authorityRequestsChanges(assessed);
      case FeedbackVerdict.Refuted:
        return false;
    }
  }

  static #authorityRequestsChanges({ authority, severity }: AssessedFeedbackItemRecord): boolean {
    switch (authority) {
      case FeedbackAuthority.Preference:
        return false;
      case FeedbackAuthority.Repo:
      case FeedbackAuthority.Request:
        return FeedbackItem.severityRequestsChanges(severity);
    }
  }

  static #refusalReasonOf({
    assessed,
    rating,
    registry,
  }: SeverityRefusalCheck): FeedbackSeverityRefusalReason | null {
    if (assessed.classification !== undefined && registry.find(assessed.classification) === null) {
      return FeedbackSeverityRefusalReason.UnknownClassification;
    }
    if (assessed.severity === rating.severity) {
      return null;
    }
    return rating.admits(assessed.severity)
      ? FeedbackSeverityRefusalReason.Disagrees
      : FeedbackSeverityRefusalReason.OutsideBand;
  }

  static #storedFormOf(value: unknown): unknown {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * Checks whether the item and another cite the same rule on the identical line.
   *
   * Two violations of one rule on neighboring lines are distinct findings.
   */
  #citesSameRuleAs(other: FeedbackItem): boolean {
    return (
      this.assessed !== null &&
      other.assessed !== null &&
      this.assessed.rule !== undefined &&
      this.assessed.rule === other.assessed.rule &&
      this.raw.line === other.line
    );
  }

  #compareLines(other: FeedbackItem): number {
    if (this.raw.line === other.line) {
      return 0;
    }
    if (this.raw.line === undefined) {
      return 1;
    }
    return other.line === undefined ? -1 : this.raw.line - other.line;
  }

  #comparePaths(other: FeedbackItem): number {
    if (this.raw.path === other.path) {
      return 0;
    }
    return this.raw.path < other.path ? -1 : 1;
  }

  /**
   * Checks whether the item's line and another item's lie within the co-location window.
   */
  #hasLineNear(other: FeedbackItem): boolean {
    return this.raw.line === undefined || other.line === undefined
      ? this.raw.line === other.line
      : Math.abs(this.raw.line - other.line) <= FeedbackColocationWindow;
  }

  /**
   * Checks whether the item's summary matches a higher item's at the given similarity threshold.
   */
  #hasSummaryMatching(higher: FeedbackItem, { threshold }: SummaryMatchingOptions): boolean {
    return (
      nearMatches({
        candidate: { title: this.raw.summary },
        existing: [{ title: higher.summary }],
        threshold,
      }).length > 0
    );
  }

  /**
   * Checks whether the item and a higher one sit on one line of one file and their summaries are
   * alike at {@link SameLineSummaryThreshold}.
   *
   * Two readers can word one finding differently under different rules, so a shared rule alone
   * misses it. A shared classification proves nothing either, since one tag spans different defects
   * on one line, and the anchor alone would fold unrelated findings that happen to share a line.
   */
  #isAlikeOnSameLineAs(higher: FeedbackItem): boolean {
    return (
      this.assessed !== null &&
      higher.assessed !== null &&
      this.raw.line !== undefined &&
      this.raw.path === higher.path &&
      this.raw.line === higher.line &&
      this.#hasSummaryMatching(higher, { threshold: SameLineSummaryThreshold })
    );
  }

  #isMarkedDuplicateOf(higher: FeedbackItem): boolean {
    return this.duplicateTarget !== null && higher.isNamedBy(this.duplicateTarget);
  }

  public static of(record: FeedbackItemRecord): FeedbackItem {
    return new FeedbackItem(record);
  }

  /**
   * Checks whether a severity is serious enough for a review to request changes over it.
   */
  public static severityRequestsChanges(severity: FeedbackSeverity): boolean {
    return feedbackSeverityRankOf(severity) >= RequestChangesRank;
  }

  /**
   * Orders the item against another for posting, the more serious first, then by path and by line.
   */
  public compareForPosting(other: FeedbackItem): number {
    return other.rank - this.rank || this.#comparePaths(other) || this.#compareLines(other);
  }

  /**
   * Checks whether the item and another sit in one file, on lines within the co-location window.
   */
  public isColocatedWith(other: FeedbackItem): boolean {
    return this.raw.path === other.path && this.#hasLineNear(other);
  }

  /**
   * Checks whether the target is the item's id, one of its sources, its rule or its classification.
   */
  public isNamedBy(target: string): boolean {
    return (
      this.raw.id === target ||
      this.raw.sources.some(({ identity }) => identity === target) ||
      (this.assessed !== null &&
        [this.assessed.classification, this.assessed.rule].includes(target))
    );
  }

  /**
   * Reports whether the item and another are the same finding.
   *
   * The ledger keeps an item through a JSON round trip, so a finding built in code that holds a key
   * with the value undefined matches the stored copy where that key is absent. The order of an
   * item's sources carries no meaning, so it never tells two items apart. A repeated run therefore
   * never posts a finding twice because of either.
   */
  public isSameFindingAs(other: FeedbackItem): boolean {
    if (
      this.raw.sources.length !== other.sources.length ||
      !isDeepStrictEqual(
        FeedbackItem.#storedFormOf({ ...this.raw, sources: [] }),
        FeedbackItem.#storedFormOf({ ...other.record, sources: [] }),
      )
    ) {
      return false;
    }
    const unmatched = other.sources.map(FeedbackItem.#storedFormOf);
    for (const source of this.raw.sources) {
      const stored = FeedbackItem.#storedFormOf(source);
      const position = unmatched.findIndex(candidate => isDeepStrictEqual(candidate, stored));
      if (position === -1) {
        return false;
      }
      unmatched.splice(position, 1);
    }
    return true;
  }

  /**
   * Places the item in a review over the given diff, as a {@link FeedbackPlacement}, with the line
   * it posts on where it takes one.
   */
  public placementIn(diffLines: DiffLines): FeedbackItemPlacement {
    const lines = diffLines.get(this.raw.path);
    if (lines === undefined) {
      return { placement: FeedbackPlacement.Body };
    }
    return this.raw.line !== undefined && lines.has(this.raw.line)
      ? { line: this.raw.line, placement: FeedbackPlacement.Line }
      : { placement: FeedbackPlacement.File };
  }

  /**
   * Checks whether the item covers the same subject as an item that takes precedence over it.
   */
  public sharesSubjectWith(higher: FeedbackItem): boolean {
    return (
      higher.#citesSameRuleAs(this) ||
      this.#hasSummaryMatching(higher, { threshold: DuplicateTitleThreshold }) ||
      this.#isMarkedDuplicateOf(higher) ||
      this.#isAlikeOnSameLineAs(higher)
    );
  }

  /**
   * Checks a finding's or a question's stated severity against the severity it recomputes, and
   * returns a {@link FeedbackSeverityRefusal} where the stated one is refused. A note or a proposal
   * carries no severity, and passes unchecked.
   */
  public verifySeverity({
    registry = ClassificationRegistry.committed,
    ...classification
  }: FeedbackClassification = {}): Result<FeedbackItem, FeedbackSeverityRefusal> {
    if (this.assessed === null) {
      return { data: this };
    }
    const rating = FeedbackRating.of({
      assessed: this.assessed,
      classification: { ...classification, registry },
    });
    const reason = FeedbackItem.#refusalReasonOf({ assessed: this.assessed, rating, registry });
    return reason === null
      ? { data: this }
      : {
          error: new FeedbackSeverityRefusal({
            band: rating.band,
            reason,
            recomputed: rating.severity,
            stated: this.assessed.severity,
          }),
        };
  }
}
