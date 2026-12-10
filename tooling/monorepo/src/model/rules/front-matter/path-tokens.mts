import type { GlobListSource } from './types.mts';
import type {
  GlobListKey,
  IRulePathTokens,
  SpelledOutRulePathToken,
  UnknownPathToken,
} from '../types.mts';

import { RuleFrontMatterKey } from '../../../config/rules.mts';

import { GlobListKeys } from './constants.mts';
import { expandGlob, spelledOutTokensIn, unknownTokensIn } from './glob-tokens.mts';

/**
 * Reads the path globs of a rule's frontmatter that name tokens: the lists a token could stand for,
 * the tokens no set declares, the tokened globs of `paths` and the glob keys that cannot be read.
 */
export class RulePathTokens implements IRulePathTokens {
  readonly #source: GlobListSource;

  private constructor(source: GlobListSource) {
    this.#source = source;
  }

  public get anticipatesOverlappingPaths(): readonly string[] {
    const declared = new Set(this.#source.declaredGlobList(RuleFrontMatterKey.Paths) ?? []);
    return (this.#source.declaredGlobList(RuleFrontMatterKey.Anticipates) ?? []).filter(glob =>
      declared.has(glob),
    );
  }

  public get spelledOutTokens(): readonly SpelledOutRulePathToken[] {
    return GlobListKeys.flatMap(key =>
      spelledOutTokensIn(this.#source.declaredGlobList(key) ?? []).map(finding => ({
        ...finding,
        key,
      })),
    );
  }

  public get tokenedPaths(): readonly string[] {
    return (this.#source.declaredGlobList(RuleFrontMatterKey.Paths) ?? []).filter(
      glob => expandGlob(glob).join(',') !== glob,
    );
  }

  public get unknownTokens(): readonly UnknownPathToken[] {
    return GlobListKeys.flatMap(key =>
      (this.#source.declaredGlobList(key) ?? []).flatMap(glob =>
        unknownTokensIn(glob).map(token => ({ glob, key, token })),
      ),
    );
  }

  public get unreadablePathKeys(): readonly GlobListKey[] {
    return [
      ...(this.#source.declaredGlobList(RuleFrontMatterKey.Paths)?.length === 0
        ? [RuleFrontMatterKey.Paths]
        : []),
      ...(this.#source.declaredGlobList(RuleFrontMatterKey.Anticipates)?.length === 0
        ? [RuleFrontMatterKey.Anticipates]
        : []),
    ];
  }

  public static of(source: GlobListSource): RulePathTokens {
    return new RulePathTokens(source);
  }
}
