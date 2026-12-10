import type { IPrWorkflowSettings } from '@tooling/monorepo/model/pr-workflow';

/**
 * Defines the resolved settings and the output stream {@link main} is run with.
 */
export interface PolicyOptions {
  readonly output: { readonly write: (text: string) => void };
  readonly settings: Pick<IPrWorkflowSettings, 'ciPolicy'>;
}

/**
 * Prints the resolved CI-watch policy as one word.
 */
export const main = ({ output, settings }: PolicyOptions): 0 => {
  output.write(settings.ciPolicy);
  return 0;
};
