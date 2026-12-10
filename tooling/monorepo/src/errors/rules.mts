import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface UnknownRuleErrorConfig extends ToolingErrorConfig {
  readonly stem: string;
}

export class UnknownRuleError extends ToolingError<UnknownRuleErrorConfig> {
  public get stem(): string {
    return this.config.stem;
  }

  protected describe(): string {
    return `The generated rule identifiers name no rule at "${this.stem}".`;
  }
}
