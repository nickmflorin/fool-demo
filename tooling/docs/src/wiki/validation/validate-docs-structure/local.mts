import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { Paths } from '@tooling/monorepo/config/paths';
import { DocsChecks } from '@tooling/monorepo/config/wiki';
import type { IRepository } from '@tooling/monorepo/model';

import type { ValidateOptions } from './validate.mts';
import type { ReferenceContext } from '../../path-references.mts';

import { localDocumentsOf } from '../../local-documents.mts';
import {
  isDanglingReference,
  parsePathReferences,
  workspaceLocationsOf,
} from '../../path-references.mts';

import { SkillPage } from './constants.mts';
import { headingSlugs, parseRelativeLinks } from './links.mts';

const LocalDocDirectories = [Paths.claude.local, Paths.skills];

interface LocalPage {
  readonly markdown: string;
  readonly path: string;
}

const localReferenceFindings = (
  { markdown, path: page }: LocalPage,
  references: ReferenceContext,
): string[] =>
  parsePathReferences(markdown)
    .filter(
      path =>
        !SkillPage.test(page) ||
        basename(page) === 'SKILL.md' ||
        path.startsWith(Paths.claude.withTrailingSlash),
    )
    .filter(path => isDanglingReference(path, references))
    .map(path => `${page}: references "${path}", which does not exist`);

const localLinkFindings = (repoRoot: string, page: string, markdown: string): string[] =>
  parseRelativeLinks(markdown).flatMap(({ fragment, path }) => {
    const resolved = path === '' ? page : join(dirname(page), path);
    const label = `${path}${fragment === '' ? '' : `#${fragment}`}`;
    if (!existsSync(join(repoRoot, resolved))) {
      return [`${page}: links to "${label}", which does not exist`];
    }
    if (
      fragment === '' ||
      !resolved.endsWith('.md') ||
      headingSlugs(readFileSync(join(repoRoot, resolved), 'utf8')).has(fragment.toLowerCase())
    ) {
      return [];
    }
    return [`${page}: links to "${label}", whose target has no such heading`];
  });

/**
 * Checks the local markdown a machine keeps, which is `CLAUDE.local.md`, `.claude/local/` and the
 * local skills, for repository paths it names and relative links it carries that resolve to
 * nothing, as the `paths` and `links` checks among the options select.
 *
 * @param {IRepository} repository The repository to read from.
 * @param {ValidateOptions} [options] The checks to run, every one by default.
 *
 * @returns {string[]} One finding per path or link that resolves to nothing.
 */
export const validateLocal = (
  repository: IRepository,
  { checks = DocsChecks }: ValidateOptions = {},
): string[] => {
  const references: ReferenceContext = {
    locations: workspaceLocationsOf(repository),
    repository,
  };
  return localDocumentsOf(repository, LocalDocDirectories)
    .filter(page => page.endsWith('.md'))
    .flatMap(page => {
      const markdown = readFileSync(join(repository.root, page), 'utf8');
      return [
        ...(checks.includes('paths')
          ? localReferenceFindings({ markdown, path: page }, references)
          : []),
        ...(checks.includes('links') ? localLinkFindings(repository.root, page, markdown) : []),
      ];
    });
};
