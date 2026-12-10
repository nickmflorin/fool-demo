import type { GeneratedFile } from '@tooling/monorepo/model';

import type { OutputFormat } from '../constants.mts';

/**
 * Defines a writer that turns a diagram's input into one output format and into the generated file
 * that holds it.
 *
 * @template TInput The diagram data the emitter draws.
 * @template TOutput The document the emitter produces, as text or as a scene object.
 */
export interface IDiagramEmitter<TInput, TOutput> {
  /**
   * Draws the input as a document in the emitter's format.
   */
  emit(input: TInput): TOutput;

  /**
   * Builds the generated file at the given path whose text is the input drawn in the emitter's
   * format.
   */
  fileOf(path: string, input: TInput): GeneratedFile;
  readonly format: OutputFormat;
}
