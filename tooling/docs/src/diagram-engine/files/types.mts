import type {
  GeneratedFiles,
  GeneratedFilesCheckOutcome,
  IRepository,
} from '@tooling/monorepo/model';

/**
 * Defines a generated documentation diagram, whose committed files a yarn script regenerates and a
 * check compares against the content generated for them.
 */
export interface IGeneratedDiagram {
  /**
   * Checks the committed files against the content generated for them.
   */
  check(repository: IRepository): GeneratedFilesCheckOutcome;
  /**
   * The yarn script that regenerates the diagram's files.
   */
  readonly command: string;
  /**
   * The diagram's files, as generated from its source.
   */
  readonly files: GeneratedFiles;
  /**
   * The source the diagram's files are generated from.
   */
  readonly source: string;
  /**
   * Writes the diagram's files into the checkout.
   *
   * @returns {string[]} The path of each file written, from the checkout root.
   */
  write(repository: IRepository): string[];
}
