import type { ISectionStructurePage, ISectionStructurePages } from './types.mts';
import type { IRepository } from '../../repository/types.mts';

import { RepositoryValidator, ValidatorPathspecs } from '../../../config/checks.mts';
import { RuleId } from '../../../config/generated/rule-ids.mts';
import { Lazy } from '../../base/index.mts';

import { SectionStructurePage } from './page.mts';

const MarkdownExtension = '.md';

export class SectionStructurePages implements ISectionStructurePages {
  readonly #members: Lazy<readonly ISectionStructurePage[]>;

  private constructor(repository: IRepository, base: string) {
    this.#members = new Lazy(() => {
      const rule = repository.rule(RuleId.SectionStructure);
      return repository
        .changedFilesWithBasePaths(base, {
          pathspecs: ValidatorPathspecs[RepositoryValidator.DocsStructureCheck],
        })
        .flatMap(({ basePath, path }) => {
          if (!path.endsWith(MarkdownExtension) || !rule.matches(path)) {
            return [];
          }
          const page = SectionStructurePage.at(repository, { base, basePath, path });
          return page.isCard || page.isGenerated ? [] : [page];
        });
    });
  }

  public get defectLines(): readonly string[] {
    return this.members.flatMap(page => page.defectLines);
  }

  public get members(): readonly ISectionStructurePage[] {
    return this.#members.value;
  }

  public static at(repository: IRepository, base: string): SectionStructurePages {
    return new SectionStructurePages(repository, base);
  }
}
