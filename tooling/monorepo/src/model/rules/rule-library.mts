import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';

import type { Check } from './review-engine.mts';
import type { CardPath } from './trees.mts';
import type {
  CheckedFile,
  DiffRuleSelection,
  ILibraryRule,
  IRuleCardBundle,
  IRuleLibrary,
  PlanTier,
} from './types.mts';
import type { IAgentDefinition } from '../claude/index.mts';
import type { IClassification } from '../github/reviews/classifications/types.mts';

import { ClassificationSplitBranches } from '../../config/classifications.mts';
import { Paths } from '../../config/paths.mts';
import { RuleBundleKind, RuleBundleSkillPrefix } from '../../config/rule-bundle-kinds.mts';
import {
  DeclaredKind,
  DesignUnits,
  PlanSurface,
  RuleCorpus,
  RuleFrontMatterKey,
  RuleOperation,
} from '../../config/rules.mts';
import { Lazy } from '../base/index.mts';
import { ClassificationRegistry } from '../github/reviews/classifications/index.mts';

import { CardFileState } from './card-engine.mts';
import { RuleFrontMatter } from './front-matter/index.mts';
import { LibraryRule, namesLocalRule, RuleStem } from './library-rule/index.mts';
import { findStems } from './library.mts';
import { findingsOf } from './review-engine.mts';
import { RuleCardBundle } from './rule-card-bundle.mts';
import { diffRulesFor } from './selection/governing.mts';
import { ReviewCorpusReading } from './selection/reviewing/corpus/reading.mts';
import { reviewLensesFor } from './selection/reviewing/review.mts';
import { CardTree } from './trees.mts';

interface AdvisoryContext {
  readonly branches: readonly IClassification[];
  readonly rule: ILibraryRule;
}

const RuleAdvisoryChecks: readonly Check<AdvisoryContext>[] = [
  {
    applies: ({ branches }) => branches.length >= ClassificationSplitBranches,
    message: ({ branches, rule }) =>
      `${rule.path}: its classifications span ${branches.length} top-level branches ` +
      `(${branches.map(({ code }) => code).join(', ')}) — consider splitting it, ` +
      `one construct per rule`,
  },
];

/**
 * Defines what a design-unit check judges one rule's `design-units` by.
 */
interface DesignUnitContext {
  readonly rule: ILibraryRule;
  /**
   * The values the rule's `design-units` lists that name no {@link DesignUnit}, as written.
   */
  readonly unknownUnits: readonly string[];
}

const DesignUnitChecks: readonly Check<DesignUnitContext>[] = [
  {
    applies: ({ rule }) => !rule.operations.includes(RuleOperation.Plan),
    message: ({ rule }) =>
      `${rule.path}: declares ${rule.keyNameOf(RuleFrontMatterKey.DesignUnits)}, though its ` +
      `${rule.keyNameOf(RuleFrontMatterKey.Operations)} do not include "plan", so no ` +
      'design-document write reads the key; take the key out, or add "plan"',
  },
  {
    applies: ({ rule }) => (rule.frontMatter.declaredDesignUnits.values ?? []).length === 0,
    message: ({ rule }) =>
      `${rule.path}: ${rule.keyNameOf(RuleFrontMatterKey.DesignUnits)} is not a non-empty ` +
      'list of strings; list the units it binds, ' +
      'or take the key out so the rule binds every unit',
  },
  {
    applies: ({ unknownUnits }) => unknownUnits.length > 0,
    message: ({ rule, unknownUnits }) =>
      `${rule.path}: design-units names ${unknownUnits.map(unit => `"${unit}"`).join(', ')}, ` +
      `outside the allowed values (${DesignUnits.join(', ')})`,
  },
];

/**
 * Defines where a library reads the agent definitions and the tracked file list its card bundles
 * are computed from.
 *
 * A member that needs a source the library was built without throws.
 */
export interface RuleLibraryOptions {
  readonly agents?: (() => readonly IAgentDefinition[]) | null;
  readonly trackedFiles?: (() => readonly string[]) | null;
}

/**
 * Owns one corpus of the rule library: its rules, the requirements card files generated from them,
 * the card-bundle skills of the committed corpus, and the advisories on how its rules use the
 * classification registry.
 */
export class RuleLibrary implements IRuleLibrary {
  readonly #agents: Lazy<readonly IAgentDefinition[]>;
  readonly #corpus: RuleCorpus;
  readonly #root: string;
  readonly #trackedFiles: Lazy<readonly string[]>;
  readonly #bundleCandidates = new Lazy((): readonly IRuleCardBundle[] =>
    this.#corpus === RuleCorpus.Committed
      ? Object.values(RuleBundleKind).map(kind =>
          RuleCardBundle.at(this.#root, kind, {
            candidates: () => this.cardRules,
            nameable: () => this.rules.filter(rule => rule.attachment.onFile),
            trackedFiles: () => this.#trackedFiles.value,
          }),
        )
      : [],
  );
  readonly #cardRules = new Lazy((): readonly ILibraryRule[] =>
    this.rules.filter(rule => rule.operations.includes(RuleOperation.Write)),
  );
  readonly #classificationAdvisories = new Lazy((): readonly string[] => [
    ...this.unusedClassifications.map(
      ({ code }) => `classification "${code}": no committed rule or lens uses it or a descendant`,
    ),
    ...this.rules.flatMap(rule =>
      findingsOf(RuleAdvisoryChecks, { branches: rule.reviewEngine.classificationBranches, rule }),
    ),
  ]);
  readonly #planTier = new Lazy((): PlanTier => {
    const bySurface = new Map<PlanSurface | undefined, ILibraryRule[]>();
    for (const rule of this.rules.filter(({ attachment }) => attachment.onPlan)) {
      bySurface.set(rule.ruleStem.planSurface, [
        ...(bySurface.get(rule.ruleStem.planSurface) ?? []),
        rule,
      ]);
    }
    return {
      core: bySurface.get(undefined) ?? [],
      surfaces: {
        [PlanSurface.Api]: bySurface.get(PlanSurface.Api) ?? [],
        [PlanSurface.Components]: bySurface.get(PlanSurface.Components) ?? [],
        [PlanSurface.Routes]: bySurface.get(PlanSurface.Routes) ?? [],
      },
    };
  });
  readonly #reviewLenses = new Lazy((): ILibraryRule[] =>
    this.rules.filter(rule => rule.isReviewLens),
  );
  readonly #rules = new Lazy((): readonly ILibraryRule[] =>
    findStems('rules', this.#root, this.#corpus).stems.map(stem =>
      LibraryRule.at(this.#root, { corpus: this.#corpus, stem }),
    ),
  );
  readonly #unusedClassifications = new Lazy((): readonly IClassification[] => {
    const used = new Set(
      this.rules.flatMap(rule =>
        rule.reviewEngine.registeredClassifications.flatMap(node => [node, ...node.ancestors]),
      ),
    );
    return ClassificationRegistry.committed.classifications.filter(node => !used.has(node));
  });

  private constructor(
    root: string,
    corpus: RuleCorpus,
    { agents = null, trackedFiles = null }: RuleLibraryOptions,
  ) {
    this.#corpus = corpus;
    this.#root = root;
    this.#agents = new Lazy((): readonly IAgentDefinition[] => {
      if (agents === null) {
        throw new Error(
          `The ${corpus} rule library at ${root} was built with no agent definitions, so which ` +
            'card bundles an agent preloads cannot be computed.',
        );
      }
      return agents();
    });
    this.#trackedFiles = new Lazy((): readonly string[] => {
      if (trackedFiles === null) {
        throw new Error(
          `The ${corpus} rule library at ${root} was built with no tracked file list, so its ` +
            'card bundles cannot be computed.',
        );
      }
      return trackedFiles();
    });
  }

  public get bundleCandidates(): readonly IRuleCardBundle[] {
    return this.#bundleCandidates.value;
  }

  public get bundles(): readonly IRuleCardBundle[] {
    return this.bundleCandidates.filter(bundle => bundle.rules.length > 0);
  }

  public get cardDefects(): string[] {
    return this.cardRules.flatMap(rule => {
      if (rule.markdown.error !== undefined) {
        return [
          `${rule.path}: the rule reader cannot read its body ` +
            `(${rule.markdown.error.code}: ${rule.markdown.error.message}), so its card ` +
            `${rule.cardPath} holds the title alone; rewrite the construct the reader names`,
        ];
      }
      return rule.card.isComplete
        ? []
        : [
            `${rule.path}: holds writes, and its card ${rule.cardPath} keeps no bold-led ` +
              'requirement, so a held write is handed the title and lead alone; lead each ' +
              'requirement with a bold phrase and run `yarn rules:build`',
          ];
    });
  }

  public get cardRules(): readonly ILibraryRule[] {
    return this.#cardRules.value;
  }

  public get classificationAdvisories(): readonly string[] {
    return this.#classificationAdvisories.value;
  }

  public get designUnitDefects(): string[] {
    return this.rules.flatMap(rule => {
      if (rule.frontMatter.declaredDesignUnits.kind === DeclaredKind.Absent) {
        return [];
      }
      return findingsOf(DesignUnitChecks, {
        rule,
        unknownUnits: (rule.frontMatter.declaredDesignUnits.values ?? []).filter(
          value => !RuleFrontMatter.isDesignUnit(value),
        ),
      });
    });
  }

  public get planTier(): PlanTier {
    return this.#planTier.value;
  }

  public get preloadDefects(): string[] {
    const preloaded = new Set(this.#agents.value.flatMap(agent => agent.skills));
    return this.bundles.flatMap(bundle =>
      preloaded.has(bundle.skillName)
        ? []
        : [
            `${bundle.path}: no agent definition under ${Paths.agents.path} lists ` +
              `${bundle.skillName} in \`skills:\`, so no agent preloads its cards`,
          ],
    );
  }

  public get reviewLensDefects(): readonly string[] {
    return this.reviewLenses.flatMap(lens => lens.reviewEngine.lensContractDefects);
  }

  public get reviewLenses(): ILibraryRule[] {
    return this.#reviewLenses.value;
  }

  public get rules(): readonly ILibraryRule[] {
    return this.#rules.value;
  }

  public get sessionHoldDefects(): string[] {
    return this.cardRules.flatMap(rule =>
      rule.holdsWritesOnSession
        ? [
            `${rule.path}: governs "session" and holds writes, though no file write can break a ` +
              'rule about how a session works; take "write" out of operations, or declare ' +
              'applies-when',
          ]
        : [],
    );
  }

  public get unusedClassifications(): readonly IClassification[] {
    return this.#unusedClassifications.value;
  }

  #cardPathOf(stem: string): CardPath {
    return `${CardTree.dir}/${stem}${CardTree.suffix}`;
  }

  #cardRuleAt(stem: string): ILibraryRule | null {
    if (!existsSync(join(this.#root, RuleStem.of(stem).pathIn('rules')))) {
      return null;
    }
    const rule = LibraryRule.at(this.#root, { corpus: this.#corpus, stem });
    return rule.operations.includes(RuleOperation.Write) ? rule : null;
  }

  #cardsAmong(stems: readonly string[]): { rules: ILibraryRule[]; strays: CardPath[] } {
    const own = stems.filter(stem => namesLocalRule(stem) === (this.#corpus === RuleCorpus.Local));
    const rules = own.flatMap(stem => this.#cardRuleAt(stem) ?? []);
    const held = new Set(rules.map(rule => rule.stem));
    return {
      rules,
      strays: own.flatMap(stem => {
        const path = this.#cardPathOf(stem);
        return !held.has(stem) && existsSync(join(this.#root, path)) ? [path] : [];
      }),
    };
  }

  #strayBundles(): string[] {
    const directory = join(this.#root, Paths.skills.path);
    if (!existsSync(directory)) {
      return [];
    }
    const owned = new Set(this.bundles.map(bundle => bundle.skillName));
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() &&
      entry.name.startsWith(RuleBundleSkillPrefix) &&
      !owned.has(entry.name) &&
      namesLocalRule(entry.name) === (this.#corpus === RuleCorpus.Local)
        ? [Paths.skills.join(entry.name)]
        : [],
    );
  }

  #strayCards(): CardPath[] {
    const directory = join(this.#root, CardTree.dir);
    if (!existsSync(directory)) {
      return [];
    }
    const expected = new Set(this.cardRules.map(rule => rule.cardPath));
    return readdirSync(directory, { encoding: 'utf8', recursive: true }).flatMap(
      (name): CardPath[] => {
        const relative = name.split(sep).join('/');
        if (!relative.endsWith(CardTree.suffix)) {
          return [];
        }
        const stem = relative.slice(0, -CardTree.suffix.length);
        const path: CardPath = `${CardTree.dir}/${stem}${CardTree.suffix}`;
        return !expected.has(path) && namesLocalRule(path) === (this.#corpus === RuleCorpus.Local)
          ? [path]
          : [];
      },
    );
  }

  #sync(
    rules: readonly ILibraryRule[],
    strays: readonly CardPath[],
  ): { removed: CardPath[]; written: CardPath[] } {
    const stale = rules.filter(rule => rule.cardState !== CardFileState.Current);
    for (const rule of stale) {
      rule.writeCard();
    }
    for (const path of strays) {
      rmSync(join(this.#root, path), { force: true });
    }
    return { removed: [...strays], written: stale.map(rule => rule.cardPath) };
  }

  public static at(
    root: string,
    corpus: RuleCorpus,
    options: RuleLibraryOptions = {},
  ): RuleLibrary {
    return new RuleLibrary(root, corpus, options);
  }

  public buildCards(): { removed: CardPath[]; written: CardPath[] } {
    return this.#sync(this.cardRules, this.#strayCards());
  }

  public bundleDrift(): string[] {
    return [
      ...this.bundleCandidates.flatMap(bundle =>
        bundle.omittedStems.length === 0
          ? []
          : [
              `${bundle.path}: carries no card for ${bundle.omittedStems.join(', ')}, which the ` +
                `${bundle.kind} kind names in tooling/monorepo/src/config/rule-bundle-kinds.mts: ` +
                'no rule it can name has that stem and a complete card, so correct the name, or ' +
                "lead the rule's requirements with a bold phrase",
            ],
      ),
      ...this.bundles.flatMap(bundle => {
        const state = bundle.state;
        return state === CardFileState.Current ? [] : [`${bundle.path}: ${state}`];
      }),
      ...this.#strayBundles().map(
        path => `${path}: no card bundle generates it, so nothing keeps it current`,
      ),
    ];
  }

  public cardDriftOf(stems: readonly string[]): string[] {
    const { rules, strays } = this.#cardsAmong(stems);
    return [
      ...rules.flatMap(rule => {
        const state = rule.cardState;
        return state === CardFileState.Current ? [] : [`${rule.cardPath}: ${state}`];
      }),
      ...strays.map(
        path => `${path}: has no library rule that holds writes, so nothing generates it`,
      ),
    ];
  }

  public checkCards(): string[] {
    return [
      ...this.cardRules.flatMap(rule => {
        const state = rule.cardState;
        return state === CardFileState.Current ? [] : [`${rule.cardPath}: ${state}`];
      }),
      ...this.#strayCards().map(
        path => `${path}: has no library rule that holds writes, so nothing generates it`,
      ),
    ];
  }

  public checkedAfterWriteFor(files: readonly CheckedFile[]): readonly DiffRuleSelection[] {
    const pathsByStem = new Map<string, { paths: string[]; rule: ILibraryRule }>();
    for (const { path, text } of files) {
      for (const rule of diffRulesFor(path, { entries: this.rules, text })) {
        const selection = pathsByStem.get(rule.stem) ?? { paths: [], rule };
        selection.paths.push(path);
        pathsByStem.set(rule.stem, selection);
      }
    }
    return [...pathsByStem.values()].toSorted((first, second) =>
      first.rule.stem.localeCompare(second.rule.stem),
    );
  }

  public reviewLensesFor(paths: readonly string[]): readonly ILibraryRule[] {
    return reviewLensesFor(this.reviewLenses, ReviewCorpusReading.ofProduction(paths).reading);
  }

  public syncBundles(): { removed: string[]; written: string[] } {
    const stale = this.bundles.filter(bundle => bundle.state !== CardFileState.Current);
    const strays = this.#strayBundles();
    for (const bundle of stale) {
      bundle.write();
    }
    for (const path of strays) {
      rmSync(join(this.#root, path), { force: true, recursive: true });
    }
    return { removed: strays, written: stale.map(bundle => bundle.path) };
  }

  public syncCardsOf(stems: readonly string[]): { removed: CardPath[]; written: CardPath[] } {
    const { rules, strays } = this.#cardsAmong(stems);
    return this.#sync(rules, strays);
  }
}
