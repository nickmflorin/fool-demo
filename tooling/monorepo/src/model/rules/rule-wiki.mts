import type { Check } from './review-engine.mts';
import type { ILibraryRule, IRuleFile, IRuleWiki, RuleRepin } from './types.mts';

import { Lazy } from '../base/index.mts';

import { findingsOf } from './review-engine.mts';
import { RuleFile } from './rule-file.mts';
import { RuleTrees } from './trees.mts';

const RepinCommand = 'yarn rules:repin';

/**
 * Defines what a {@link RuleWiki} reads from outside itself.
 */
export interface RuleWikiSources {
  readonly fileAt: (path: string) => IRuleFile;
  readonly hasFileAt: (path: string) => boolean;
  readonly isPracticesPage: (path: string) => boolean;
  readonly rule: ILibraryRule;
  readonly ruleAt: (stem: string) => ILibraryRule | null;
}

interface ParityTargetContext {
  readonly isPracticesPage: boolean;
  readonly isResolved: boolean;
  readonly rule: ILibraryRule;
  readonly target: string;
}

interface ArgumentContext {
  readonly isPinJudged: boolean;
  readonly pin: null | string;
  readonly rule: ILibraryRule;
}

interface PinContext {
  readonly pin: string;
  readonly rule: ILibraryRule;
}

interface PageContext {
  readonly hasRule: boolean;
  readonly isOrphaned: boolean;
  readonly page: IRuleFile;
  readonly rule: ILibraryRule;
}

interface PinnedRuleContext {
  readonly pinned: ILibraryRule;
  readonly rule: ILibraryRule;
}

const ParityTargetChecks: readonly Check<ParityTargetContext>[] = [
  {
    applies: ({ isResolved }) => !isResolved,
    message: ({ rule, target }) =>
      `${rule.path}: parity comment names "${target}", which does not exist`,
  },
  {
    applies: ({ isPracticesPage, isResolved, rule }) =>
      isResolved && rule.hasWikiPage && !isPracticesPage,
    message: ({ rule, target }) =>
      `${rule.path}: parity comment names "${target}", which is not a practices page ` +
      `under ${RuleTrees.wiki.dir}/ — name the wiki page that argues the rule; the mirror is ` +
      `generated from the library, and an index page argues no rule`,
  },
  {
    applies: ({ isResolved, rule }) => isResolved && !rule.hasWikiPage,
    message: ({ rule, target }) =>
      `${rule.path}: parity comment names "${target}", but ` +
      `${rule.isLocal() ? 'a local rule has' : 'a review lens mirrors to'} no wiki page ` +
      `and carries no parity comment`,
  },
];

const ArgumentChecks: readonly Check<ArgumentContext>[] = [
  {
    applies: ({ rule }) => rule.hasWikiPage && rule.parity.length > 1,
    message: ({ rule }) =>
      `${rule.path}: carries ${String(rule.parity.length)} parity comments, but a ` +
      `rule is argued on one page — keep the one naming the page that argues it`,
  },
  {
    applies: ({ rule }) => rule.hasWikiPage && !rule.hasParityComment,
    message: ({ rule }) =>
      `${rule.path}: has no parity comment naming the page that argues it — name ` +
      `"${rule.wikiPath}", or the page under ${RuleTrees.wiki.dir}/ whose section argues ` +
      `the rule`,
  },
  {
    applies: ({ isPinJudged, pin }) => isPinJudged && pin === null,
    message: ({ rule }) =>
      `${rule.wiki.argumentPath}: carries no "${rule.wiki.argumentSyncMarker}" ` +
      `marker, so nothing records which version of ${rule.path} it was written against — ` +
      `add the marker under the section that argues the rule`,
  },
];

const PinChecks: readonly Check<PinContext>[] = [
  {
    applies: ({ pin, rule }) => pin !== rule.digest,
    message: ({ pin, rule }) =>
      `${rule.wiki.argumentPath}: pins ${pin} for ${rule.path}, which is now ` +
      `${rule.digest} — the rule changed and the page has not been reconciled. Read ` +
      `both, update the page if the argument no longer matches the requirement, then run ` +
      `\`${RepinCommand} ${rule.stem}\``,
  },
];

const PageMarkerChecks: readonly Check<PageContext>[] = [
  {
    applies: ({ page }) => page.hasRegionMarker,
    message: ({ rule }) =>
      `${rule.wikiPath}: carries an "only:" region marker, which is a rule-tree device — ` +
      `the wiki page is written for every reader, so nothing in it is fenced from one`,
  },
];

const PagePinChecks: readonly Check<PageContext>[] = [
  {
    applies: ({ hasRule, page }) => page.syncPin !== null && !hasRule && page.hasNamedPinOrEnforcer,
    message: ({ rule }) =>
      `${rule.wikiPath}: carries an unnamed Rule-sync pin, but no library rule sits at ` +
      `${rule.path} — remove the pin, or name the rule it pins as "<!-- Rule-sync: ` +
      `<digest> <stem> -->"`,
  },
  {
    applies: ({ isOrphaned, page }) => page.syncPin !== null && isOrphaned,
    message: ({ rule }) =>
      `${rule.wikiPath}: carries an unnamed Rule-sync pin, but ${rule.path} is ` +
      `argued on "${rule.wiki.argumentPath}" — move the pin to that page, or point the ` +
      `rule's parity comment at this one`,
  },
  {
    applies: ({ isOrphaned, page }) =>
      isOrphaned && page.syncPins.length === 0 && page.pageEnforcers.length === 0,
    message: ({ rule }) =>
      `${rule.wikiPath}: carries no Rule-sync pin and no Enforced-by comment, so it ` +
      `argues no rule and names no tool — pin the rule it argues, name the checker that ` +
      `enforces it as "<!-- Enforced-by: <checker> -->", or delete the page`,
  },
];

const PinnedRuleChecks: readonly Check<PinnedRuleContext>[] = [
  {
    applies: ({ pinned }) => !pinned.hasWikiPage,
    message: ({ pinned, rule }) =>
      `${rule.wikiPath}: pins ${pinned.path}, which has no wiki page to be argued on — remove ` +
      `the pin`,
  },
  {
    applies: ({ pinned, rule }) => pinned.hasWikiPage && pinned.wiki.argumentPath !== rule.wikiPath,
    message: ({ pinned, rule }) =>
      `${rule.wikiPath}: pins ${pinned.path}, whose parity comment names ` +
      `"${pinned.wiki.argumentPath}" — a rule is argued on one page, so remove the pin, or ` +
      `point the rule's parity comment at this page`,
  },
  {
    applies: ({ pinned, rule }) =>
      pinned.hasWikiPage && pinned.wiki.argumentPath === rule.wikiPath && pinned.stem === rule.stem,
    message: ({ rule }) =>
      `${rule.wikiPath}: names its own stem in a Rule-sync pin — the rule at a page's ` +
      `stem takes the unnamed form ` +
      `"${RuleFile.syncMarkerOf({ digest: rule.digest, stem: null })}"`,
  },
];

/**
 * Owns the wiki side of one library rule: the page that argues it, the pin that page carries for
 * it, and the defects of the page at the rule's own stem.
 */
export class RuleWiki implements IRuleWiki {
  readonly #sources: RuleWikiSources;
  readonly #argumentFile = new Lazy(
    (): IRuleFile =>
      this.isArguedAtOwnStem
        ? this.#sources.rule.wikiFile
        : this.#sources.fileAt(this.argumentPath),
  );

  private constructor(sources: RuleWikiSources) {
    this.#sources = sources;
  }

  public get argumentErrors(): readonly string[] {
    const isPinJudged =
      this.#sources.rule.hasWikiPage &&
      this.#sources.isPracticesPage(this.argumentPath) &&
      this.hasArgumentFile;
    const pin = isPinJudged ? this.argumentPin : null;
    const unresolved = new Set(this.#sources.rule.unresolvedParity);
    return [
      ...this.#sources.rule.parity.flatMap(target =>
        findingsOf(ParityTargetChecks, {
          isPracticesPage: this.#sources.isPracticesPage(target),
          isResolved: !unresolved.has(target),
          rule: this.#sources.rule,
          target,
        }),
      ),
      ...findingsOf(ArgumentChecks, {
        isPinJudged,
        pin,
        rule: this.#sources.rule,
      }),
      ...(pin === null
        ? []
        : findingsOf(PinChecks, {
            pin,
            rule: this.#sources.rule,
          })),
    ];
  }

  public get argumentFile(): IRuleFile {
    return this.#argumentFile.value;
  }

  public get argumentPath(): string {
    return (
      this.#sources.rule.parity.find(path => path.startsWith(`${RuleTrees.wiki.dir}/`)) ??
      this.#sources.rule.wikiPath
    );
  }

  public get argumentPin(): null | string {
    return this.hasArgumentFile ? this.argumentFile.pinFor(this.argumentPinStem) : null;
  }

  public get argumentPinStem(): null | string {
    return this.isArguedAtOwnStem ? null : this.#sources.rule.stem;
  }

  public get argumentSyncMarker(): string {
    return RuleFile.syncMarkerOf({
      digest: this.#sources.rule.digest,
      stem: this.argumentPinStem,
    });
  }

  public get hasArgumentFile(): boolean {
    return this.#sources.hasFileAt(this.argumentPath);
  }

  public get isArguedAtOwnStem(): boolean {
    return this.argumentPath === this.#sources.rule.wikiPath;
  }

  public get pageErrors(): readonly string[] {
    const { rule } = this.#sources;
    const context: PageContext = {
      hasRule: rule.exists,
      isOrphaned: rule.exists && rule.hasWikiPage && !this.isArguedAtOwnStem,
      page: rule.wikiFile,
      rule,
    };
    return [
      ...findingsOf(PageMarkerChecks, context),
      ...context.page.duplicatedPinStems.map(
        stem =>
          `${rule.wikiPath}: carries more than one ` +
          `${stem === null ? 'unnamed Rule-sync pin' : `Rule-sync pin for ${stem}`} — keep one, ` +
          `since the check reads the first and a repin rewrites every one`,
      ),
      ...findingsOf(PagePinChecks, context),
      ...[...new Set(context.page.syncPins.flatMap(({ stem }) => stem ?? []))].flatMap(stem =>
        this.#namedPinErrors(stem),
      ),
    ];
  }

  #namedPinErrors(stem: string): string[] {
    const pinned = this.#sources.ruleAt(stem);
    return pinned === null
      ? [
          `${this.#sources.rule.wikiPath}: pins ${stem}, which has no library rule at ` +
            `${RuleTrees.rules.dir}/${stem}${RuleTrees.rules.suffix} — remove the pin, or ` +
            `correct the stem it names`,
        ]
      : findingsOf(PinnedRuleChecks, { pinned, rule: this.#sources.rule });
  }

  public static of(sources: RuleWikiSources): RuleWiki {
    return new RuleWiki(sources);
  }

  public repinned(): RuleRepin {
    const { rule } = this.#sources;
    if (!this.hasArgumentFile) {
      throw new Error(`${this.argumentPath}, the page ${rule.path} is argued on, does not exist.`);
    }
    if (this.argumentPin === null) {
      throw new Error(
        this.isArguedAtOwnStem
          ? `${this.argumentPath} carries no Rule-sync marker to repin.`
          : `${this.argumentPath} carries no Rule-sync marker for ${rule.stem} to repin.`,
      );
    }
    return {
      markdown: this.argumentFile.repinnedTo(rule.digest, { stem: this.argumentPinStem }),
      path: this.argumentPath,
    };
  }
}
