/* Generates the Copilot mirror of the rule library: one
   `.github/instructions/<stem>.instructions.md` per library file, from the library file alone.

     yarn rules:build            regenerate both corpora's mirrors, and the local index links
     yarn rules:build:check      fail if the committed mirror is stale, and report a stale local one

   Copilot has no hook layer to hand it a pointer where a rule stops attaching on read, so every
   library file is mirrored whether or not it has an index symlink. Copilot's code review and cloud
   agent honour an `excludeAgent:` key: a mirror is visible to the review only where its rule's
   `review` names `copilot`, and to the agent only where the rule loads on a read, a write or a
   create. A rule reaching both carries no key, and one reaching neither gets no mirror. The review
   loads every matching mirror into one prompt under a token cap and fails on overflow, which is
   why a rule names `copilot` deliberately.

   The body is the library body with every agent-only region stripped. The key `paths` becomes a
   comma-joined `applyTo`, an absent `paths` the universal glob, and `description` is copied.
   Prettier lays the result out, so `yarn rules:build` writes the committed file byte for byte and
   `--check` compares it that way. A rule fenced whole for Claude has no shared body and is skipped,
   and the checker demands its mirror's absence.

   The committed pass reads and writes nothing carrying the `.local.` marker. The local pass mirrors
   each `.local.`-marked rule the same way and also keeps its `.claude/rules/` link, which a
   committed rule's scaffold writes once and tracks. The flag `--check` fails on the committed
   mirror alone. A machine may keep local files of its own in those trees, and git cannot restore
   one it ignores, so the local pass removes or replaces only a mirror carrying the generated marker
   and a link resolving into the library. */
import { mkdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { RuleCorpus } from '@tooling/monorepo/config/rules';
import type {
  ILibraryRule,
  IndexEntry,
  IRepository,
  LibraryRuleLocation,
} from '@tooling/monorepo/model';
import { LibraryRule, readIndex, RuleFile, RuleStem, RuleTrees } from '@tooling/monorepo/model';
import { formatMarkdown } from '@tooling/prettier/format-markdown';

/**
 * Defines one mirror the generator writes.
 */
export interface Mirror {
  /**
   * The mirror's formatted contents.
   */
  readonly content: string;
  /**
   * The mirror's repository-relative path.
   */
  readonly path: string;
  readonly stem: string;
}

const quoteScalar = (value: string): string => `'${value.replaceAll("'", "''")}'`;

/**
 * Renders the mirror of one library rule, before Prettier lays it out.
 *
 * @returns {string | null}
 *   The mirror's markdown, or `null` for a rule fenced whole for Claude or that no Copilot feature
 *   reads.
 */
export const renderMirror = (rule: ILibraryRule): null | string => {
  if (rule.isAgentOnly || !rule.attachment.reachesCopilot) {
    return null;
  }
  const frontMatter = [
    `applyTo: ${quoteScalar(rule.frontMatter.mirrorApplyTo)}`,
    `description: ${quoteScalar(rule.description)}`,
    ...(rule.attachment.excludeAgent === null
      ? []
      : [`excludeAgent: ${quoteScalar(rule.attachment.excludeAgent)}`]),
  ];
  return (
    `---\n${frontMatter.join('\n')}\n---\n\n${RuleFile.generatedComment(rule.stem)}\n\n` +
    `${rule.regions.shared}\n`
  );
};

/**
 * Renders the mirror of one library file, formatted as Prettier would leave it.
 *
 * The root's Prettier configuration is the repository's own whatever root is passed, so a fixture
 * under a temp dir formats the way the committed tree does.
 *
 * @param {string} root The repository root the library sits under.
 * @param {Pick<LibraryRuleLocation, 'corpus' | 'stem'>} location
 *   The corpus the rule belongs to and its stem.
 *
 * @returns {Promise<Mirror | null>}
 *   The mirror, or null for a rule fenced whole for Claude or read by no Copilot feature.
 */
export const mirrorOf = async (
  root: string,
  location: Pick<LibraryRuleLocation, 'corpus' | 'stem'>,
): Promise<Mirror | null> => {
  const rule = LibraryRule.at(root, location);
  const rendered = renderMirror(rule);
  if (rendered === null) {
    return null;
  }
  return { content: await formatMarkdown(rendered), path: rule.mirrorPath, stem: rule.stem };
};

/**
 * Brings the index's local links into line with the local library: one link for each local rule
 * that attaches on read, relative and at the rule's own stem, and none for any other.
 *
 * Only a link resolving into the library is the generator's to change: a regular file, or a link
 * reaching elsewhere, is left where it stands, and `yarn rules:check` reports it. The committed
 * links are never touched.
 *
 * @param {IRepository} repository The repository to read from.
 *
 * @returns {{removed: string[], written: string[]}} The links changed on disk, each sorted.
 */
export const syncLocalIndex = (
  repository: IRepository,
): { removed: string[]; written: string[] } => {
  const library = `${resolve(repository.root, RuleTrees.rules.dir)}${sep}`;

  const isGenerated = (entry: IndexEntry): boolean =>
    entry.isLink && entry.resolved.startsWith(library);

  const index = readIndex(repository, RuleCorpus.Local);
  const attached = new Map(
    repository.localRules.filter(rule => rule.loadsOnRead).map(rule => [rule.stem, rule] as const),
  );

  const written: string[] = [];
  for (const rule of attached.values()) {
    const link = resolve(repository.root, rule.indexPath);
    const target = resolve(repository.root, rule.path);
    const entry = index.entries.get(rule.stem);
    if (entry !== undefined) {
      if (!isGenerated(entry) || entry.resolved === target) {
        continue;
      }
      unlinkSync(link);
    }
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(relative(dirname(link), target), link);
    written.push(rule.indexPath);
  }

  const removed = [...index.entries]
    .filter(([stem, entry]) => !attached.has(stem) && isGenerated(entry))
    .map(([stem]) => RuleStem.of(stem).paths.index)
    .sort();
  for (const path of removed) {
    unlinkSync(join(repository.root, path));
  }
  return { removed, written };
};
