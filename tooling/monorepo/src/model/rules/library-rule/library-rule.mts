import { Buffer } from 'node:buffer';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { withoutFencedLines } from '@tooling/lib/markdown';

import type { CardFileState } from '../card-engine.mts';
import type { LibraryRuleOptions, RuleCorpusLocation } from './types.mts';
import type {
  DesignUnit,
  NamedRuleKey,
  ReviewedFileKind,
  RuleGenre,
  RuleReviewer,
  RuleScope,
} from '../../../config/rules.mts';
import type { ReviewSelection } from '../../github/reviews/classifications/selection.mts';
import type { CardPath, IndexPath, TreePath } from '../trees.mts';
import type {
  DeclaredScalar,
  ILibraryRule,
  IRequirementsCard,
  IRuleAttachment,
  IRuleFile,
  IRuleWiki,
  LibraryRuleLocation,
  LocalRule,
  LocalRuleId,
} from '../types.mts';

import { RuleId } from '../../../config/generated/rule-ids.mts';
import { AlwaysLoadedReviewRuleIds } from '../../../config/review-selection.mts';
import {
  DeclaredKind,
  NestedRuleKeyNames,
  ProseScopes,
  ReviewedFileKinds,
  RuleCorpus,
  RuleFrontMatterKey,
  RuleGovernedSubject,
  RuleOperation,
  UniversalGlob,
} from '../../../config/rules.mts';
import { UnknownRuleError } from '../../../errors/index.mts';
import { Lazy } from '../../base/index.mts';
import { ClassificationRegistry } from '../../github/reviews/classifications/index.mts';
import { RuleAttachment } from '../attachment.mts';
import { CardEngine } from '../card-engine.mts';
import { RuleFrontMatter } from '../front-matter/index.mts';
import { RuleHeader } from '../header/index.mts';
import { folderlessMatchers, isFolderlessGlob, ruleMatcher } from '../matcher.mts';
import { RequirementsCard } from '../requirements-card.mts';
import { ReviewEngine } from '../review-engine.mts';
import { RuleFile } from '../rule-file.mts';
import { RuleWiki } from '../rule-wiki.mts';

import { firstListOf } from './body.mts';
import { FamiliesByExtension, GlobExtension, LookForLine, RuleCardMarker } from './constants.mts';
import { isPracticesPage } from './corpus.mts';
import { RuleCheckout } from './rule-checkout.mts';
import { RuleStem } from './rule-stem.mts';

/**
 * An extension of {@link RuleFile} that knows where the file sits in the rule library, and renders
 * the file in the nested frontmatter form.
 */
export class LibraryRule extends RuleFile implements ILibraryRule {
  public readonly ruleStem: RuleStem;
  readonly #attachment = new Lazy(() =>
    RuleAttachment.of(this.frontMatter.operations, this.frontMatter.review),
  );
  readonly #attachmentMatcher = new Lazy(() => ruleMatcher(this.scopedGlobs));
  readonly #card = new Lazy(
    () =>
      new RequirementsCard({
        bodyDigest: this.digest,
        markdown: this.markdown,
        rulePath: this.path,
        stem: this.stem,
      }),
  );
  readonly #cardBlock = new Lazy(() => `${RuleCardMarker}${this.path}\n${this.card.text}`);
  readonly #checkout: Lazy<RuleCheckout>;
  readonly #cardEngine = new Lazy(
    () => new CardEngine(this.#card.value, this.#checkout.value.pathOf(this.card.path)),
  );
  readonly #fileNameMatchers = new Lazy(() =>
    folderlessMatchers(this.scopedGlobs, { excluded: this.excludedGlobs }),
  );
  readonly #grounding = new Lazy(() => {
    const resolved = this.frontMatter.groundedIn.map(path => ({
      path,
      rule: this.#checkout.value.groundedRuleAt(path),
    }));
    return {
      rules: resolved.flatMap(({ rule }) => rule ?? []),
      unresolved: resolved.flatMap(({ path, rule }) => (rule === null ? [path] : [])),
    };
  });
  readonly #header = new Lazy(() => RuleHeader.of(this));
  readonly #id = new Lazy((): LocalRuleId | RuleId => {
    if (this.corpus === RuleCorpus.Local) {
      return this.stem as LocalRuleId;
    }
    const id = Object.values(RuleId).find(value => value === this.stem);
    if (id === undefined) {
      throw new UnknownRuleError({ stem: this.stem });
    }
    return id;
  });
  readonly #location: LibraryRuleLocation;
  readonly #mirrorFile = new Lazy(() =>
    RuleFile.from({ path: this.#checkout.value.pathOf(this.mirrorPath) }),
  );
  readonly #parityTargets = new Lazy(() => {
    const resolved = this.parity.map(path => ({
      file: this.#checkout.value.parityFileAt(path),
      path,
    }));
    return {
      files: resolved.flatMap(({ file }) => file ?? []),
      unresolved: resolved.flatMap(({ file, path }) => (file === null ? [path] : [])),
    };
  });
  readonly #pathMatcher = new Lazy(() =>
    this.scopedGlobs.length === 0
      ? null
      : ruleMatcher(this.scopedGlobs, { excluded: this.excludedGlobs }),
  );
  readonly #reviewEngine = new Lazy(() => new ReviewEngine(this, ClassificationRegistry.committed));
  readonly #wiki = new Lazy(() =>
    RuleWiki.of({
      fileAt: path => RuleFile.from({ path: this.#checkout.value.pathOf(path) }),
      hasFileAt: path => existsSync(this.#checkout.value.pathOf(path)),
      isPracticesPage,
      rule: this,
      ruleAt: stem => this.#checkout.value.ruleAt(stem),
    }),
  );
  readonly #wikiFile = new Lazy(() =>
    RuleFile.from({ path: this.#checkout.value.pathOf(this.wikiPath) }),
  );

  public constructor(
    raw: Lazy<string> | string,
    location: LibraryRuleLocation,
    { root = null, rules = null }: LibraryRuleOptions = {},
  ) {
    super(raw);
    this.#location = location;
    this.ruleStem = RuleStem.of(location.stem);
    this.#checkout = new Lazy(
      () =>
        new RuleCheckout({
          build: (checkoutRoot: string, ruleLocation: RuleCorpusLocation) =>
            LibraryRule.at(checkoutRoot, ruleLocation),
          libraryPathOf: stem => RuleStem.of(stem).paths.library,
          owner: this,
          root,
          rules,
        }),
    );
  }

  public get appliesWhen(): string {
    return this.frontMatter.appliesWhen;
  }

  public get attachment(): IRuleAttachment {
    return this.#attachment.value;
  }

  public get audience(): null | readonly string[] {
    return this.frontMatter.audience;
  }

  public get bodyBytes(): number {
    return Buffer.byteLength(this.body);
  }

  public get card(): IRequirementsCard {
    return this.#card.value;
  }

  public get cardBlock(): string {
    return this.#cardBlock.value;
  }

  public get cardPath(): CardPath {
    return this.card.path;
  }

  public get cardState(): CardFileState {
    return this.#cardEngine.value.state;
  }

  public get checklist(): readonly string[] {
    return firstListOf(this.body);
  }

  public get corpus(): RuleCorpus {
    return this.#location.corpus;
  }

  public get declaredAppliesWhen(): DeclaredScalar {
    return this.frontMatter.hasKey(RuleFrontMatterKey.AppliesWhen)
      ? { kind: DeclaredKind.Scalar, value: this.appliesWhen }
      : { kind: DeclaredKind.Absent };
  }

  public get designUnits(): null | readonly DesignUnit[] {
    return this.frontMatter.designUnits;
  }

  public get digest(): string {
    return RuleFile.digest(this.body);
  }

  public get enforcement(): DeclaredScalar {
    return this.frontMatter.enforcement;
  }

  public get excludedGlobs(): readonly string[] {
    return this.frontMatter.excludedGlobs ?? [];
  }

  public get exists(): boolean {
    return existsSync(this.#checkout.value.pathOf(this.path));
  }

  public get folderlessGlobs(): readonly string[] {
    return this.scopedGlobs.filter(isFolderlessGlob);
  }

  /**
   * The genre the rule's position in the library gives it.
   */
  public get genre(): RuleGenre {
    return this.ruleStem.genre;
  }

  public get governs(): DeclaredScalar {
    return this.frontMatter.governs;
  }

  public get groundedIn(): readonly ILibraryRule[] {
    return this.#grounding.value.rules;
  }

  public get hasAppliesWhen(): boolean {
    return this.appliesWhen !== '';
  }

  public get hasWikiFile(): boolean {
    return existsSync(this.#checkout.value.pathOf(this.wikiPath));
  }

  public get hasWikiPage(): boolean {
    switch (this.corpus) {
      case RuleCorpus.Committed:
        return !this.isReviewLens;
      case RuleCorpus.Local:
        return false;
    }
  }

  public get header(): RuleHeader {
    return this.#header.value;
  }

  public get holdsWritesOnSession(): boolean {
    return (
      this.governs.kind === DeclaredKind.Scalar &&
      this.governs.value === RuleGovernedSubject.Session &&
      this.operations.includes(RuleOperation.Write) &&
      !this.isAlwaysOn &&
      !this.hasAppliesWhen
    );
  }

  public get holdText(): string {
    return this.loadsAtSessionStart && this.card.isComplete ? this.cardBlock : this.body;
  }

  public get id(): LocalRuleId | RuleId {
    return this.#id.value;
  }

  public get indexPath(): IndexPath {
    return this.ruleStem.paths.index;
  }

  public get isAgentOnly(): boolean {
    return this.hasCleanRegions && this.regions.regions.length > 0 && this.regions.shared === '';
  }

  public get isAlwaysLoadedInReview(): boolean {
    return AlwaysLoadedReviewRuleIds.some(id => id === this.stem);
  }

  public get isAlwaysOn(): boolean {
    return this.globs === null;
  }

  public get isClaudeReviewOnly(): boolean {
    return (
      this.frontMatter.declaredOperations.kind === DeclaredKind.List &&
      this.frontMatter.declaredReview.kind === DeclaredKind.List &&
      this.frontMatter.declaredOperations.values.every(RuleFrontMatter.isOperation) &&
      this.frontMatter.declaredReview.values.every(RuleFrontMatter.isReviewer) &&
      !this.attachment.reachesCopilot
    );
  }

  public get isCreateScoped(): boolean {
    return this.attachment.onCreate && this.scopedGlobs.length > 0;
  }

  public get isFenceEligible(): boolean {
    return this.attachment.onFence && this.globs !== null;
  }

  public get isInFloor(): boolean {
    return this.attachment.onRead && (this.globs === null || this.globs.includes(UniversalGlob));
  }

  public get isProseScoped(): boolean {
    return this.scopesOverlap(ProseScopes);
  }

  public get isReviewed(): boolean {
    return this.review.length > 0;
  }

  public get isReviewLens(): boolean {
    return this.ruleStem.isLens;
  }

  public get isUnselectableLens(): boolean {
    return this.isReviewLens && this.isAlwaysOn;
  }

  public get loadsAtSessionStart(): boolean {
    return this.loadsOnRead && this.frontMatter.declaredPaths === null;
  }

  public get loadsOnNoOperation(): boolean {
    return this.operations.length === 0;
  }

  public get loadsOnRead(): boolean {
    return this.attachment.onRead;
  }

  public get lookForCount(): number {
    return (this.raw.match(LookForLine) ?? []).length;
  }

  public get mirrorFile(): IRuleFile {
    return this.#mirrorFile.value;
  }

  public get mirrorPath(): TreePath<'instructions'> {
    return this.ruleStem.paths.mirror;
  }

  public get nestedMarkdown(): string {
    return this.withFrontMatter([
      ...this.frontMatter.blockOf(RuleFrontMatterKey.Description),
      ...this.frontMatter.blockOf(RuleFrontMatterKey.Paths),
      ...this.header.lines,
      ...this.frontMatter.blockOf(RuleFrontMatterKey.Sources),
    ]);
  }

  public get operations(): readonly RuleOperation[] {
    return this.frontMatter.operations;
  }

  public get parityFiles(): readonly IRuleFile[] {
    return this.#parityTargets.value.files;
  }

  public get path(): string {
    return this.#location.path;
  }

  public get prose(): string {
    return withoutFencedLines(this.body, { fill: 'empty' });
  }

  public get review(): readonly RuleReviewer[] {
    return this.frontMatter.review;
  }

  public get reviewedOn(): readonly ReviewedFileKind[] {
    return this.frontMatter.declaredReviewedOn ?? ReviewedFileKinds;
  }

  public get reviewEngine(): ReviewEngine {
    return this.#reviewEngine.value;
  }

  public get scopes(): readonly RuleScope[] {
    return this.frontMatter.scopes;
  }

  public get sources(): readonly string[] {
    return this.frontMatter.sourceUrls;
  }

  public get stem(): string {
    return this.#location.stem;
  }

  public get syncMarker(): string {
    return RuleFile.syncMarkerOf({ digest: this.digest, stem: null });
  }

  public get unresolvedGroundedIn(): readonly string[] {
    return this.#grounding.value.unresolved;
  }

  public get unresolvedParity(): readonly string[] {
    return this.#parityTargets.value.unresolved;
  }

  public get wiki(): IRuleWiki {
    return this.#wiki.value;
  }

  public get wikiFile(): IRuleFile {
    return this.#wikiFile.value;
  }

  public get wikiPath(): TreePath<'wiki'> {
    return this.ruleStem.paths.wiki;
  }

  /**
   * Builds the rule at a stem of a corpus, its markdown read from the checkout on the first member
   * that needs it, and once.
   */
  public static at(
    root: string,
    { corpus, stem }: RuleCorpusLocation,
    { rules = null }: Pick<LibraryRuleOptions, 'rules'> = {},
  ): LibraryRule {
    const library = RuleStem.of(stem).pathIn('rules');
    return new LibraryRule(
      new Lazy(() => readFileSync(join(root, library), 'utf8')),
      { corpus, path: library, stem },
      { root, rules },
    );
  }

  /**
   * Reads a library file from its markdown and where it sits in the library.
   */
  public static of(markdown: string, location: LibraryRuleLocation): LibraryRule {
    return new LibraryRule(markdown, location);
  }

  public attachesTo(path: string): boolean {
    return this.isAlwaysOn || (this.scopedGlobs.length > 0 && this.#attachmentMatcher.value(path));
  }

  public audienceIncludes(contextName: string): boolean {
    return this.audience === null || this.audience.includes(contextName);
  }

  public bindsContextOn(repoPath: string, contextName: string): boolean {
    return repoPath.endsWith('.md') || this.audienceIncludes(contextName);
  }

  public bindsDesignUnitIn(units: ReadonlySet<DesignUnit>): boolean {
    return (
      this.designUnits === null ||
      this.designUnits.some(bound => [...units].some(changed => changed === bound))
    );
  }

  public isForeignToCodeBlocks(extensions: ReadonlySet<string>): boolean {
    const familyOf = (extension: string) => FamiliesByExtension.get(extension);
    const written = new Set(Array.from(extensions, familyOf));
    const scopedFamilies = this.scopedGlobs.flatMap(glob => {
      const groups = GlobExtension.exec(glob)?.groups;
      return Array.from((groups?.single ?? groups?.listed ?? '').split(','), familyOf);
    });
    return (
      written.size > 0 &&
      !written.has(undefined) &&
      scopedFamilies.length > 0 &&
      scopedFamilies.every(family => family !== undefined && !written.has(family))
    );
  }

  public isLoadedBy(selection: Pick<ReviewSelection, 'loads'>): boolean {
    return (
      this.isAlwaysLoadedInReview ||
      selection.loads(this.reviewEngine.registeredClassifications.map(({ code }) => code))
    );
  }

  public isLocal(): this is LocalRule & this {
    return this.corpus === RuleCorpus.Local;
  }

  public isReviewedBy(reviewer: RuleReviewer): boolean {
    return this.review.some(declared => declared === reviewer);
  }

  public keyNameOf(key: NamedRuleKey): string {
    return this.frontMatter.nestedMapping === null ? key : NestedRuleKeyNames[key];
  }

  public matches(path: string): boolean {
    return this.#pathMatcher.value?.(path) ?? false;
  }

  public matchesAny(paths: readonly string[]): boolean {
    return paths.some(path => this.matches(path));
  }

  public matchesFileName(name: string): boolean {
    return this.#fileNameMatchers.value.some(isMatch => isMatch(name));
  }

  public scopesOverlap(scopes: readonly RuleScope[]): boolean {
    return this.scopes.some(own => scopes.some(candidate => candidate === own));
  }

  public writeCard(): void {
    this.#cardEngine.value.write();
  }
}
