import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { code, table } from '@tooling/lib/markdown';
import { GeneratedPageId, GeneratedPages } from '@tooling/monorepo/config/pages';
import type { IRepository, ISkill } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';

import { syncRegion } from '../../../regions/index.mts';

const IndexPage = GeneratedPages.get(GeneratedPageId.SkillsIndex);

/**
 * Renders the table of committed skills, linking each skill that has a reference page.
 */
export const renderSkillsTable = ({
  repository,
  skills,
}: {
  readonly repository: IRepository;
  readonly skills: readonly ISkill[];
}): string =>
  table(
    ['Skill', 'Reference page', 'What it does'],
    skills.map(skill => {
      const pageFileName = [skill.pageFileName, skill.modulePageFileName].find(candidate =>
        existsSync(repository.resolve(join(dirname(IndexPage.path), candidate))),
      );
      return [
        code(skill.declaredName),
        pageFileName === undefined ? 'None' : `[${skill.declaredName}](./${pageFileName})`,
        skill.description,
      ];
    }),
  );

/* istanbul ignore next -- the process shell: it reads the real repository and the process's
   arguments, and the table is rendered by `renderSkillsTable` and written or compared by
   `syncRegion`, both covered directly. */
/**
 * Writes or checks the committed-skills table of the skills index page.
 *
 * @param {readonly string[]} args The arguments after the command's name.
 *
 * @returns {Promise<number>} The exit status: `syncRegion`'s, 1 where `--check` finds drift.
 */
export const main = async (args: readonly string[]): Promise<number> => {
  const repository = Repository.current();
  const outcome = await syncRegion({
    check: args.includes('--check'),
    page: GeneratedPageId.SkillsIndex,
    region: IndexPage.regions.committedSkills,
    render: () => ({
      body: renderSkillsTable({ repository, skills: repository.committedSkills }),
      expectedKeys: repository.committedSkills.map(skill => skill.declaredName),
      source: `.claude/skills (${repository.committedSkills.length} committed skills)`,
    }),
    repository,
  });
  for (const message of outcome.messages) {
    stdout.log(message);
  }
  return outcome.code;
};
