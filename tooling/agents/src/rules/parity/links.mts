import { relative, resolve } from 'node:path';

import { isDanglingReference, parsePathReferences, workspaceLocationsOf } from '@tooling/docs/wiki';
import { readIndex, RuleStem, RuleTrees } from '@tooling/monorepo/model';

import type { ParityContext } from './context.mts';

/**
 * Reports every way the index disagrees with the library: an entry that is not a symlink, one that
 * links elsewhere or nowhere, a read-attached rule with no link, and a link on a rule that opts out
 * of read attachment.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per defect.
 */
export const indexErrors = ({ corpus, found, repository, ruleFor }: ParityContext): string[] => {
  /* The harness reads the index and nothing else, so an index that disagrees with the library is
     the one failure that changes what a session is held to. */
  const index = readIndex(repository, corpus);
  return [
    ...index.malformed,
    ...[...index.entries].flatMap(([stem, entry]) => {
      const {
        paths: { index: indexPath, library },
      } = RuleStem.of(stem);
      if (!entry.isLink) {
        return [
          `${indexPath}: is a regular file, but the index holds symlinks into ` +
            `${RuleTrees.rules.dir} — a body lives in the library and the index points at it. On ` +
            `Windows this is what a checkout without \`core.symlinks\` produces`,
        ];
      }
      if (entry.resolved !== resolve(repository.root, library)) {
        return [
          `${indexPath}: links to ${relative(repository.root, entry.resolved)}, but an index ` +
            `entry links to the library file at its own stem, ${library}`,
        ];
      }
      return found.rules.has(stem)
        ? []
        : [`${indexPath}: links to ${library}, which does not exist`];
    }),
    ...[...found.rules].flatMap(stem => {
      const rule = ruleFor(stem);
      const linked = index.entries.has(stem);
      if (rule.loadsOnRead && !linked) {
        return [
          `${rule.path}: attaches on read but the index has no link for it — add the symlink ` +
            `${rule.indexPath}, or remove \`read\` from the rule's operations`,
        ];
      }
      return !rule.loadsOnRead && linked
        ? [
            `${rule.indexPath}: links a rule whose operations exclude read, so the harness would ` +
              `attach it anyway — delete the link, or add \`read\` to the rule's operations`,
          ]
        : [];
    }),
  ];
};

/**
 * Reports every repository path a library rule's prose names that does not exist, for a corpus
 * whose references are checked.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per dangling path.
 */
export const referenceErrors = ({ found, repository, ruleFor, spec }: ParityContext): string[] => {
  if (!spec.checksReferences) {
    return [];
  }
  const references = { locations: workspaceLocationsOf(repository), repository };
  return [...found.rules].flatMap(stem => {
    const rule = ruleFor(stem);
    return parsePathReferences(rule.prose)
      .filter(reference => isDanglingReference(reference, references))
      .map(reference => `${rule.path}: names "${reference}", which does not exist`);
  });
};
