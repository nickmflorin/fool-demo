export interface ToolingErrorConfig {
  readonly cause?: unknown;
}

/**
 * Thrown when a tooling step fails, described by one config object that each subclass reads through
 * getters.
 *
 * The message is composed in this constructor, before a subclass's own fields would initialize, so
 * a subclass declares no field and reads everything its message needs off `config`.
 */
export abstract class ToolingError<
  C extends ToolingErrorConfig = ToolingErrorConfig,
> extends Error {
  protected readonly config: C;

  public constructor(config: C) {
    super('', config.cause === undefined ? undefined : { cause: config.cause });
    this.config = config;
    this.name = new.target.name;
    this.message = this.describe();
  }

  protected abstract describe(): string;
}
