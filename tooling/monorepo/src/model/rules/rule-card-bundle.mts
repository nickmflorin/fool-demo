import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ILibraryRule, IRuleCardBundle } from './types.mts';
import type { RuleId } from '../../config/generated/rule-ids.mts';
import type { RuleBundleKind, RuleBundleKindPattern } from '../../config/rule-bundle-kinds.mts';

import { Paths } from '../../config/paths.mts';
import { RuleBundleKindPatterns, RuleBundleSkillPrefix } from '../../config/rule-bundle-kinds.mts';
import { Lazy } from '../base/index.mts';

import { CardFileState } from './card-engine.mts';
import { RuleFrontMatter } from './front-matter/index.mts';
import { ruleMatcher } from './matcher.mts';
import { GateTable } from './selection/gates/index.mts';

const BytesPerToken = 4;

const DescriptionHead = 'Holds the requirements cards of the rules';

const DescriptionTail = 'preloaded by agents through their skills list.';

/**
 * Defines where a bundle reads the candidate rules, the rules it may carry by name, and the tracked
 * files its kind is computed from.
 */
export interface RuleCardBundleSources {
  readonly candidates: () => readonly ILibraryRule[];
  /**
   * The rules a bundle may carry by name, which reach beyond the candidates to every rule that
   * attaches on a file, on read or on create included, so a named rule needs only a complete card.
   */
  readonly nameable: () => readonly ILibraryRule[];
  readonly trackedFiles: () => readonly string[];
}

/**
 * Owns the generated skill that holds the requirements cards of the rules held on every tracked
 * file of one kind and of the rules the kind names, which an agent preloads through its `skills:`
 * list so it starts with them.
 *
 * The skill is `user-invocable: false`, which keeps it out of the slash menu and still lets an
 * agent preload it, because a skill with `disable-model-invocation: true` cannot be preloaded. Each
 * card follows a `rule-card <stem> <digest>` line, which is what the write gate's release reads
 * back from the agent's transcript to prove the card was delivered.
 */
export class RuleCardBundle implements IRuleCardBundle {
  readonly #sources: RuleCardBundleSources;
  readonly #files = new Lazy((): readonly string[] => {
    const { excludePaths, paths } = this.#pattern;
    const isOfKind = ruleMatcher(paths.flatMap(RuleFrontMatter.expandGlob), {
      excluded: excludePaths.flatMap(RuleFrontMatter.expandGlob),
    });
    return this.#sources.trackedFiles().filter(isOfKind);
  });
  readonly #kind: RuleBundleKind;
  readonly #omittedStems = new Lazy((): readonly RuleId[] => {
    const held = new Set(this.rules.map(rule => rule.stem));
    return this.#pattern.stems.filter(stem => !held.has(stem));
  });
  readonly #root: string;
  readonly #rules = new Lazy((): readonly ILibraryRule[] => {
    const stems = new Set(this.#pattern.stems);
    const held =
      this.files.length === 0
        ? []
        : this.#sources.candidates().filter(rule => RuleCardBundle.#holdsEvery(rule, this.files));
    const named = this.#sources
      .nameable()
      .filter(rule => stems.has(rule.stem as RuleId) && rule.card.isComplete);
    return [...new Map([...held, ...named].map(rule => [rule.stem, rule])).values()].toSorted(
      (left, right) => Number(left.stem > right.stem) - Number(left.stem < right.stem),
    );
  });
  readonly #text = new Lazy(() => {
    const frontMatter = [
      '---',
      `name: ${this.skillName}`,
      `description: ${this.description}`,
      'user-invocable: false',
      '---',
    ].join('\n');
    const cards = this.rules.map(
      rule => `rule-card ${rule.stem} ${rule.card.bodyDigest}\n${rule.card.text}`,
    );
    return `${[frontMatter, ...cards].join('\n\n')}\n`;
  });

  private constructor(root: string, kind: RuleBundleKind, sources: RuleCardBundleSources) {
    this.#kind = kind;
    this.#root = root;
    this.#sources = sources;
  }

  public get description(): string {
    const { paths, stemsClause } = this.#pattern;
    const groups = [
      ...(paths.length > 0 ? [`held on every tracked ${this.#kind} file`] : []),
      ...(stemsClause === null ? [] : [stemsClause]),
    ];
    return `${DescriptionHead} ${groups.join(' and of the rules ')}, ${DescriptionTail}`;
  }

  public get directory(): string {
    return Paths.skills.join(this.skillName);
  }

  public get files(): readonly string[] {
    return this.#files.value;
  }

  public get kind(): RuleBundleKind {
    return this.#kind;
  }

  public get omittedStems(): readonly RuleId[] {
    return this.#omittedStems.value;
  }

  public get path(): string {
    return `${this.directory}/SKILL.md`;
  }

  public get rules(): readonly ILibraryRule[] {
    return this.#rules.value;
  }

  public get skillName(): `${typeof RuleBundleSkillPrefix}${RuleBundleKind}` {
    return `${RuleBundleSkillPrefix}${this.#kind}`;
  }

  public get state(): CardFileState {
    const file = join(this.#root, this.path);
    if (!existsSync(file)) {
      return CardFileState.Missing;
    }
    return readFileSync(file, 'utf8') === this.text ? CardFileState.Current : CardFileState.Stale;
  }

  public get text(): string {
    return this.#text.value;
  }

  public get tokens(): number {
    return Math.round(Buffer.byteLength(this.text) / BytesPerToken);
  }

  get #pattern(): RuleBundleKindPattern {
    return RuleBundleKindPatterns[this.#kind];
  }

  static #holdsEvery(rule: ILibraryRule, files: readonly string[]): boolean {
    return (
      rule.attachment.onWrite &&
      !rule.hasAppliesWhen &&
      rule.frontMatter.declaredAudience.kind === 'absent' &&
      !GateTable.Production.isGated(rule.stem) &&
      rule.card.isComplete &&
      files.every(file => rule.matches(file))
    );
  }

  public static at(
    root: string,
    kind: RuleBundleKind,
    sources: RuleCardBundleSources,
  ): RuleCardBundle {
    return new RuleCardBundle(root, kind, sources);
  }

  public remove(): void {
    rmSync(join(this.#root, this.directory), { force: true, recursive: true });
  }

  public write(): void {
    mkdirSync(join(this.#root, this.directory), { recursive: true });
    writeFileSync(join(this.#root, this.path), this.text);
  }
}
