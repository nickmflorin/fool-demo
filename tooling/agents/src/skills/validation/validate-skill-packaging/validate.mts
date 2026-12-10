import { messageOf } from '@larder/node-lib/errors';
import { trackedFiles } from '@tooling/github/git';
import { Paths } from '@tooling/monorepo/config/paths';
import type { IRepository, ISkill } from '@tooling/monorepo/model';
import { Repository, Skill } from '@tooling/monorepo/model';

import { validateMetadata, validateSkillMarkdown } from './markdown.mts';
import { validateWritePathGating } from './write-paths.mts';

const SkillDefinitionFile = 'SKILL.md';

const VendoredMetadataFile = 'metadata.json';

/**
 * Lists every tracked file under the skills tree, as paths relative to the repository root.
 *
 * Going through `git ls-files` rather than the filesystem is what keeps per-machine untracked
 * skills out of the check.
 */
export const listTrackedSkillFiles = (root: string = Repository.current().root): string[] =>
  trackedFiles(root, [Paths.skills.path]);

/**
 * Lists every file of a local skill under the skills tree, as paths relative to the repository
 * root.
 *
 * @param {IRepository} repository The repository to read from.
 *
 * @returns {string[]} The local skills' paths.
 */
export const listLocalSkillFiles = (repository: IRepository): string[] =>
  repository.localFiles(Paths.skills).map(file => Paths.skills.join(file));

/**
 * Partitions the tracked paths into per-skill file lists and top-level strays.
 *
 * @param {readonly string[]} paths Tracked paths relative to the repository root.
 *
 * @returns {{ skills: Map<string, string[]>, strays: string[] }}
 *   Per-directory files (relative to the skill directory) and any file sitting directly at the
 *   tree's top level.
 */
export const groupSkillFiles = (
  paths: readonly string[],
): {
  skills: Map<string, string[]>;
  strays: string[];
} => {
  const skills = new Map<string, string[]>();
  const strays: string[] = [];
  for (const path of paths) {
    if (!Paths.skills.contains(path)) {
      continue;
    }
    const remainder = path.slice(Paths.skills.withTrailingSlash.length);
    const separator = remainder.indexOf('/');
    if (separator === -1) {
      strays.push(remainder);
      continue;
    }
    const name = remainder.slice(0, separator);
    const files = skills.get(name) ?? [];
    files.push(remainder.slice(separator + 1));
    skills.set(name, files);
  }
  return { skills, strays };
};

const defectsUnlessUnreadable = (path: string, check: () => string[]): string[] => {
  try {
    return check();
  } catch (error) {
    return [`${path}: cannot be read (${messageOf(error)})`];
  }
};

/**
 * Checks one skill's packaging, reading only the files the listing carries for it.
 *
 * Every markdown the skill carries is held to the write-path gate, not only its `SKILL.md`, because
 * the publishing commands live in the reference files, where an ungated one is least visible. A
 * vendored tree is held to it as well, per invariant 7.
 */
const skillDefects = (
  skill: ISkill,
  contents: readonly string[],
  repository: IRepository,
): string[] => {
  const definitionPath = repository.relativeOf(skill.definitionPath);
  const metadataPath = repository.relativeOf(skill.metadataPath);
  const upstream = contents.includes(VendoredMetadataFile) ? skill.upstream : null;
  return [
    ...(contents.includes(SkillDefinitionFile)
      ? defectsUnlessUnreadable(definitionPath, () => validateSkillMarkdown(skill, definitionPath))
      : [`${repository.relativeOf(skill.directory)}: has no SKILL.md, so the skill never loads`]),
    ...(contents.includes(VendoredMetadataFile)
      ? defectsUnlessUnreadable(metadataPath, () =>
          validateMetadata(metadataPath, skill.metadataDeclaration),
        )
      : []),
    ...contents
      .filter(entry => entry.endsWith('.md'))
      .flatMap(entry => {
        const path = repository.relativeOf(skill.pathOf(entry));
        return defectsUnlessUnreadable(path, () =>
          validateWritePathGating(
            path,
            entry === SkillDefinitionFile ? skill.definitionText : skill.fileText(entry),
            upstream,
          ),
        );
      }),
  ];
};

/**
 * Validates every tracked skill except a generated card-bundle skill, which `yarn rules:build`
 * writes rather than a person.
 *
 * The arguments `repository` and `files` are parameters so the tests can point this at a fixture,
 * on the same reasoning as the sibling validators: a backstop that only ever says "the real tree is
 * clean" is satisfied by an implementation that checks nothing.
 *
 * @param {IRepository} repository The repository to read from.
 * @param {readonly string[]} [files]
 *   Tracked paths relative to the root; defaults to `git ls-files`.
 *
 * @returns {string[]} Every packaging defect found; empty when the skills tree is clean.
 */
export const validate = (
  repository: IRepository,
  files: readonly string[] = listTrackedSkillFiles(repository.root),
): string[] => {
  const grouped = groupSkillFiles(files);
  return [
    ...grouped.strays.map(
      stray =>
        `${Paths.skills.join(stray)}: a file at the top level of the skills tree — only skill ` +
        'directories belong there',
    ),
    ...[...grouped.skills]
      .toSorted(([first], [second]) => first.localeCompare(second))
      .flatMap(([name, contents]) => {
        const skill = Skill.at(repository.resolve(Paths.skills.join(name)));
        return skill.isGenerated ? [] : skillDefects(skill, contents, repository);
      }),
  ];
};
