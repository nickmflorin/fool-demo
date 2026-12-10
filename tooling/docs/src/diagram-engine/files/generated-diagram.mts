import type {
  GeneratedFiles,
  GeneratedFilesCheckOutcome,
  IRepository,
} from '@tooling/monorepo/model';

import type { IGeneratedDiagram } from './types.mts';

/**
 * Writes a generated documentation diagram's files into the checkout, and checks the committed
 * copies against them.
 */
export abstract class GeneratedDiagram implements IGeneratedDiagram {
  public abstract readonly command: string;

  public abstract readonly source: string;

  public abstract get files(): GeneratedFiles;

  public check(repository: IRepository): GeneratedFilesCheckOutcome {
    return this.files.check(repository, {
      runCommand: `yarn ${this.command}`,
      source: this.source,
    });
  }

  public write(repository: IRepository): string[] {
    return this.files.write(repository);
  }
}
