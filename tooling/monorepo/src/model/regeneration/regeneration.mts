import { existsSync } from 'node:fs';
import { join } from 'node:path';

import picomatch from 'picomatch';

import type { RegeneratedFile, RegenerationCommand } from '../../config/regeneration.mts';

import { RegeneratedFiles, Regenerations } from '../../config/regeneration.mts';
import { RuleCorpus } from '../../config/rules.mts';
import { Lazy } from '../base/index.mts';
import { namesLocalRule } from '../rules/library-rule/corpus.mts';
import { LibraryRule } from '../rules/library-rule/library-rule.mts';
import { RuleStem } from '../rules/library-rule/rule-stem.mts';

export { RegenerationCommand } from '../../config/regeneration.mts';

interface CheckoutFile {
  readonly checkoutRoot: string;
  readonly repoPath: string;
}

const isHandWrittenLocalMirror = ({ checkoutRoot, repoPath }: CheckoutFile): boolean => {
  const stem = RuleStem.ofTreePath(repoPath);
  if (stem === null || !namesLocalRule(repoPath)) {
    return false;
  }
  const rule = LibraryRule.at(checkoutRoot, { corpus: RuleCorpus.Local, stem });
  if (repoPath !== rule.mirrorPath) {
    return false;
  }
  return existsSync(join(checkoutRoot, repoPath))
    ? !rule.mirrorFile.isGeneratedFrom(rule)
    : !rule.exists;
};

/**
 * Owns the files the repository generates and the commands that regenerate them.
 */
export class Regeneration {
  /**
   * Defines the regeneration over every file {@link RegeneratedFiles} declares.
   */
  public static readonly declared = new Regeneration();
  readonly #matchers: Lazy<
    readonly (Pick<RegeneratedFile, 'command'> & { readonly matches: picomatch.Matcher })[]
  >;

  private constructor() {
    this.#matchers = new Lazy(() =>
      RegeneratedFiles.map(({ command, pattern }) => ({
        command,
        matches: picomatch(pattern, { dot: true }),
      })),
    );
  }

  /**
   * Resolves the command that regenerates the file at a path relative to the checkout, or `null`
   * where no declared generated file matches it.
   */
  public commandOf(repoPath: string): null | RegenerationCommand {
    return this.#matchers.value.find(({ matches }) => matches(repoPath))?.command ?? null;
  }

  /**
   * Resolves the command a hand edit to the file at a path relative to the checkout is refused
   * with, or `null` where the edit is not refused.
   *
   * The answer is {@link Regeneration.commandOf}'s, except that a hand-written local mirror in the
   * checkout resolves to `null`.
   */
  public refusedCommandOf(
    repoPath: string,
    { checkoutRoot }: Pick<CheckoutFile, 'checkoutRoot'>,
  ): null | RegenerationCommand {
    return isHandWrittenLocalMirror({ checkoutRoot, repoPath }) ? null : this.commandOf(repoPath);
  }

  /**
   * Orders the commands owed for a set of regenerations, adding the commands each one is always
   * followed by and naming each command once.
   */
  public runOrderOf(commands: Iterable<RegenerationCommand>): RegenerationCommand[] {
    return [
      ...new Set([...commands].flatMap(command => [command, ...Regenerations[command].followers])),
    ].toSorted((left, right) => Regenerations[left].order - Regenerations[right].order);
  }
}
