import { basename } from 'node:path';

import type { CommittedRule, ILibraryRule, LocalRule } from '../types.mts';

import { NavigationPages, RuleCorpus } from '../../../config/rules.mts';
import { RuleTrees } from '../trees.mts';

import { LocalRuleName } from './constants.mts';

/**
 * Narrows a library file to a committed rule, whose identifier is a {@link RuleId}.
 */
export const isCommittedRule = (rule: ILibraryRule): rule is CommittedRule =>
  rule.corpus === RuleCorpus.Committed;

/**
 * Reports whether a rule's stem, or a file of any rule tree, names a local rule: one whose name
 * carries the `.local` marker as a dot-delimited segment, as in `x.local`, `x.local.md` and
 * `x.local.instructions.md`.
 */
export const namesLocalRule = (name: string): boolean => LocalRuleName.test(basename(name));

export const isPracticesPage = (path: string): boolean =>
  path.startsWith(`${RuleTrees.wiki.dir}/`) &&
  path.endsWith(RuleTrees.wiki.suffix) &&
  !NavigationPages.has(basename(path)) &&
  !namesLocalRule(path);

/**
 * Narrows a library file to a local rule, whose identifier is a {@link LocalRuleId}.
 */
export const isLocalRule = (rule: ILibraryRule): rule is LocalRule =>
  rule.corpus === RuleCorpus.Local;
