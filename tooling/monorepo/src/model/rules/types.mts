import type { Result } from '@tooling/lib/errors';
import type { MarkdownDocument, MarkdownParseError } from '@tooling/lib/markdown';

import type { CardFileState } from './card-engine.mts';
import type { RuleHeaderData, RuleHeaderInput, RuleTrigger } from './header/schemas.mts';
import type { RuleStem } from './library-rule/rule-stem.mts';
import type { RegionSplit } from './regions.mts';
import type { CardPath, IndexPath, TreePath } from './trees.mts';
import type { TierField } from '../../config/context-budget.mts';
import type { RuleBundleKind } from '../../config/rule-bundle-kinds.mts';
import type {
  DeclaredKind,
  DesignUnit,
  FlatRuleKey,
  NamedRuleKey,
  PlanSurface,
  ReviewedFileKind,
  RuleCorpus,
  RuleExcludeAgent,
  RuleFrontMatterKey,
  RuleGenre,
  RuleId,
  RuleOperation,
  RuleReviewer,
  RuleReviewShape,
  RuleScope,
  RuleSeverityBandKey,
  SeverityKind,
} from '../../config/rules.mts';
import type { ReviewSelection } from '../github/reviews/classifications/selection.mts';
import type { IClassification } from '../github/reviews/classifications/types.mts';
import type { ZodError } from 'zod';

/**
 * Defines what a list-valued frontmatter key holds, as the parity checker reads it.
 *
 * An absent key and an unreadable one are kept apart from an empty list, because `[]` declares a
 * rule that loads on no operation or that no review applies, while the other two are defects the
 * parity checker reports.
 */
export type DeclaredList<Value = string> =
  | { readonly kind: typeof DeclaredKind.Absent; readonly values?: never }
  | { readonly kind: typeof DeclaredKind.List; readonly values: readonly Value[] }
  | { readonly kind: typeof DeclaredKind.Unreadable; readonly values?: never };

/**
 * Defines what a scalar frontmatter key holds, as the parity checker reads it.
 *
 * An absent key is kept apart from an unreadable one, because every scalar key the checker reads
 * this way is optional and its absence is a value, while an unreadable spelling is a defect.
 */
export type DeclaredScalar =
  | { readonly kind: typeof DeclaredKind.Absent; readonly value?: never }
  | { readonly kind: typeof DeclaredKind.Scalar; readonly value: string }
  | { readonly kind: typeof DeclaredKind.Unreadable; readonly value?: never };

/**
 * Defines one band of a {@link SeverityDeclaration}, as a rule's `severity` lists it.
 */
export interface SeverityBand {
  /**
   * The highest rung the band allows, or null where it sets no ceiling.
   */
  readonly max: null | string;
  /**
   * The lowest rung the band allows, or null where it sets no floor.
   */
  readonly min: null | string;
  readonly when: readonly string[];
}

/**
 * Defines the `severity` a rule declares in its frontmatter, which is absent where it declares
 * none.
 */
export type SeverityDeclaration =
  | {
      readonly bands: readonly SeverityBand[];
      readonly kind: typeof SeverityKind.Bands;
      readonly rung?: never;
    }
  | { readonly bands?: never; readonly kind: typeof SeverityKind.Absent; readonly rung?: never }
  | { readonly bands?: never; readonly kind: typeof SeverityKind.Rung; readonly rung: string };

/**
 * Defines what a new rule declares, from which its frontmatter is built.
 */
export interface RuleFrontMatterDeclaration {
  readonly classifications: readonly string[];
  readonly description: string;
  readonly excludePaths: readonly string[];
  readonly operations: readonly string[];
  readonly paths: readonly string[];
  readonly reviewers: readonly string[];
  readonly severity: SeverityDeclaration;
}

/**
 * Defines the YAML frontmatter of a rule file, in either tree and in the flat or the nested form,
 * read key by key.
 */
export interface IRuleFrontMatter {
  /**
   * The one sentence naming the situations a write-only rule is about, collapsed to one line and
   * empty where the rule declares none.
   *
   * A rule that declares one holds no write: the write gate lists it with that line on every write
   * it governs until it has been read, so a writer reads it only when the line fits. The mirror
   * never carries it, because Copilot has no write gate to show it to.
   */
  readonly appliesWhen: string;
  /**
   * The contexts the rule loads in, null where it declares none, which means every context, and
   * null where the key cannot be read, which `rules:check` reports.
   */
  readonly audience: null | readonly string[];
  blockOf(key: string): readonly string[];
  /**
   * The context-budget tier the rule's globs place it in: always on where it declares none,
   * universal where it names the universal glob, and scoped otherwise.
   *
   * A rule whose `paths` is present but unreadable is scoped rather than always-on: it matches
   * nothing, so the budget reports it unreached instead of charging it to every turn.
   */
  readonly budgetTier: TierField;
  /**
   * The classifications the rule declares in its nested `review` object, empty where it declares
   * none or keeps the legacy top-level shape.
   */
  readonly classifications: readonly string[];
  /**
   * The regular expressions of the `content` list, leaving out a source that does not compile.
   */
  readonly contentPatterns: readonly RegExp[];
  /**
   * The `anticipates` block list: null where the key is absent, and `[]` where it is present and
   * nothing could be read out of it.
   */
  readonly declaredAnticipates: null | string[];
  readonly declaredAudience: DeclaredList;
  /**
   * The `content` list of regular-expression sources as declared, every source kept whether or not
   * it compiles.
   */
  readonly declaredContent: DeclaredList;
  /**
   * The `design-units` list as declared, every value kept whether or not it names a unit.
   */
  readonly declaredDesignUnits: DeclaredList;
  readonly declaredEnforcedBy: DeclaredList;
  /**
   * The `excludeAgent` a mirror declares, or null where it declares none.
   */
  readonly declaredExcludeAgent: null | string;
  readonly declaredExcludePaths: null | string[];
  /**
   * Reads one of the glob lists a rule declares, as {@link IRuleFrontMatter.declaredAnticipates}
   * reads `anticipates`.
   */
  declaredGlobList(key: GlobListKey): null | string[];
  readonly declaredOperations: DeclaredList;
  readonly declaredPaths: null | string[];
  readonly declaredReview: DeclaredList;
  /**
   * The file kinds the nested `review` object names in `on`, or null where it names none.
   */
  readonly declaredReviewedOn: null | readonly ReviewedFileKind[];
  readonly declaredScope: DeclaredList;
  readonly declaredTriggers: DeclaredList<RuleTrigger>;
  /**
   * The `description`, collapsed to one line.
   *
   * Prettier wraps it across lines at 100 characters in both trees, so the line breaks are
   * formatting rather than content, and comparing them raw would report a difference that is not
   * one.
   */
  readonly description: string;
  /**
   * The design units the rule binds: null where it declares no `design-units`, which binds every
   * unit, and empty where the key cannot be read or lists none. A listed value outside the closed
   * set {@link DesignUnits} is left out.
   */
  readonly designUnits: null | readonly DesignUnit[];
  /**
   * The `enforcement` scalar as the parsed document holds it: absent where the key is missing, and
   * unreadable where its value is not a string.
   */
  readonly enforcement: DeclaredScalar;
  /**
   * The `excludePaths` globs, each token expanded, `[]` where the key is unreadable and null where
   * it is absent.
   *
   * The key sits beside `paths` rather than as a `!` entry inside it, because Claude Code's read
   * attachment and Copilot's `applyTo` take `paths` as positive globs and neither documents a
   * negation.
   */
  readonly excludedGlobs: null | readonly string[];
  readonly flatKeys: readonly FlatRuleKey[];
  /**
   * The globs the rule attaches on, from `applyTo` in a mirror or from `paths` and `anticipates` in
   * the library, each token expanded, `[]` where the key is unreadable and null where it is absent.
   *
   * Absent is the always-on tier, and collapsing it into unreadable would classify a mis-spelled
   * rule as always-on and then demand its Copilot twin widen to every file.
   */
  readonly globs: null | readonly string[];
  /**
   * The `governs` scalar, read as {@link IRuleFrontMatter.enforcement} is.
   */
  readonly governs: DeclaredScalar;
  readonly groundedIn: readonly string[];
  /**
   * Reports whether the parsed frontmatter mapping holds the key as an own property, whatever its
   * value.
   */
  hasKey(key: string): boolean;
  /**
   * The `content` sources that do not compile, each with the message the engine rejected it with.
   */
  readonly invalidContentPatterns: readonly InvalidContentPattern[];
  /**
   * Whether the rule's `enforcement` names a model pass over the diff as what checks it after a
   * write.
   */
  readonly isCheckedAfterWrite: boolean;
  /**
   * Whether the rule's `enforcement` names a tool as checking it completely.
   */
  readonly isCheckedByTool: boolean;
  /**
   * Whether the frontmatter's YAML does not parse, which is false where the file has no
   * frontmatter.
   */
  readonly isMalformed: boolean;
  readonly isPresent: boolean;
  /**
   * The `applyTo` the rule's Copilot mirror carries: its globs joined by commas, or the universal
   * glob where it has none.
   *
   * Copilot reads an empty `applyTo` as matching no file rather than every file.
   */
  readonly mirrorApplyTo: string;
  readonly nestedMapping: null | Readonly<Record<string, unknown>>;
  /**
   * The operations the rule declares, empty where the key declares none or cannot be read, so a
   * rule that declares none loads nowhere rather than everywhere.
   */
  readonly operations: readonly RuleOperation[];
  readonly pathTokens: IRulePathTokens;
  /**
   * The reviews that apply the rule, empty where the key names none or cannot be read.
   */
  readonly review: readonly RuleReviewer[];
  /**
   * The keys of the `review` object, empty where `review` is not an object.
   */
  readonly reviewKeys: readonly string[];
  /**
   * The schema failures of a `review` object, each as the path of the field that failed and the
   * reason, empty where `review` is not an object or reads cleanly.
   */
  readonly reviewSchemaIssues: readonly string[];
  /**
   * The form the `review` key is written in, absent where it is missing or holds neither a list nor
   * an object.
   */
  readonly reviewShape: RuleReviewShape;
  /**
   * The kinds of text the rule declares it governs, empty where it declares none, which is what
   * nearly every rule declares.
   */
  readonly scopes: readonly RuleScope[];
  readonly severity: SeverityDeclaration;
  /**
   * The `min` and `max` rung of every severity band, in file order, empty where the severity is
   * absent or a single rung.
   */
  readonly severityBounds: readonly SeverityBound[];
  /**
   * The urls a lens rule's `sources` frontmatter lists, empty where the file has no frontmatter.
   *
   * @throws {Error}
   *   If the frontmatter is not valid YAML, or its `sources` is not a list of entries that each
   *   carry a `url`.
   */
  readonly sourceUrls: readonly string[];
  /**
   * The keys at the top level of the frontmatter, empty where it is absent or does not parse to a
   * mapping.
   */
  readonly topLevelKeys: readonly string[];
  readonly triggers: readonly RuleTrigger[];
}

/**
 * Defines the readings of a rule's path globs that name tokens.
 */
export interface IRulePathTokens {
  /**
   * The globs in `anticipates` that `paths` lists as well, each as written, in `anticipates` order.
   */
  readonly anticipatesOverlappingPaths: readonly string[];
  /**
   * Every list in `paths`, `anticipates` or `excludePaths` that a token could stand for, in key
   * order, each with the tokened glob and the globs it replaces.
   */
  readonly spelledOutTokens: readonly SpelledOutRulePathToken[];
  /**
   * The globs in `paths` that name a token, which Claude Code reads as written on a rule that
   * attaches on read.
   */
  readonly tokenedPaths: readonly string[];
  /**
   * Every token a glob in `paths`, `anticipates` or `excludePaths` names that no token set
   * declares, in key order and then glob order.
   */
  readonly unknownTokens: readonly UnknownPathToken[];
  /**
   * The keys deciding where the rule attaches, `paths` and `anticipates`, that are present but
   * yield no glob, in that order.
   */
  readonly unreadablePathKeys: readonly GlobListKey[];
}

/**
 * Defines when a rule is handed to an agent, decided by the operations and the reviewers it names.
 */
export interface IRuleAttachment {
  /**
   * Reports whether the rule is handed over on a write to a matching file, which attaches a
   * `create` rule only where the file does not exist yet.
   */
  attachesToWrite(isCreating: boolean): boolean;
  /**
   * The Copilot feature a generated mirror is hidden from, or null where both read it.
   *
   * Copilot's code review reads a mirror only where its rule names `copilot`, and its cloud agent
   * only where the rule loads on a file. The value `plan` is no file operation, because Copilot has
   * no design-document event.
   */
  readonly excludeAgent: null | RuleExcludeAgent;
  /**
   * Whether the operations name `create` beside `write`, which the narrower `create` adds nothing
   * to.
   */
  readonly namesCreateBesideWrite: boolean;
  /**
   * Whether the rule is handed over when a matching file is created.
   *
   * Creation is a write, so a rule naming `write` attaches here too. The narrower `create` exists
   * for a rule with nothing to say about a later edit, such as where a spec goes, which would
   * otherwise be read on every edit of what it once placed.
   */
  readonly onCreate: boolean;
  /**
   * Whether the rule is held against a code block in a markdown page whose language names a file
   * type its `paths` match.
   */
  readonly onFence: boolean;
  /**
   * Whether the rule loads on a file at all, by naming `read`, `write` or `create`.
   *
   * The operation `plan` does not count: it loads a rule at the start of a design document and
   * attaches it to no file, so a rule naming only `plan` reaches a file's Copilot readers no more
   * than one naming nothing.
   */
  readonly onFile: boolean;
  /**
   * Whether the rule is loaded when a session starts a design document.
   */
  readonly onPlan: boolean;
  /**
   * Whether the rule attaches when a matching file is read, which is what its index symlink does.
   */
  readonly onRead: boolean;
  /**
   * Whether the rule is handed over when a matching file is written, a file that does not exist yet
   * included.
   */
  readonly onWrite: boolean;
  /**
   * Whether any Copilot feature reads the rule's mirror, so whether the rule has one.
   */
  readonly reachesCopilot: boolean;
}

/**
 * Defines a library rule's nested header, as its frontmatter writes it or derived from its flat
 * keys, validated against {@link RuleHeaderSchema} and the form the rule's corpus requires.
 */
export interface IRuleHeader {
  readonly defects: readonly string[];
  readonly lines: readonly string[];
  readonly result: Result<RuleHeaderData, ZodError>;
  readonly value: RuleHeaderInput;
}

/**
 * Defines the requirements card of a rule: its body cut down to its requirements, held in a card
 * file of its own.
 */
export interface IRequirementsCard {
  /**
   * The digest of the rule's body the card was cut from, which is not
   * {@link IRequirementsCard.digest}, the digest of the card text.
   */
  readonly bodyDigest: string;
  readonly digest: string;
  /**
   * The error that stopped the rule's body being read, or null where it was read.
   */
  readonly error: MarkdownParseError | null;
  /**
   * The exact content of the card's file: a marker line, a blank line, the card text and one
   * closing newline.
   */
  readonly fileText: string;
  readonly isComplete: boolean;
  /**
   * The card's own text read as a markdown document, or the error that stopped the read.
   */
  readonly markdown: Result<MarkdownDocument, MarkdownParseError>;
  readonly path: CardPath;
  /**
   * The bold-led requirement lines of the card, each without its bullet.
   */
  readonly requirements: readonly string[];
  readonly stem: string;
  readonly text: string;
  readonly tokens: number;
}

/**
 * Defines a file of any rule tree split into its frontmatter, its marker comments and its body.
 */
export interface IRuleFile {
  /**
   * The markdown with its frontmatter and its marker comments removed, trimmed.
   */
  readonly body: string;
  /**
   * The size of the whole file in UTF-8 bytes, frontmatter included.
   */
  readonly bytes: number;
  /**
   * The `excludeAgent` the frontmatter declares, with its quotes removed, or null where it declares
   * none.
   */
  readonly declaredExcludeAgent: null | string;
  /**
   * The `description`, collapsed to one line, and empty where the key is absent or the file has no
   * frontmatter.
   */
  readonly description: string;
  /**
   * The stems that more than one `Rule-sync` pin names, each once, with null standing for the
   * unnamed pin.
   */
  readonly duplicatedPinStems: readonly (null | string)[];
  readonly frontMatter: IRuleFrontMatter;
  /**
   * The library path a mirror's generated marker names, or null where the file carries none.
   */
  readonly generated: null | string;
  /**
   * The globs the rule attaches on, null where the file declares none and the rule is always on,
   * and `[]` where the key that declares them cannot be read.
   */
  readonly globs: null | readonly string[];
  /**
   * Whether the body's agent-only regions open and close cleanly, so its split can be compared.
   */
  readonly hasCleanRegions: boolean;
  readonly hasDescription: boolean;
  /**
   * Whether the file opens with a frontmatter block.
   */
  readonly hasFrontMatter: boolean;
  /**
   * Whether the file carries a `Rule-sync` pin that names a rule's stem, or an `Enforced-by`
   * comment.
   */
  readonly hasNamedPinOrEnforcer: boolean;
  /**
   * Whether the file carries at least one parity comment.
   */
  readonly hasParityComment: boolean;
  /**
   * Whether any line of the file opens an `only:` region, which is a rule-tree device a wiki page
   * never carries.
   */
  readonly hasRegionMarker: boolean;
  /**
   * Reports whether the file's generated marker names the library file the rule sits at, which is
   * what a mirror built from that rule carries.
   */
  isGeneratedFrom(rule: Pick<ILibraryRule, 'path'>): boolean;
  /**
   * The body read as a markdown document, with offsets relative to the body rather than the whole
   * file, or the error that stopped the read.
   */
  readonly markdown: Result<MarkdownDocument, MarkdownParseError>;
  /**
   * The checkers the file's `Enforced-by` comments name outside its fenced code blocks, in file
   * order.
   */
  readonly pageEnforcers: readonly string[];
  /**
   * The counterparts the file's parity comments name, in order.
   */
  readonly parity: readonly string[];
  /**
   * Looks up the digest the file pins for a rule.
   *
   * @param {null | string} stem The stem a named pin carries, or null for the unnamed pin.
   *
   * @returns {null | string} The digest the first matching pin records, or null where none does.
   */
  pinFor(stem: null | string): null | string;
  /**
   * The whole file, frontmatter included.
   */
  readonly raw: string;
  /**
   * The body split into the text every tree shares and its agent-only regions.
   */
  readonly regions: RegionSplit;
  /**
   * Returns the file's markdown with every `Rule-sync` pin for one stem set to a digest, the
   * unnamed pin where the options name no stem.
   *
   * @throws {Error} If the file carries no pin for that stem.
   */
  repinnedTo(digest: string, options?: RuleRepinOptions): string;
  /**
   * The globs the file attaches on, empty where it declares none or they cannot be read.
   */
  readonly scopedGlobs: readonly string[];
  /**
   * The digest the file's unnamed `Rule-sync` pin records, or null where it carries none.
   */
  readonly syncPin: null | string;
  /**
   * Every `Rule-sync` pin the file carries outside its fenced code blocks, in file order.
   */
  readonly syncPins: readonly RuleSyncPin[];
}

/**
 * Defines one `Rule-sync` pin a wiki page carries.
 */
export interface RuleSyncPin {
  readonly digest: string;
  /**
   * The stem of the rule the pin names, or null for the unnamed pin, which pins the rule at the
   * page's own stem.
   */
  readonly stem: null | string;
}

/**
 * Defines what a caller supplies to {@link IRuleFile.repinnedTo}.
 */
export interface RuleRepinOptions {
  /**
   * The stem of the rule whose pin is set, or null for the unnamed pin.
   *
   * @default null
   */
  readonly stem?: null | string;
}

/**
 * Defines a library rule's wiki side: the page that argues it, the pin that page carries for it,
 * and the defects of the page at the rule's own stem.
 */
export interface IRuleWiki {
  readonly argumentErrors: readonly string[];
  /**
   * The page that argues the rule as a rule-file model, whether or not the page exists.
   */
  readonly argumentFile: IRuleFile;
  /**
   * The path of the page that argues the rule: the wiki page its parity comment names, and the
   * page at the rule's own stem where the comment names none.
   */
  readonly argumentPath: string;
  /**
   * The digest the argument page pins for the rule, or null where the page does not exist or
   * carries no such pin.
   */
  readonly argumentPin: null | string;
  readonly argumentPinStem: null | string;
  /**
   * The `Rule-sync` marker the argument page pins the rule's current body with.
   */
  readonly argumentSyncMarker: string;
  /**
   * Whether the page that argues the rule exists in the checkout.
   */
  readonly hasArgumentFile: boolean;
  /**
   * Whether the rule is argued on the page at its own stem rather than on another stem's page.
   */
  readonly isArguedAtOwnStem: boolean;
  /**
   * The defects of the page at the rule's own stem, whether or not that page argues the rule.
   */
  readonly pageErrors: readonly string[];
  /**
   * Resolves the argument page's text with the rule's pin set to the rule's current digest, and the
   * path to write it to.
   *
   * @throws {Error} If the argument page does not exist, or carries no pin for the rule.
   */
  repinned(): RuleRepin;
}

export interface RuleRepin {
  readonly markdown: string;
  readonly path: string;
}

/**
 * Defines where a library rule sits: the corpus it belongs to and its path in the library.
 */
export interface LibraryRuleLocation {
  readonly corpus: RuleCorpus;
  /**
   * The repository-relative path.
   */
  readonly path: string;
  /**
   * The library-relative path without its suffix.
   */
  readonly stem: string;
}

/**
 * Defines what a consumer reads of a rule's review: the defects of its declaration and the
 * classifications its tags resolve to.
 */
export interface IReviewEngine {
  /**
   * The top-level branch of each registered classification, once each and in code order, leaving
   * out a branch the registry excludes by default.
   */
  readonly classificationBranches: readonly IClassification[];
  /**
   * The defects in the rule's review declaration, judged against the committed classification
   * registry, empty where it has none.
   */
  readonly defects: readonly string[];
  /**
   * The defects in a review lens's contract: a count of `sources` that differs from its count of
   * `look-for` lines, and every defect {@link IReviewEngine.lensReferenceDefects} reports.
   */
  readonly lensContractDefects: readonly string[];
  /**
   * The defects in what a review lens refers to: a severity bound naming no rung of the ladder, and
   * a `grounded-in` path naming no rule of the library.
   */
  readonly lensReferenceDefects: readonly string[];
  /**
   * The registry's classifications for the tags the rule declares, leaving out a tag the registry
   * does not hold.
   */
  readonly registeredClassifications: readonly IClassification[];
}

/**
 * Defines one file of the rule library, its frontmatter in the flat or the nested form, which every
 * consumer of the corpus reads.
 */
export interface ILibraryRule extends IRuleFile, LibraryRuleLocation {
  readonly appliesWhen: string;
  /**
   * Reports whether Claude Code's read attachment loads the rule for a repository-relative path:
   * the rule is always on, or one of its globs matches the path.
   *
   * The harness reads `paths` alone and cannot subtract a glob, so `excludePaths` narrows only the
   * readers that compose their own matcher, and this answers what the harness itself loads.
   */
  attachesTo(path: string): boolean;
  readonly attachment: IRuleAttachment;
  /**
   * The contexts the rule loads in, null where it declares none, which means every context, and
   * null where the key cannot be read, which `rules:check` reports.
   */
  readonly audience: null | readonly string[];
  /**
   * Reports whether the rule's audience includes a context.
   *
   * @param {string} contextName
   *   The main context's name, or the `agent_type` a subagent's hook payload carries.
   *
   * @returns {boolean} True where the rule declares no audience or names the context.
   */
  audienceIncludes(contextName: string): boolean;
  /**
   * Reports whether the rule binds a context on a repository-relative path.
   *
   * A markdown page always binds the context. Any other file binds it only where the rule's
   * audience names the context, because a markdown page is never a part a rule's text selector
   * names, so a context list narrows a script's comments and JSDoc blocks and never a page.
   *
   * @param {string} repoPath The repository-relative path of the file the context works on.
   * @param {string} contextName
   *   The main context's name, or the `agent_type` a subagent's hook payload carries.
   *
   * @returns {boolean} True where the rule binds the context on the path.
   */
  bindsContextOn(repoPath: string, contextName: string): boolean;
  /**
   * Reports whether the rule binds any of a set of design units.
   *
   * @returns {boolean} True where the rule declares no `design-units` or names one of the units.
   */
  bindsDesignUnitIn(units: ReadonlySet<DesignUnit>): boolean;
  /**
   * The size of the body in UTF-8 bytes.
   */
  readonly bodyBytes: number;
  /**
   * The rule's body cut down to its requirements.
   */
  readonly card: IRequirementsCard;
  /**
   * The rule's requirements card text, under a line that gives the rule's path.
   */
  readonly cardBlock: string;
  readonly cardPath: CardPath;
  /**
   * The state of the rule's card file in the checkout, against the text its card generates.
   *
   * @throws {Error} If the rule was built from markdown alone, which has no checkout.
   */
  readonly cardState: CardFileState;
  /**
   * The lines of the first bullet list in the body, at most eight items with their continuation
   * lines, and empty where the body has no list.
   *
   * On an applications leaf that list is the checklist a writer holds a block to.
   */
  readonly checklist: readonly string[];
  /**
   * The `applies-when` as declared, absent where no line declares the key, and otherwise its value
   * collapsed to one line, which may be empty.
   */
  readonly declaredAppliesWhen: DeclaredScalar;
  /**
   * The design units the rule binds: null where it declares no `design-units`, which binds every
   * unit, and empty where the key cannot be read or lists none. A listed value outside the closed
   * set {@link DesignUnits} is left out.
   */
  readonly designUnits: null | readonly DesignUnit[];
  /**
   * The digest a wiki page pins to record the rule body it was reconciled against.
   */
  readonly digest: string;
  /**
   * The `enforcement` the rule declares beside its `enforced-by`.
   */
  readonly enforcement: DeclaredScalar;
  /**
   * The `excludePaths` globs a matching path must not match, empty where the key declares none.
   */
  readonly excludedGlobs: readonly string[];
  /**
   * Whether the library file exists in the checkout the rule was built over.
   *
   * @throws {Error} If the rule was built from markdown alone, which has no checkout.
   */
  readonly exists: boolean;
  /**
   * The globs that name no folder, every segment before the last being `**`, which are the only
   * ones a code block's file name can match.
   */
  readonly folderlessGlobs: readonly string[];
  /**
   * The genre the rule's position in the library gives it.
   */
  readonly genre: RuleGenre;
  /**
   * The kind of text the rule declares it governs where that is not a committed file, such as a
   * session.
   */
  readonly governs: DeclaredScalar;
  /**
   * The rules a review lens's `grounded-in` names by their library or wiki path, in the order it
   * lists them, whether written inline or as a block list, and empty where the key is absent.
   *
   * Each is the repository's own instance where the rule was built by a repository, and otherwise
   * one built over the rule's own checkout, so a caller outside a repository compares them by stem
   * and never by identity.
   *
   * @throws {Error} If the rule was built from markdown alone, which has no checkout.
   */
  readonly groundedIn: readonly ILibraryRule[];
  /**
   * Whether the rule declares a non-empty `applies-when`.
   */
  readonly hasAppliesWhen: boolean;
  /**
   * Whether the rule's wiki page exists in the checkout the rule was built over.
   *
   * @throws {Error} If the rule was built from markdown alone, which has no checkout.
   */
  readonly hasWikiFile: boolean;
  /**
   * Whether the rule has a wiki page that argues it: a committed rule that is not a review lens.
   */
  readonly hasWikiPage: boolean;
  readonly header: IRuleHeader;
  /**
   * Whether the rule governs the session, declares `paths`, holds writes and declares no warn hold,
   * which only a local rule's flat form can say.
   */
  readonly holdsWritesOnSession: boolean;
  /**
   * The text a call held on the rule is shown: the card block where the rule loads at session
   * start and its card is complete, and the whole body otherwise.
   *
   * A rule Claude Code loads at session start is already in the session's context in full, so its
   * card is enough there.
   */
  readonly holdText: string;
  /**
   * The rule's identifier: the {@link RuleId} of a committed rule, and the branded stem of a local
   * one.
   *
   * @throws {UnknownRuleError}
   *   If a committed rule's stem is one the generated identifiers do not name.
   */
  readonly id: LocalRuleId | RuleId;
  readonly indexPath: IndexPath;
  /**
   * Whether every line of the body is an agent-only region, so the mirror would carry nothing.
   */
  readonly isAgentOnly: boolean;
  /**
   * Whether every review selection loads the rule, whatever its include and exclude lists name.
   */
  readonly isAlwaysLoadedInReview: boolean;
  /**
   * Whether the rule declares no `paths` and loads wherever its operations reach.
   */
  readonly isAlwaysOn: boolean;
  /**
   * Whether the rule loads on no file and only Claude's review applies it, judged only where both
   * lists are declared and hold only valid values.
   *
   * Such a rule has no mirror, since every Copilot feature would be told to skip it. An absent,
   * unreadable or misspelled list is a defect of its own rather than this intent.
   */
  readonly isClaudeReviewOnly: boolean;
  /**
   * Whether the rule attaches on create or write to at least one glob.
   */
  readonly isCreateScoped: boolean;
  /**
   * Whether a code block in a markdown page can select the rule: it names `fence` and declares
   * `paths`.
   */
  readonly isFenceEligible: boolean;
  /**
   * Reports whether the rule is scoped to programming languages that none of a document's code
   * blocks is written in.
   *
   * Code in one language cannot break a rule about another. A rule with no globs, or with a glob
   * that could match a file outside every programming family, is never foreign, and neither is any
   * rule where no block is given or a block's language is unknown.
   *
   * @param {ReadonlySet<string>} extensions
   *   The extensions of the document's code blocks, the empty string standing for a block whose
   *   language is unknown.
   *
   * @returns {boolean} True where no glob of the rule can match a file in a block's language.
   */
  isForeignToCodeBlocks(extensions: ReadonlySet<string>): boolean;
  /**
   * Whether the rule loads on read for every file, so a session holds it before any design document
   * asks for it.
   */
  readonly isInFloor: boolean;
  /**
   * Reports whether a review tag selection loads the rule, by the classifications the rule
   * declares or by the rule being one every selection loads.
   */
  isLoadedBy(selection: Pick<ReviewSelection, 'loads'>): boolean;
  /**
   * Reports whether the rule lives in the local corpus, narrowing it to a local rule.
   */
  isLocal(): this is LocalRule;
  /**
   * Whether the rule declares the JSDoc or the comment scope, so the prose audience must read it.
   */
  readonly isProseScoped: boolean;
  readonly isReviewed: boolean;
  isReviewedBy(reviewer: RuleReviewer): boolean;
  /**
   * Whether the file is a review lens: a file `--focus` loads, that nothing attaches on read or
   * write, and that carries no wiki page.
   */
  readonly isReviewLens: boolean;
  /**
   * Whether the rule is a review lens that is always on, so no focus area can select it by the
   * files it governs.
   */
  readonly isUnselectableLens: boolean;
  /**
   * Resolves the name a frontmatter key carries in the form the rule is written in, flat or nested.
   */
  keyNameOf(key: NamedRuleKey): string;
  /**
   * Whether Claude Code loads the rule when a session starts: it attaches on read and declares no
   * `paths`.
   *
   * Claude Code loads a `.claude/rules/` file with no `paths` frontmatter at session start, and one
   * whose `paths` is the universal glob only when a matching file is read, so this is narrower than
   * {@link ILibraryRule.isInFloor}.
   */
  readonly loadsAtSessionStart: boolean;
  /**
   * Whether the rule names no operation, so it attaches to no file and loads only where a review or
   * a hook hands it over.
   */
  readonly loadsOnNoOperation: boolean;
  /**
   * Whether the rule attaches when a file it governs is read.
   */
  readonly loadsOnRead: boolean;
  /**
   * The number of `look-for` lines a review lens declares, one expected per source.
   */
  readonly lookForCount: number;
  /**
   * Reports whether the rule attaches to a repository-relative path: one of its globs matches it
   * and none of its `excludePaths` does.
   *
   * A rule whose `paths` is present but unreadable matches nothing rather than everything: the
   * parity checker reports the defect, and treating it as always-on would load the rule on every
   * file until the defect is fixed.
   */
  matches(path: string): boolean;
  matchesAny(paths: readonly string[]): boolean;
  /**
   * Reports whether a bare file name, as a code block's language gives one, matches one of the
   * rule's folderless globs and none of its `excludePaths`.
   */
  matchesFileName(name: string): boolean;
  /**
   * The rule's Copilot mirror as a rule-file model, read on the first member that needs it.
   *
   * @throws {Error} If the rule was built from markdown alone, which has no checkout.
   */
  readonly mirrorFile: IRuleFile;
  readonly mirrorPath: TreePath<'instructions'>;
  readonly nestedMarkdown: string;
  readonly operations: readonly RuleOperation[];
  readonly parityFiles: readonly IRuleFile[];
  /**
   * The body with every line of a fenced code block emptied.
   */
  readonly prose: string;
  readonly review: readonly RuleReviewer[];
  /**
   * The file kinds a review applies the rule to, every kind where its review entry names no `on`.
   */
  readonly reviewedOn: readonly ReviewedFileKind[];
  readonly reviewEngine: IReviewEngine;
  readonly ruleStem: RuleStem;
  readonly scopes: readonly RuleScope[];
  scopesOverlap(scopes: readonly RuleScope[]): boolean;
  /**
   * The URLs a review lens lists under `sources`, empty where the file declares none or has no
   * frontmatter.
   */
  readonly sources: readonly string[];
  /**
   * The `Rule-sync` marker a wiki page pins this rule's body with.
   */
  readonly syncMarker: string;
  /**
   * The paths a review lens's `grounded-in` lists that name no rule of the checkout, each as
   * written: a file that does not exist, a path outside the library and the wiki, or a page no
   * library rule sits beside.
   *
   * @throws {Error} If the rule was built from markdown alone, which has no checkout.
   */
  readonly unresolvedGroundedIn: readonly string[];
  readonly unresolvedParity: readonly string[];
  readonly wiki: IRuleWiki;
  /**
   * The rule's wiki page as a rule-file model, whether or not the page exists.
   *
   * @throws {Error} If the rule was built from markdown alone, which has no checkout.
   */
  readonly wikiFile: IRuleFile;
  /**
   * The path of the rule's wiki page, whether or not the rule has one.
   */
  readonly wikiPath: TreePath<'wiki'>;
  /**
   * Writes the rule's card file in the checkout where it is missing or stale, and leaves a current
   * one untouched.
   *
   * @throws {Error} If the rule was built from markdown alone, which has no checkout.
   */
  writeCard(): void;
}

/**
 * Defines a file a model pass over the diff checks, by its path relative to its checkout and its
 * text.
 */
export interface CheckedFile {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines a rule a model pass over the diff applies, with the paths of the checked files it
 * governs.
 */
export interface DiffRuleSelection {
  readonly paths: readonly string[];
  readonly rule: ILibraryRule;
}

/**
 * Defines the plan tier: the rules that name `plan`, split into the core group and one group per
 * plan surface.
 */
export interface PlanTier {
  /**
   * The rules that sit under no plan surface's library directories.
   */
  readonly core: readonly ILibraryRule[];
  /**
   * The rules under each plan surface's library directories, keyed by the surface.
   */
  readonly surfaces: Readonly<Record<PlanSurface, readonly ILibraryRule[]>>;
}

/**
 * Defines one corpus of the rule library: its rules, the requirements card files generated from
 * them and, for the committed corpus, the card-bundle skills.
 */
export interface IRuleLibrary {
  /**
   * Writes the card file of each card rule whose file is missing or stale, and removes every card
   * file of the corpus that no card rule generates.
   */
  buildCards(): { removed: CardPath[]; written: CardPath[] };
  /**
   * One bundle for each bundle kind, the empty ones included, and none for any corpus but the
   * committed one.
   */
  readonly bundleCandidates: readonly IRuleCardBundle[];
  /**
   * Reports, one line each, every bundle that names a rule it cannot carry, every bundle that is
   * missing or stale and every bundle skill of the corpus that no bundle generates, without writing
   * anything.
   */
  bundleDrift(): string[];
  /**
   * The candidate bundles that hold at least one rule.
   */
  readonly bundles: readonly IRuleCardBundle[];
  /**
   * The findings on card rules whose card cannot carry their requirements, one per rule whose body
   * the rule reader cannot read or whose card keeps no bold-led requirement.
   */
  readonly cardDefects: string[];
  /**
   * Reports, one line each, the card files of the listed stems in this corpus that are missing,
   * stale or generated by no card rule, without writing anything.
   */
  cardDriftOf(stems: readonly string[]): string[];
  /**
   * The corpus's rules that hold writes, which are the rules a card file is generated for.
   */
  readonly cardRules: readonly ILibraryRule[];
  /**
   * Reports, one line each, every card file of the corpus that is missing, stale or generated by no
   * card rule, without writing anything.
   */
  checkCards(): string[];
  /**
   * Selects the corpus's rules that a model pass over the diff checks the files against, each with
   * the paths of the files it governs.
   */
  checkedAfterWriteFor(files: readonly CheckedFile[]): readonly DiffRuleSelection[];
  /**
   * The advisories on how the corpus's rules use the committed classification registry, one line
   * each, for a classification no rule uses and for a rule whose classifications span too many
   * top-level branches.
   */
  readonly classificationAdvisories: readonly string[];
  /**
   * The findings on rules that declare `design-units`, one per defect: the key declared on a rule
   * whose operations leave out `plan`, a value that is not a non-empty list of strings, or a unit
   * outside {@link DesignUnits}.
   */
  readonly designUnitDefects: string[];
  /**
   * The corpus's rules that name `plan`, split into the core group and the surface groups.
   */
  readonly planTier: PlanTier;
  /**
   * The findings on bundles that no committed agent lists in its `skills:`, one per bundle whose
   * cards no agent preloads.
   */
  readonly preloadDefects: string[];
  /**
   * The contract defects of every review lens in the corpus, one line each.
   */
  readonly reviewLensDefects: readonly string[];
  readonly reviewLenses: readonly ILibraryRule[];
  /**
   * Selects the corpus's review lenses that a set of repository-relative paths selects by path
   * alone, as a production review of those paths reads them.
   */
  reviewLensesFor(paths: readonly string[]): readonly ILibraryRule[];
  /**
   * Every rule in the corpus, whether or not it holds writes.
   */
  readonly rules: readonly ILibraryRule[];
  /**
   * The findings on rules that govern a session and still hold writes, one per rule whose `paths`
   * and `write` operation hold a write no file change can break, with no `applies-when` line.
   */
  readonly sessionHoldDefects: string[];
  /**
   * Writes the bundles that are missing or stale and removes the bundle skills of this corpus that
   * no bundle generates, leaving the other corpus's bundles alone.
   */
  syncBundles(): { removed: string[]; written: string[] };
  /**
   * Writes the card files of the listed stems in this corpus that are missing or stale, and removes
   * those no card rule generates, leaving every other card file alone.
   */
  syncCardsOf(stems: readonly string[]): { removed: CardPath[]; written: CardPath[] };
  /**
   * The registry's classifications that no rule in the corpus names, itself or through a
   * descendant.
   */
  readonly unusedClassifications: readonly IClassification[];
}

/**
 * Defines one generated card-bundle skill: the cards of the rules held on every tracked file of one
 * kind and of the rules the kind names, and the skill file that holds them.
 */
export interface IRuleCardBundle {
  readonly description: string;
  readonly directory: string;
  readonly files: readonly string[];
  readonly kind: RuleBundleKind;
  /**
   * The stems the kind names whose rules the bundle does not carry, because no rule that may be
   * named has the stem or its card is thin.
   */
  readonly omittedStems: readonly string[];
  readonly path: string;
  remove(): void;
  readonly rules: readonly ILibraryRule[];
  readonly skillName: string;
  readonly state: CardFileState;
  readonly text: string;
  readonly tokens: number;
  write(): void;
}

/**
 * Defines a committed rule, whose identifier is the generated {@link RuleId} of its stem.
 */
export interface CommittedRule extends ILibraryRule {
  readonly corpus: typeof RuleCorpus.Committed;
  readonly id: RuleId;
}

declare const localRuleIdBrand: unique symbol;

/**
 * Defines the identifier of a local rule: its stem with the `.local` marker kept.
 *
 * The marker keeps `workflow/checkout-selection.local` from ever equalling the committed
 * `workflow/checkout-selection`, and the brand keeps a bare string from being taken for one.
 */
export type LocalRuleId = string & { readonly [localRuleIdBrand]: true };

/**
 * Defines a local rule, whose identifier is its stem with the `.local` marker kept.
 */
export interface LocalRule extends ILibraryRule {
  readonly corpus: typeof RuleCorpus.Local;
  readonly id: LocalRuleId;
}

/**
 * Defines a rule of the library, narrowed by its `corpus` to the identifier it carries.
 */
export type Rule = CommittedRule | LocalRule;

/**
 * Defines one set of tracked paths that match the same Copilot mirrors, with the bytes those
 * mirrors total.
 */
export interface IMirrorReachFinding {
  readonly bytes: number;
  /**
   * Renders the finding as one line naming a representative path, how many more paths share its
   * matches, the bytes against the ceiling and the matched rule stems.
   */
  describe(ceilingBytes: number): string;
  /**
   * The first path, in sorted order, of the set of tracked paths that share these matches.
   */
  readonly path: string;
  readonly pathCount: number;
  readonly stems: readonly string[];
}

/**
 * Defines what {@link MirrorReachFinding.of} builds a finding from: one representative path, how
 * many paths share its matches, and the matched rule stems with their total bytes.
 */
export type MirrorReachFindingSources = Omit<IMirrorReachFinding, 'describe'>;

/**
 * Defines what {@link CopilotMirrorReach.of} measures: the tracked paths and the library rules
 * whose mirrors may apply to them.
 */
export interface CopilotMirrorReachSources {
  readonly paths: readonly string[];
  readonly rules: readonly ILibraryRule[];
}

/**
 * Defines the rules whose mirrors share one `applyTo`: the first of them, which stands for the
 * group when a path is matched, and the mirror bytes and stems of all of them.
 */
export interface MirrorGroup {
  readonly applyTo: string;
  readonly bytes: number;
  readonly representative: ILibraryRule;
  readonly stems: readonly string[];
}

/**
 * Defines the tracked paths that match the same mirror groups: the first of them, how many there
 * are, and the groups they match.
 */
export interface MirrorGroupReach {
  readonly matched: readonly MirrorGroup[];
  readonly path: string;
  readonly pathCount: number;
}

/**
 * Defines the four paths a stem takes: its index link, its library file, its Copilot mirror and its
 * wiki page.
 */
export interface RulePaths {
  readonly index: IndexPath;
  readonly library: TreePath<'rules'>;
  readonly mirror: TreePath<'instructions'>;
  readonly wiki: TreePath<'wiki'>;
}

/**
 * Defines a pattern in a review lens's `content` that does not compile as a regular expression.
 */
export interface InvalidContentPattern {
  /**
   * The message the regular-expression engine rejected the pattern with.
   */
  readonly reason: string;
  /**
   * The pattern as the frontmatter writes it.
   */
  readonly source: string;
}

/**
 * Defines one `min` or `max` entry of a severity band.
 */
export interface SeverityBound {
  /**
   * Whether the entry sets the band's floor or its ceiling.
   */
  readonly bound: typeof RuleSeverityBandKey.Max | typeof RuleSeverityBandKey.Min;
  /**
   * The rung the entry names, as written.
   */
  readonly rung: string;
}

/**
 * Defines a frontmatter key that holds a block list of globs.
 */
export type GlobListKey = (typeof RuleFrontMatterKey)['Anticipates' | 'ExcludePaths' | 'Paths'];

/**
 * Defines a token a rule's glob names that no token set declares.
 */
export interface UnknownPathToken {
  readonly glob: string;
  readonly key: GlobListKey;
  /**
   * The token's name, without its angle brackets.
   */
  readonly token: string;
}

/**
 * Defines one list of globs that a token could stand for.
 */
export interface SpelledOutPathToken {
  /**
   * The tokened glob that stands for the list.
   */
  readonly glob: string;
  readonly replaces: readonly string[];
}

/**
 * Defines a {@link SpelledOutPathToken} together with the frontmatter key whose list holds it.
 */
export interface SpelledOutRulePathToken extends SpelledOutPathToken {
  readonly key: GlobListKey;
}
