import { PlanRepositoryVariables } from './plan-queries.mts';

const BlobFields = '... on Blob { text isTruncated isBinary }';

/**
 * Defines the most blobs one GraphQL read of blob texts asks GitHub for.
 */
export const BlobsPerQuery = 50;

/**
 * Builds the field alias a blob takes in a blob-text query, from the blob's position in the query.
 */
export const blobAliasOf = (index: number): string => `b${String(index)}`;

/**
 * Builds the GraphQL query that reads the text of each given blob from one repository in one
 * request, each blob under the alias {@link blobAliasOf} gives its position.
 */
export const blobTextsQueryOf = (ids: readonly string[]): string =>
  [
    'query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) {',
    ...ids.map((id, index) => `${blobAliasOf(index)}: object(oid: "${id}") { ${BlobFields} }`),
    '} }',
  ].join(' ');

/**
 * Builds the `gh api` variables that name the repository a blob-text query reads, from an
 * `owner/name` string, or for null the placeholders `gh` fills from the repository it runs in.
 */
export const blobRepositoryVariablesOf = (repo: null | string): readonly string[] => {
  if (repo === null) {
    return PlanRepositoryVariables;
  }
  const slash = repo.indexOf('/');
  return ['-f', `owner=${repo.slice(0, slash)}`, '-f', `repo=${repo.slice(slash + 1)}`];
};
