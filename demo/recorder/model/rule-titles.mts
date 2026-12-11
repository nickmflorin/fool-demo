import { join } from 'node:path';

import { readText } from '@tooling/lib/files';
import { MarkdownDocument } from '@tooling/lib/markdown';
import { escapeRegExp } from '@tooling/lib/regexp';

import { Paths } from '@tooling/monorepo/config/paths';
import { RuleReadDirectories } from '../config/run-recording.mts';

const RuleExtension = '.md';

const RulePathPattern = new RegExp(
  `(?:^|/)(?:${RuleReadDirectories.map(escapeRegExp).join('|')})/(.+?)(?:\\.local)?\\.md$`,
);

/**
 * Names the rules of a checkout for a reader who has not opened them: the title each rule's page
 * gives itself.
 */
export class RuleTitles {
  readonly #checkoutRoot: string;

  private constructor(checkoutRoot: string) {
    this.#checkoutRoot = checkoutRoot;
  }

  public static at(checkoutRoot: string): RuleTitles {
    return new RuleTitles(checkoutRoot);
  }

  /**
   * Reads the rule a path names, in any checkout: its path under the rule library without the
   * extension, or null where the path is no rule, card or rule link.
   */
  public static ruleOf(path: string): null | string {
    return RulePathPattern.exec(path)?.at(1) ?? null;
  }

  /**
   * The title of a rule, from its first heading, or its last path segment in words where the rule
   * has no page in this checkout.
   */
  public titleOf(rule: string): string {
    const text = readText(
      join(this.#checkoutRoot, Paths['rule-library'].path, `${rule}${RuleExtension}`),
    );
    const title = text === null ? null : (MarkdownDocument.read(text).data?.title ?? null);
    if (title !== null) {
      return title;
    }
    const words = (rule.split('/').at(-1) ?? rule).replaceAll('-', ' ');
    return `${words.slice(0, 1).toUpperCase()}${words.slice(1)}`;
  }
}
