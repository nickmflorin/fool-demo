import type { ExternalReferenceFindingOptions, IExternalReferenceFinding } from './types.mts';

export class ExternalReferenceFinding implements IExternalReferenceFinding {
  readonly #options: ExternalReferenceFindingOptions;

  private constructor(options: ExternalReferenceFindingOptions) {
    this.#options = options;
  }

  public get line(): string {
    return `${this.path}:${this.lineNumber}: ${this.reference}`;
  }

  public get lineNumber(): number {
    return this.#options.lineNumber;
  }

  public get path(): string {
    return this.#options.path;
  }

  public get reference(): string {
    return this.#options.reference;
  }

  public static of(options: ExternalReferenceFindingOptions): ExternalReferenceFinding {
    return new ExternalReferenceFinding(options);
  }
}
