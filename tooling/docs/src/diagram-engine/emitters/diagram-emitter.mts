import type { GeneratedFile } from '@tooling/monorepo/model';

import type { IDiagramEmitter } from './types.mts';
import type { OutputFormat } from '../constants.mts';

/**
 * Draws a diagram's input in one output format and writes the drawing as a generated file at a
 * given path.
 */
export abstract class DiagramEmitter<TInput, TOutput> implements IDiagramEmitter<TInput, TOutput> {
  public abstract readonly format: OutputFormat;

  public abstract emit(input: TInput): TOutput;

  public fileOf(path: string, input: TInput): GeneratedFile {
    return { content: this.serialize(this.emit(input)), path };
  }

  protected abstract serialize(output: TOutput): string;
}
