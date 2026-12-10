/**
 * Defines the HTTP methods a GitHub API request is read as sending.
 */
export const HttpMethod = Object.freeze({
  Delete: 'DELETE',
  Get: 'GET',
  Head: 'HEAD',
  Patch: 'PATCH',
  Post: 'POST',
  Put: 'PUT',
} as const);

/**
 * Defines the start of a repository endpoint's path, `repos/owner/name/` or `repos/$VAR/`, as the
 * pattern source each endpoint pattern appends its own suffix to.
 *
 * A command often holds `owner/name` in one shell variable, so a variable stands for both segments.
 */
export const ApiRepositoryPath = String.raw`^repos\/(?:[^/]+\/[^/]+|\$[^/]*)\/`;

/**
 * Defines the endpoint of GitHub's GraphQL API, as {@link ApiRequestParts.endpoint} holds it.
 */
export const GraphQlEndpoint = 'graphql';

/**
 * Defines the spelling of a `gh api` field key that sends an empty array.
 *
 * A field written as `key[]` with no value is sent by `gh api` as an empty array under that key, so
 * the field sets its key although it carries no value.
 */
export const GhEmptyArrayFieldKey = /\[\]$/;

/**
 * Defines the tool name a hook payload carries for a shell command.
 */
export const BashTool = 'Bash';
