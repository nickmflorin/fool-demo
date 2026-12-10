import type { ISkill, ISkillMetadata } from '@tooling/monorepo/model';
import { DeclarationState } from '@tooling/monorepo/model';

import { PinnedCommit } from './metadata.mts';

/**
 * Defines the ceiling on a skill's collapsed description.
 *
 * Claude Code budgets 1,536 characters of listing text per skill; holding descriptions to 1,024
 * leaves margin for the fields listed alongside it.
 */
export const DescriptionCeiling = 1024;

const VerifiedDate = /^\d{4}-\d{2}-\d{2}$/;

const UpstreamFields = ['repository', 'path', 'pinnedCommit', 'verified'] as const;

/**
 * Validates one skill's `SKILL.md` against invariants 2 and 3.
 *
 * @param {ISkill} skill The skill whose definition is checked.
 * @param {string} path The definition's repo-relative path, for the messages.
 *
 * @returns {string[]} Every defect found.
 */
export const validateSkillMarkdown = (
  skill: Pick<
    ISkill,
    | 'descriptionDeclaration'
    | 'hasFrontMatter'
    | 'nameDeclaration'
    | 'nameMatchesDirectory'
    | 'slug'
  >,
  path: string,
): string[] => {
  if (!skill.hasFrontMatter) {
    return [`${path}: has no YAML frontmatter, so the skill never registers`];
  }
  const name = skill.nameDeclaration.member ?? '';
  const description = skill.descriptionDeclaration.member ?? '';
  return [
    ...(name === ''
      ? [`${path}: declares no name`]
      : skill.nameMatchesDirectory
        ? []
        : [`${path}: frontmatter name "${name}" does not match its directory "${skill.slug}"`]),
    ...(description === ''
      ? [`${path}: declares no description, so sessions never see when to invoke it`]
      : description.length > DescriptionCeiling
        ? [
            `${path}: description runs ${description.length} characters, over the ` +
              `${DescriptionCeiling}-character ceiling`,
          ]
        : []),
  ];
};

/**
 * Validates one skill's `metadata.json` against invariant 4.
 *
 * @param {string} path The file's repo-relative path, for the messages.
 * @param {ISkillMetadata} metadata
 *   The skill's metadata declaration.
 *
 * @returns {string[]} Every defect found.
 */
export const validateMetadata = (
  path: string,
  metadata: Pick<ISkillMetadata, 'hasUpstream' | 'parseError' | 'state' | 'upstream'>,
): string[] => {
  if (metadata.state === DeclarationState.Absent) {
    return [`${path}: cannot be read (the file is absent)`];
  }
  if (metadata.parseError !== null) {
    return [`${path}: is not valid JSON (${metadata.parseError})`];
  }
  if (!metadata.hasUpstream) {
    return [`${path}: declares no "upstream" object recording the vendored source`];
  }

  const errors = UpstreamFields.filter(field => metadata.upstream[field].member === null).map(
    field => `${path}: upstream.${field} is missing or empty`,
  );

  const { pinnedCommit, verified } = metadata.upstream;
  if (pinnedCommit.member !== null && !PinnedCommit.test(pinnedCommit.member)) {
    errors.push(
      `${path}: upstream.pinnedCommit "${pinnedCommit.member}" is not a 40-hex commit SHA`,
    );
  }
  if (verified.member !== null && !VerifiedDate.test(verified.member)) {
    errors.push(`${path}: upstream.verified "${verified.member}" is not a YYYY-MM-DD date`);
  }
  return errors;
};
