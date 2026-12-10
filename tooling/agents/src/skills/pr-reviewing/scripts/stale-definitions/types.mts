/**
 * Defines the inputs the stale-definitions command reads from its process.
 */
export interface StaleDefinitionsEnvironment {
  readonly invocationDirectory: string;
  readonly projectsDirectory: string;
  readonly sessionId: string | undefined;
}
