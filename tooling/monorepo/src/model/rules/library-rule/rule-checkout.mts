import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';

import type { RuleCorpusLocation } from './types.mts';
import type { ILibraryRule, IRuleFile } from '../types.mts';

import { NavigationPages, RuleCorpus } from '../../../config/rules.mts';
import { RuleFile } from '../rule-file.mts';
import { RuleTrees } from '../trees.mts';

import { namesLocalRule } from './corpus.mts';
import { groundedStemOf } from './stems.mts';

export interface RuleCheckoutOptions {
  readonly build: (root: string, location: RuleCorpusLocation) => ILibraryRule;
  readonly libraryPathOf: (stem: string) => string;
  readonly owner: ILibraryRule;
  readonly root: null | string;
  readonly rules: (() => readonly ILibraryRule[]) | null;
}

export class RuleCheckout {
  readonly #options: RuleCheckoutOptions;

  public constructor(options: RuleCheckoutOptions) {
    this.#options = options;
  }

  #resolvedRule(location: RuleCorpusLocation): ILibraryRule | null {
    if (this.#options.rules !== null) {
      return this.#options.rules().find(rule => rule.stem === location.stem) ?? null;
    }
    const rule = this.#options.build(
      this.#rootFor(this.#options.libraryPathOf(location.stem)),
      location,
    );
    return rule.exists ? rule : null;
  }

  #rootFor(path: string): string {
    if (this.#options.root === null) {
      throw new Error(
        `The rule at "${this.#options.owner.stem}" was built from markdown alone, so it has no ` +
          `checkout to resolve ${path} in.`,
      );
    }
    return this.#options.root;
  }

  public groundedRuleAt(path: string): ILibraryRule | null {
    const stem = groundedStemOf(path);
    if (stem === null || NavigationPages.has(basename(path)) || !existsSync(this.pathOf(path))) {
      return null;
    }
    return this.#resolvedRule({
      corpus: namesLocalRule(path) ? RuleCorpus.Local : RuleCorpus.Committed,
      stem,
    });
  }

  public parityFileAt(path: string): IRuleFile | null {
    if (!existsSync(this.pathOf(path))) {
      return null;
    }
    if (path === this.#options.owner.wikiPath) {
      return this.#options.owner.wikiFile;
    }
    const sibling =
      this.#options.rules !== null &&
      path.startsWith(`${RuleTrees.rules.dir}/`) &&
      path.endsWith(RuleTrees.rules.suffix)
        ? this.#options.rules().find(rule => rule.path === path)
        : undefined;
    return sibling ?? RuleFile.from({ path: this.pathOf(path) });
  }

  public pathOf(path: string): string {
    return join(this.#rootFor(path), path);
  }

  public ruleAt(stem: string): ILibraryRule | null {
    if (namesLocalRule(stem) !== this.#options.owner.isLocal()) {
      return null;
    }
    if (NavigationPages.has(`${basename(stem)}${RuleTrees.rules.suffix}`)) {
      return null;
    }
    if (stem === this.#options.owner.stem) {
      return this.#options.owner.exists ? this.#options.owner : null;
    }
    return this.#resolvedRule({ corpus: this.#options.owner.corpus, stem });
  }
}
