import { trackedFiles } from '@tooling/github/git';
import { DesignDocumentDirectories } from '@tooling/monorepo/journal';

/**
 * Lists a defect for each of the {@link DesignDocumentDirectories} that holds no tracked file.
 *
 * @param {string} repoRoot The checkout whose tracked files are read.
 *
 * @returns {string[]} One message per such directory, empty where every directory holds a file.
 */
export const designDocumentDirectoryErrors = (repoRoot: string): string[] =>
  DesignDocumentDirectories.filter(
    directory => trackedFiles(repoRoot, [directory]).length === 0,
  ).map(
    directory =>
      `${directory}: a design-document trigger names a directory that holds no tracked file, so ` +
      'no write there starts a design document; correct the directory, or remove it',
  );
