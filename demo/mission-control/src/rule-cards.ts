import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Describes a rule as its card says it, in the card's own words.
 */
export interface RuleCard {
  /**
   * The rule's requirements, in the order the card lists them.
   */
  bullets: string[];
  /**
   * What the rule is for, the first paragraph under its title.
   */
  summary: string;
  title: string;
}

/**
 * Defines the folders that say what a rule requires: its short card, which the write gate delivers,
 * then the full rule, for the few that have no card.
 */
const Folders = ['.rule-cards', '.rule-library'] as const;

/**
 * Returns a line of markdown as plain words, without a closing pointer to another page.
 */
const plain = (text: string): string =>
  text
    .replaceAll('**', '')
    .replaceAll(/ \(`(?:docs|\.rule-library)\/[^)]*\)/g, '')
    .replace(/[,;] (?:as|per|under|which) `(?:docs|\.rule-library)\/[^`]*`[^.]*/g, '')
    .replaceAll('`', '')
    .replaceAll(/\s+/g, ' ')
    .trim();

/**
 * Tells whether a requirement reads on its own, where one that names another page does not.
 */
const standsAlone = (text: string): boolean => !/(?:docs|\.rule-library)\//.test(text);

/**
 * Returns the first sentence of a requirement the card sets in bold, or of the whole item.
 */
const requirementOf = (item: string): string => {
  const [, bold = item] = /^\*\*(.+?)\*\*/s.exec(item) ?? [];
  return plain(bold);
};

const readCard = (text: string): RuleCard => {
  const body = text.replace(/^---\n.*?\n---\n/s, '').replaceAll(/<!--.*?-->/gs, '');
  const bullets = [...body.matchAll(/^- (.+(?:\n {2}\S.*)*)/gm)].map(([, item = '']) =>
    requirementOf(item),
  );
  const alone = bullets.filter(standsAlone);
  return {
    bullets: alone.length > 0 ? alone : bullets,
    summary: plain(
      body
        .split(/\n\s*\n/)
        .map(paragraph => paragraph.trim())
        .find(paragraph => /^(?!Full rule)[A-Z`]/.test(paragraph)) ?? '',
    ),
    title: /^# (.+)$/m.exec(body)?.[1] ?? '',
  };
};

const cards = new Map<string, RuleCard | undefined>();

/**
 * Returns the card of a rule by its id, such as `code-quality/error-handling/custom-errors`, or
 * undefined where the repository has no rule of that name. Each is read from disk once.
 */
export const ruleCard = (
  id: string,
  checkoutRoot = fileURLToPath(new URL('../../../', import.meta.url)),
): RuleCard | undefined => {
  const key = join(checkoutRoot, id);
  if (!cards.has(key)) {
    const path = Folders.map(folder => join(checkoutRoot, folder, `${id}.md`)).find(existsSync);
    cards.set(key, path === undefined ? undefined : readCard(readFileSync(path, 'utf8')));
  }
  return cards.get(key);
};
