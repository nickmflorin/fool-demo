import { stringField } from '@tooling/lib/claude-hooks';

import type { ILibraryRule, IRequirementsCard } from '../types.mts';

import { AgentId } from '../../../config/agents.mts';
import { RuleId, RuleScope, SmallEditLimits } from '../../../config/rules.mts';
import { isSpecifierOnlyEdit } from '../../../imports/specifier-edit.mts';
import { isDesignDocument } from '../../../journal/design-documents.mts';
import { changeSizeOf } from '../../../source/change-size.mts';
import { touchedUnitsOf } from '../../../source/changes.mts';
import { resolvesConflictsFromSides } from '../../../source/conflict-resolution.mts';
import { SourceEdit, TextKind } from '../../../source/edit-kinds.mts';
import { isLayoutOnlyEdit } from '../../../source/layout-only-edit/index.mts';
import { Lazy, Model } from '../../base/index.mts';
import { parseJsdocBlocks } from '../../jsdoc/index.mts';
import { DesignEditKind, designEditKindOf } from '../design-document-edits.mts';
import { GateTable, isExclusiveWrite, ProseDeclarationGates } from '../selection/gates/index.mts';
import { governingSelectionFor } from '../selection/governing.mts';

import { editHolds, ruleScopesOf } from './edit-scopes.mts';
import { addsDeclaration, changesNoProse, isProseOnly } from './mild-write.mts';

/**
 * Defines the facts about one pending `Edit`, `MultiEdit` or `Write` that a hold decision reads.
 */
export interface PendingWriteSource {
  readonly before: Lazy<string | undefined> | string | undefined;
  readonly creating: boolean;
  /**
   * The table that decides which gated rules the write exercises, which defaults to the production
   * table.
   */
  readonly gates?: GateTable;
  readonly input: unknown;
  readonly isCarried: boolean | Lazy<boolean>;
  readonly library: Lazy<readonly ILibraryRule[]> | readonly ILibraryRule[];
  readonly repoPath: string;
  readonly text: Lazy<string> | string;
}

/**
 * Defines the lookup that answers whether a rule's requirements card was carried for the rule body
 * with a given digest.
 */
export interface CardedRules {
  has(card: Pick<IRequirementsCard, 'bodyDigest' | 'stem'>): boolean;
}

/**
 * Defines the agent or session a pending write is made from, as the hold decision sees it.
 */
export interface WritingContext {
  readonly advised: Pick<ReadonlySet<string>, 'has'>;
  readonly advisory: string | undefined;
  readonly carded: CardedRules;
  readonly name: string;
  /**
   * The rules already named to this context, where absence means no rule counts as named yet.
   */
  readonly named?: Pick<ReadonlySet<string>, 'has'>;
  readonly read: Pick<ReadonlySet<string>, 'has'>;
}

/**
 * Defines the outcomes a {@link HoldDecision} can reach for a pending write.
 */
export const HoldDecisionKind = Object.freeze({
  Listed: 'listed',
  Pass: 'pass',
  ProseDeferred: 'prose-deferred',
  ProseOnly: 'prose-only',
} as const);

export type HoldDecisionKind = (typeof HoldDecisionKind)[keyof typeof HoldDecisionKind];

interface PassDecision {
  readonly advised?: never;
  readonly advisory?: never;
  readonly creating?: never;
  readonly declarations?: never;
  readonly gated?: never;
  readonly isDirective?: never;
  readonly kind: typeof HoldDecisionKind.Pass;
  readonly named?: never;
}

interface ProseOnlyDecision {
  readonly advised?: never;
  readonly advisory?: never;
  readonly creating: boolean;
  readonly declarations?: never;
  readonly gated?: never;
  readonly isDirective: boolean;
  readonly kind: typeof HoldDecisionKind.ProseOnly;
  readonly named?: never;
}

interface ProseDeferredDecision {
  readonly advised?: never;
  readonly advisory?: never;
  readonly creating?: never;
  readonly declarations: readonly string[];
  readonly gated: readonly ILibraryRule[];
  readonly isDirective?: never;
  readonly kind: typeof HoldDecisionKind.ProseDeferred;
  readonly named?: never;
}

interface ListedDecision {
  readonly advised: readonly ILibraryRule[];
  readonly advisory: string | undefined;
  readonly creating?: never;
  readonly declarations?: never;
  readonly gated: readonly ILibraryRule[];
  readonly isDirective?: never;
  readonly kind: typeof HoldDecisionKind.Listed;
  readonly named: readonly ILibraryRule[];
}

/**
 * Defines the decision on what a pending write is held on, discriminated by its
 * {@link HoldDecisionKind}.
 */
export type HoldDecision =
  | ListedDecision
  | PassDecision
  | ProseDeferredDecision
  | ProseOnlyDecision;

const Pass: PassDecision = Object.freeze({ kind: HoldDecisionKind.Pass });

const valueOf = <T,>(value: Lazy<T> | T): T => (Lazy.isLazy(value) ? value.value : value);

const isSilent = (decision: HoldDecision, { named }: WritingContext): boolean => {
  switch (decision.kind) {
    case HoldDecisionKind.Listed:
      return (
        decision.gated.length === 0 &&
        decision.advised.length === 0 &&
        decision.named.every(entry => named?.has(entry.stem) === true)
      );
    case HoldDecisionKind.Pass:
      return true;
    case HoldDecisionKind.ProseDeferred:
    case HoldDecisionKind.ProseOnly:
      return false;
  }
};

/**
 * Owns the question of what a pending `Edit`, `MultiEdit` or `Write` is held on before it lands.
 *
 * What a write is held on, named, advised or deferred is a question about the write, so it is a
 * method here. The write-scope-reminder hook and the `yarn rules:loading` replay both ask it, which
 * is why it lives in `@tooling/monorepo` rather than in the hook.
 *
 * The gate table that decides which gated rules a write exercises is an input, and the decision
 * logic is the same whichever table it is given.
 *
 * A rule whose card is thin is released for a small write once its card is carded. A created file
 * or a `Write` never counts as small.
 */
export class PendingWrite extends Model<PendingWriteSource> {
  readonly #isDeclaring = new Lazy(
    () =>
      this.#before === undefined ||
      addsDeclaration({ after: this.#text, before: this.#before }, this.raw.repoPath),
  );
  readonly #isMild = new Lazy(
    () =>
      this.#before !== undefined &&
      stringField(this.raw.input, 'content') === undefined &&
      SourceEdit.isMildProseEdit(this.raw.repoPath, { after: this.#text, before: this.#before }),
  );
  readonly #isProseFree = new Lazy(
    () =>
      this.#before !== undefined &&
      stringField(this.raw.input, 'content') === undefined &&
      changesNoProse({ after: this.#text, before: this.#before }, this.raw.repoPath),
  );
  readonly #isReleased = new Lazy(
    () => this.#before !== undefined && this.#isMild.value && !this.#isDeclaring.value,
  );
  readonly #isSmall = new Lazy(() => {
    const size = changeSizeOf(this.raw.input, this.#before);
    return (
      size !== null &&
      size.lines <= SmallEditLimits.lines &&
      size.characters <= SmallEditLimits.characters
    );
  });

  get #before(): string | undefined {
    return valueOf(this.raw.before);
  }

  get #documentedDeclarations(): string[] {
    return parseJsdocBlocks(stringField(this.raw.input, 'content') ?? '', {
      isTsx: this.raw.repoPath.endsWith('x'),
    })
      .map(block => block.declaration)
      .filter(declaration => declaration !== '')
      .slice(0, 10);
  }

  get #isCarried(): boolean {
    return (
      resolvesConflictsFromSides(this.raw.input, { fileText: this.#before }) ||
      valueOf(this.raw.isCarried)
    );
  }

  get #library(): readonly ILibraryRule[] {
    return valueOf(this.raw.library);
  }

  get #text(): string {
    return valueOf(this.raw.text);
  }

  #decidedIn(context: WritingContext, isCarried: boolean): HoldDecision {
    if (isCarried && !this.raw.creating) {
      return Pass;
    }
    if (
      !isCarried &&
      this.#library
        .find(entry => entry.stem === RuleId.Comments)
        ?.audienceIncludes(context.name) === false &&
      SourceEdit.addsProse(this.raw.repoPath, { after: this.#text, before: this.#before ?? '' }) &&
      !this.#isMild.value
    ) {
      const { gated = [] } = this.#listedIn(context, isCarried);
      return {
        declarations: this.raw.creating ? this.#documentedDeclarations : [],
        gated,
        kind: HoldDecisionKind.ProseDeferred,
      };
    }
    return this.#listedIn(context, isCarried);
  }

  #listedIn(context: WritingContext, isCarried: boolean): ListedDecision | PassDecision {
    const edit = SourceEdit.of(this.raw.input, { before: this.#before });
    const gates = this.raw.gates ?? GateTable.Production;

    const selection = governingSelectionFor(this.raw.repoPath, {
      contextName: context.name,
      creating: this.raw.creating,
      entries: this.#library,
      text: touchedUnitsOf(this.#text, { before: this.#before, repoPath: this.raw.repoPath }),
    });

    const carried = isCarried
      ? selection.governing.filter(entry => !entry.attachment.onWrite)
      : selection.governing;

    const governing = carried.filter(
      entry => editHolds(edit, entry) && !(isProseOnly(entry.scopes) && this.#isReleased.value),
    );

    if (governing.length === 0) {
      return Pass;
    }
    const isHeldAsDesign =
      isDesignDocument(this.raw.repoPath) &&
      designEditKindOf(this.raw.input, { fileText: this.#before }) === DesignEditKind.Full;

    const isAdvisory = (entry: ILibraryRule): boolean =>
      !isHeldAsDesign && entry.hasAppliesWhen && !gates.isGated(entry.stem);

    const holdable = governing.filter(entry => !isAdvisory(entry));

    const advised = governing.filter(
      entry =>
        isAdvisory(entry) && !context.read.has(entry.stem) && !context.advised.has(entry.stem),
    );

    const exercised = new Set([
      ...gates.stemsFor({ before: this.#before, repoPath: this.raw.repoPath, text: this.#text }),
      ...selection.fenced.map(entry => entry.stem),
    ]);

    const isHolding = context.advisory === undefined;

    const isExclusive =
      !isHeldAsDesign &&
      !this.raw.creating &&
      isExclusiveWrite({ before: this.#before, repoPath: this.raw.repoPath, text: this.#text });

    const isProseReleased = (entry: ILibraryRule): boolean =>
      isProseOnly(entry.scopes) &&
      this.#isProseFree.value &&
      !(
        ProseDeclarationGates.some(stem => stem === entry.stem) &&
        exercised.has(entry.stem) &&
        this.#isDeclaring.value
      );

    const isHeldOn = (entry: ILibraryRule): boolean =>
      isHeldAsDesign ||
      ((exercised.has(entry.stem) || (!isExclusive && !gates.isGated(entry.stem))) &&
        !isProseReleased(entry));

    const isCarded = (entry: ILibraryRule): boolean =>
      (entry.card.isComplete || this.#isSmall.value) && context.carded.has(entry.card);

    const gated = holdable.filter(
      entry => isHolding && isHeldOn(entry) && !context.read.has(entry.stem) && !isCarded(entry),
    );

    const named = holdable.filter(entry => !isHolding || !isHeldOn(entry));

    if (gated.length === 0 && named.length === 0 && advised.length === 0) {
      return Pass;
    }
    return { advised, advisory: context.advisory, gated, kind: HoldDecisionKind.Listed, named };
  }

  /**
   * Decides what this write is held on when it is made from the given context.
   *
   * The write passes where no rule governs what it changes. Otherwise the decision lists the rules
   * the context must read first, the rules it is only told of once, and the rules that apply to
   * some writes only, or it denies the write: prose from a context outside the prose audience is
   * deferred with the rules the write is held on, and a write by the prose-writer that creates a
   * file, changes a directive, or changes anything but a JSDoc block or a comment is refused, the
   * refusal saying whether a directive change alone caused it. A rule whose audience leaves the
   * context out is neither held nor named.
   *
   * A write whose added text is carried from code the checkout already holds, or that resolves each
   * merge conflict in the file's current text with lines from that conflict's two sides alone, is
   * held on no rule that governs what a file contains, and a mild rewording of an existing comment
   * or block is never deferred. A file that cannot be read counts as no file, so a write by the
   * prose-writer to it is refused.
   */
  public holdDecisionIn(context: WritingContext): HoldDecision {
    if (context.name === AgentId.ProseWriter) {
      const edit =
        this.#before === undefined
          ? undefined
          : SourceEdit.of(this.raw.input, { before: this.#before });

      const scopes = edit && ruleScopesOf(edit);

      if (this.raw.creating || !scopes?.length || scopes.includes(RuleScope.String)) {
        return {
          creating: this.raw.creating,
          isDirective: false,
          kind: HoldDecisionKind.ProseOnly,
        };
      }
      if (edit?.kinds.includes(TextKind.Directive)) {
        return { creating: false, isDirective: true, kind: HoldDecisionKind.ProseOnly };
      }
    }
    if (isSpecifierOnlyEdit(this.raw.input) || isLayoutOnlyEdit(this.raw.input)) {
      return Pass;
    }
    const notCarried = this.#decidedIn(context, false);

    if (isSilent(notCarried, context) || !this.#isCarried) {
      return notCarried;
    }
    return this.#decidedIn(context, true);
  }
}
